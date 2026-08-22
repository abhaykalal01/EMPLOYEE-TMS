import crypto from "node:crypto";
import { connectDB } from "@/lib/db";
import { auditLog } from "@/lib/auditLog";
import GitHubInstallation from "@/models/GitHubInstallation";
import Repository from "@/models/Repository";
import WebhookDelivery from "@/models/WebhookDelivery";
import { revokeGithubConnectionsByGithubUserId } from "@/services/githubService";
import { handleGithubIssuesWebhook, validateGithubIssuesWebhookPayload } from "@/services/githubIssueService";
import { handleGithubPullRequestReviewWebhook, handleGithubPullRequestWebhook, handleGithubPushWebhook, validateGithubPullRequestWebhookPayload, validateGithubPushWebhookPayload } from "@/services/githubActivityService";

const SUPPORTED_EVENTS = new Set(["installation", "installation_repositories", "github_app_authorization", "issues", "push", "pull_request", "pull_request_review"]);
const MAX_DELIVERY_ID_LENGTH = 128;

// Transient failures (DB hiccups, GitHub API blips during processing) are
// retried in-process with exponential backoff before a delivery is declared
// failed. GitHub's own redelivery plus delivery-id dedup makes this safe.
export const MAX_WEBHOOK_ATTEMPTS = 3;
const RETRY_BACKOFF_MS = [30_000, 120_000];

function defaultScheduleRetry(callback, delayMs) {
    const timer = setTimeout(callback, delayMs);
    if (typeof timer.unref === "function") timer.unref();
}

function validPositiveInteger(value) {
    return Number.isSafeInteger(value) && value > 0;
}

function eventContext({ deliveryId, event, action, payload }) {
    return { deliveryId, event, action: action || null, installationId: payload?.installation?.id || null, githubRepositoryId: payload?.repository?.id || null };
}

// Never include raw payloads, headers, provider errors, or credentials in logs.
function webhookLog(level, message, context) {
    console[level](message, context);
}

export function verifyGithubWebhookSignature(rawBody, signature) {
    const secret = process.env.GITHUB_WEBHOOK_SECRET;
    if (!secret || !Buffer.isBuffer(rawBody) || rawBody.length === 0 || typeof signature !== "string") return false;
    const expected = `sha256=${crypto.createHmac("sha256", secret).update(rawBody).digest("hex")}`;
    const actualBuffer = Buffer.from(signature, "utf8");
    const expectedBuffer = Buffer.from(expected, "utf8");
    return actualBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}

export function parseGithubWebhookPayload(rawBody) {
    if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) throw new Error("Webhook payload is empty.");
    let payload;
    try { payload = JSON.parse(rawBody.toString("utf8")); } catch { throw new Error("Webhook payload is not valid JSON."); }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("Webhook payload is invalid.");
    return payload;
}

export function validateGithubWebhookPayload(event, payload) {
    if (typeof event !== "string" || !event.trim()) throw new Error("GitHub event header is required.");
    if (!SUPPORTED_EVENTS.has(event)) return { supported: false };
    // github_app_authorization (user revoked the App's OAuth grant) carries a
    // sender but no installation object.
    if (event === "github_app_authorization") {
        if (typeof payload?.action !== "string" || !validPositiveInteger(payload?.sender?.id)) {
            throw new Error("Authorization webhook payload is invalid.");
        }
        return { supported: true };
    }
    if (!validPositiveInteger(payload?.installation?.id) || (event !== "push" && typeof payload?.action !== "string")) {
        throw new Error("Webhook payload is missing installation data.");
    }
    if (event === "installation_repositories") {
        const repositories = payload.action === "removed" ? payload.repositories_removed : payload.repositories_added;
        if (!Array.isArray(repositories) || repositories.some((repository) => !validPositiveInteger(repository?.id))) {
            throw new Error("Repository webhook payload is invalid.");
        }
    }
    if (event === "issues") validateGithubIssuesWebhookPayload(payload);
    if (event === "push") validateGithubPushWebhookPayload(payload);
    if (event === "pull_request" || event === "pull_request_review") validateGithubPullRequestWebhookPayload(payload);
    return { supported: true };
}

export function validateWebhookDeliveryHeaders({ deliveryId, event }) {
    if (typeof deliveryId !== "string" || !deliveryId.trim() || deliveryId.length > MAX_DELIVERY_ID_LENGTH) {
        throw new Error("GitHub delivery header is required.");
    }
    if (typeof event !== "string" || !event.trim() || event.length > 100) throw new Error("GitHub event header is required.");
}

export async function registerWebhookDelivery({ deliveryId, event, payload, deliveryModel = WebhookDelivery, connect = connectDB }) {
    validateWebhookDeliveryHeaders({ deliveryId, event });
    await connect();
    try {
        return { delivery: await deliveryModel.create({ deliveryId, event, action: payload.action || null }), duplicate: false };
    } catch (error) {
        if (error?.code === 11000) return { delivery: null, duplicate: true };
        throw error;
    }
}

const eventHandlers = {
    installation: ({ action, payload }) => handleGithubInstallationWebhook(action, payload),
    installation_repositories: ({ action, payload }) => handleGithubInstallationRepositoriesWebhook(action, payload),
    github_app_authorization: ({ action, payload }) => handleGithubAppAuthorizationWebhook(action, payload),
    issues: ({ action, payload, deliveryId }) => handleGithubIssuesWebhook(action, payload, deliveryId),
    push: ({ payload, deliveryId }) => handleGithubPushWebhook(payload, deliveryId),
    pull_request: ({ action, payload, deliveryId }) => handleGithubPullRequestWebhook(action, payload, deliveryId),
    pull_request_review: ({ action, payload, deliveryId }) => handleGithubPullRequestReviewWebhook(action, payload, deliveryId),
};

export function enqueueWebhookDelivery(delivery) {
    setImmediate(() => { dispatchWebhookDelivery(delivery).catch(() => undefined); });
}

export async function dispatchWebhookDelivery({ deliveryId, event, payload, deliveryModel = WebhookDelivery, scheduleRetry = defaultScheduleRetry }) {
    const context = eventContext({ deliveryId, event, action: payload?.action, payload });
    let attempts = 0;
    try {
        // Only a delivery still in "received" may transition to processing;
        // that guard makes concurrent dispatches of the same delivery no-ops.
        const claimed = await deliveryModel.findOneAndUpdate(
            { deliveryId, status: "received" },
            { $set: { status: "processing", error: null }, $inc: { attempts: 1 } },
            { new: true }
        );
        if (!claimed) {
            webhookLog("info", "GitHub webhook delivery already claimed", context);
            return;
        }
        attempts = claimed.attempts ?? 1;
        const handler = eventHandlers[event];
        if (!handler) {
            await deliveryModel.updateOne({ deliveryId }, { $set: { status: "ignored", processedAt: new Date() } });
            webhookLog("info", "GitHub webhook ignored", context);
            return;
        }
        await handler({ action: payload.action, payload, deliveryId });
        await deliveryModel.updateOne({ deliveryId }, { $set: { status: "processed", processedAt: new Date() } });
        webhookLog("info", "GitHub webhook processed", context);
    } catch {
        if (attempts > 0 && attempts < MAX_WEBHOOK_ATTEMPTS) {
            // Reset to "received" so the retry can pass the claim guard above.
            const delayMs = RETRY_BACKOFF_MS[Math.min(attempts - 1, RETRY_BACKOFF_MS.length - 1)];
            await deliveryModel.updateOne({ deliveryId }, { $set: { status: "received", error: "Processing failed; retry scheduled." } }).catch(() => undefined);
            webhookLog("warn", "GitHub webhook processing failed; retrying", { ...context, attempts, delayMs });
            scheduleRetry(() => { dispatchWebhookDelivery({ deliveryId, event, payload, deliveryModel, scheduleRetry }).catch(() => undefined); }, delayMs);
            return;
        }
        await deliveryModel.updateOne({ deliveryId }, { $set: { status: "failed", error: "Processing failed.", processedAt: new Date() } }).catch(() => undefined);
        auditLog("github.webhook.failed", { ...context, githubEvent: event }, { level: "error" });
    }
}

async function syncInstallation(installation, isActive = true) {
    await GitHubInstallation.findOneAndUpdate(
        { installationId: installation.id },
        { $set: { appId: installation.app_id ?? null, accountId: installation.account?.id ?? null, accountLogin: installation.account?.login || "unknown", accountType: installation.account?.type ?? null, accountAvatarUrl: installation.account?.avatar_url ?? null, repositorySelection: installation.repository_selection ?? null, permissions: installation.permissions || {}, suspendedAt: installation.suspended_at ? new Date(installation.suspended_at) : null, isActive, lastSeenAt: new Date() } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
    );
}

export async function handleGithubInstallationWebhook(action, payload) {
    const inactive = ["deleted", "suspend"].includes(action);
    await connectDB();
    await syncInstallation(payload.installation, !inactive);
    if (inactive) {
        await Repository.updateMany({ installationId: payload.installation.id }, { $set: { isEnabled: false, isAvailable: false } });
        auditLog("github.installation.deactivated", { installationId: payload.installation.id, action });
    }
    // Unsuspend restores availability but never silently re-enables repos an
    // administrator (or the suspension) disabled — re-enabling stays manual.
    if (action === "unsuspend") {
        await Repository.updateMany({ installationId: payload.installation.id }, { $set: { isAvailable: true, lastSyncedAt: new Date() } });
        auditLog("github.installation.reactivated", { installationId: payload.installation.id });
    }
}

// User revoked the GitHub App authorization from github.com — drop their
// stored (now useless) tokens and installation authorizations immediately.
export async function handleGithubAppAuthorizationWebhook(action, payload, revokeConnections = revokeGithubConnectionsByGithubUserId) {
    if (action !== "revoked") return;
    await revokeConnections(payload.sender.id);
}

export async function handleGithubInstallationRepositoriesWebhook(action, payload) {
    await connectDB();
    await syncInstallation(payload.installation, true);
    const repositories = action === "removed" ? payload.repositories_removed : payload.repositories_added;
    const ids = repositories.map((repository) => repository.id);
    if (!ids.length) return;
    if (action === "removed") await Repository.updateMany({ installationId: payload.installation.id, githubRepositoryId: { $in: ids } }, { $set: { isEnabled: false, isAvailable: false } });
    if (action === "added") await Repository.updateMany({ installationId: payload.installation.id, githubRepositoryId: { $in: ids } }, { $set: { isAvailable: true, lastSyncedAt: new Date() } });
}
