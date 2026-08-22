import { afterEach, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFile } from "node:fs/promises";
import GitHubInstallation from "@/models/GitHubInstallation";
import Repository from "@/models/Repository";
import { dispatchWebhookDelivery, handleGithubAppAuthorizationWebhook, handleGithubInstallationRepositoriesWebhook, handleGithubInstallationWebhook, MAX_WEBHOOK_ATTEMPTS, parseGithubWebhookPayload, registerWebhookDelivery, validateGithubWebhookPayload, verifyGithubWebhookSignature } from "@/services/githubWebhookService";

const fixture = new URL("../fixtures/github/installation-repositories-added.json", import.meta.url);
const originalSecret = process.env.GITHUB_WEBHOOK_SECRET;

describe("GitHub webhook pipeline", () => {
    beforeEach(() => { process.env.GITHUB_WEBHOOK_SECRET = "test-webhook-secret"; });
    afterEach(() => { if (originalSecret === undefined) delete process.env.GITHUB_WEBHOOK_SECRET; else process.env.GITHUB_WEBHOOK_SECRET = originalSecret; });

    test("accepts an HMAC-SHA-256 signed raw payload and rejects tampering", () => {
        const body = Buffer.from('{"action":"created"}');
        const signature = `sha256=${crypto.createHmac("sha256", process.env.GITHUB_WEBHOOK_SECRET).update(body).digest("hex")}`;
        assert.equal(verifyGithubWebhookSignature(body, signature), true);
        assert.equal(verifyGithubWebhookSignature(Buffer.from('{"action":"deleted"}'), signature), false);
        assert.equal(verifyGithubWebhookSignature(body, "sha1=not-a-valid-signature"), false);
    });

    test("parses and validates the installation repository fixture", async () => {
        const payload = parseGithubWebhookPayload(Buffer.from(await readFile(fixture)));
        assert.deepEqual(validateGithubWebhookPayload("installation_repositories", payload), { supported: true });
        assert.throws(() => validateGithubWebhookPayload("installation_repositories", { action: "added", installation: { id: 1 } }));
        assert.deepEqual(validateGithubWebhookPayload("ping", {}), { supported: false });
    });

    test("deduplicates replayed X-GitHub-Delivery values", async () => {
        const seen = new Set();
        const deliveryModel = { async create({ deliveryId }) { if (seen.has(deliveryId)) { const error = new Error("duplicate key"); error.code = 11000; throw error; } seen.add(deliveryId); return { deliveryId }; } };
        const args = { deliveryId: "9c9c37d6-9a37-4e22-8c7c-6c91d4c1d2f1", event: "ping", payload: {} };
        assert.equal((await registerWebhookDelivery({ ...args, deliveryModel, connect: async () => null })).duplicate, false);
        assert.equal((await registerWebhookDelivery({ ...args, deliveryModel, connect: async () => null })).duplicate, true);
    });

    test("preserves repository availability updates for installation repository events", async () => {
        const payload = parseGithubWebhookPayload(Buffer.from(await readFile(fixture)));
        const originalInstallationUpdate = GitHubInstallation.findOneAndUpdate;
        const originalRepositoryUpdate = Repository.updateMany;
        const repositoryUpdates = [];
        GitHubInstallation.findOneAndUpdate = async () => null;
        Repository.updateMany = async (...args) => { repositoryUpdates.push(args); };
        try {
            await handleGithubInstallationRepositoriesWebhook("added", payload);
        } finally {
            GitHubInstallation.findOneAndUpdate = originalInstallationUpdate;
            Repository.updateMany = originalRepositoryUpdate;
        }
        assert.equal(repositoryUpdates.length, 1);
        assert.deepEqual(repositoryUpdates[0][0], { installationId: 12345678, githubRepositoryId: { $in: [987654321] } });
        assert.equal(repositoryUpdates[0][1].$set.isAvailable, true);
    });

    test("marks unsupported events ignored without retaining their payload", async () => {
        const calls = [];
        const deliveryModel = {
            async findOneAndUpdate() { return { attempts: 1 }; },
            async updateOne(filter, update) { calls.push({ filter, update }); },
        };
        await dispatchWebhookDelivery({ deliveryId: "replay-safe-delivery", event: "ping", payload: { token: "never-log-me" }, deliveryModel });
        assert.equal(calls.length, 1);
        assert.equal(calls[0].update.$set.status, "ignored");
    });

    test("retries a failed delivery with backoff, then marks it failed after max attempts", async () => {
        let attempts = 0;
        const updates = [];
        const retries = [];
        const deliveryModel = {
            async findOneAndUpdate() { attempts += 1; return { attempts }; },
            async updateOne(filter, update) { updates.push(update); },
        };
        const scheduleRetry = (callback, delayMs) => retries.push({ callback, delayMs });
        // payload.installation is missing, so the installation handler throws.
        const delivery = { deliveryId: "retry-me", event: "installation", payload: { action: "deleted" }, deliveryModel, scheduleRetry };

        await dispatchWebhookDelivery(delivery);
        assert.equal(retries.length, 1);
        assert.ok(retries[0].delayMs > 0);
        assert.equal(updates.at(-1).$set.status, "received");

        await dispatchWebhookDelivery(delivery);
        assert.equal(retries.length, 2);
        assert.ok(retries[1].delayMs >= retries[0].delayMs);

        await dispatchWebhookDelivery(delivery);
        assert.equal(retries.length, 2, "no retry after the final attempt");
        assert.equal(attempts, MAX_WEBHOOK_ATTEMPTS);
        assert.equal(updates.at(-1).$set.status, "failed");
        assert.equal(updates.at(-1).$set.error, "Processing failed.");
    });

    test("validates and handles github_app_authorization revocations", async () => {
        assert.deepEqual(validateGithubWebhookPayload("github_app_authorization", { action: "revoked", sender: { id: 42, login: "dev" } }), { supported: true });
        assert.throws(() => validateGithubWebhookPayload("github_app_authorization", { action: "revoked", sender: {} }));

        const revoked = [];
        await handleGithubAppAuthorizationWebhook("revoked", { sender: { id: 42 } }, async (githubUserId) => { revoked.push(githubUserId); });
        await handleGithubAppAuthorizationWebhook("created", { sender: { id: 43 } }, async (githubUserId) => { revoked.push(githubUserId); });
        assert.deepEqual(revoked, [42]);
    });

    test("unsuspend restores repository availability without re-enabling repos", async () => {
        const originalInstallationUpdate = GitHubInstallation.findOneAndUpdate;
        const originalRepositoryUpdate = Repository.updateMany;
        const repositoryUpdates = [];
        GitHubInstallation.findOneAndUpdate = async () => null;
        Repository.updateMany = async (...args) => { repositoryUpdates.push(args); };
        try {
            await handleGithubInstallationWebhook("unsuspend", { installation: { id: 555, account: { login: "acme" } } });
        } finally {
            GitHubInstallation.findOneAndUpdate = originalInstallationUpdate;
            Repository.updateMany = originalRepositoryUpdate;
        }
        assert.equal(repositoryUpdates.length, 1);
        assert.equal(repositoryUpdates[0][1].$set.isAvailable, true);
        assert.equal("isEnabled" in repositoryUpdates[0][1].$set, false);
    });
});
