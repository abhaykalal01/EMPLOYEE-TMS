import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import GitHubInstallation from "@/models/GitHubInstallation";
import Repository from "@/models/Repository";
import Task from "@/models/Task";
import { createIssueForTask, handleGithubIssuesWebhook, linkExistingIssueToTask, unlinkIssueFromTask, validateGithubIssuesWebhookPayload } from "@/services/githubIssueService";

const taskId = "507f1f77bcf86cd799439011";
const repositoryId = "507f191e810c19729de860ea";
const user = { _id: "507f191e810c19729de860eb", role: "admin" };
const repository = { _id: repositoryId, installationId: 123, githubRepositoryId: 456, ownerLogin: "octo-org", name: "employee-tms", fullName: "octo-org/employee-tms" };
const task = { _id: taskId, taskKey: "TMS-7", title: "Ship Phase 5", assignedTo: null };
const originals = { findById: Task.findById, findByIdAndUpdate: Task.findByIdAndUpdate, findOneAndUpdate: Task.findOneAndUpdate, repositoryFindOne: Repository.findOne, installationExists: GitHubInstallation.exists, fetch: global.fetch };

function setupIssueApi(issue) {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs1", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
    process.env.GITHUB_APP_ID = "123";
    process.env.GITHUB_APP_PRIVATE_KEY = Buffer.from(privateKey).toString("base64");
    Task.findById = async () => task;
    Repository.findOne = () => ({ lean: async () => repository });
    GitHubInstallation.exists = async () => ({ _id: "installation" });
    global.fetch = async (url) => ({ ok: true, json: async () => url.includes("access_tokens") ? { token: "in-memory-installation-token" } : issue });
}

afterEach(() => {
    Task.findById = originals.findById; Task.findByIdAndUpdate = originals.findByIdAndUpdate; Task.findOneAndUpdate = originals.findOneAndUpdate;
    Repository.findOne = originals.repositoryFindOne; GitHubInstallation.exists = originals.installationExists; global.fetch = originals.fetch;
    delete process.env.GITHUB_APP_ID; delete process.env.GITHUB_APP_PRIVATE_KEY;
});

describe("GitHub Issue linking", () => {
    test("creates and stores an issue link using an installation token", async () => {
        const issue = { id: 99, number: 12, node_id: "I_kwDO", html_url: "https://github.com/octo-org/employee-tms/issues/12", state: "open" };
        setupIssueApi(issue);
        let update;
        Task.findByIdAndUpdate = (_id, operation) => { update = operation; return { lean: async () => ({ githubIssue: operation.$set.githubIssue }) }; };
        const link = await createIssueForTask({ taskId, user, repositoryId, syncEnabled: true });
        assert.equal(link.issueNumber, 12);
        assert.equal(update.$set.githubIssue.repositoryFullName, repository.fullName);
        assert.equal(update.$set.githubIssue.syncEnabled, true);
    });

    test("links an existing issue and unlinks without a GitHub token exposure", async () => {
        const issue = { id: 100, number: 13, node_id: "I_kwDP", html_url: "https://github.com/octo-org/employee-tms/issues/13", state: "closed" };
        setupIssueApi(issue);
        Task.findByIdAndUpdate = (_id, operation) => ({ lean: async () => ({ githubIssue: operation.$set.githubIssue }) });
        const link = await linkExistingIssueToTask({ taskId, user, repositoryId, issueNumber: 13, syncEnabled: false });
        assert.equal(link.state, "closed");
        assert.equal(link.syncEnabled, false);
        let unlinkOperation;
        Task.findByIdAndUpdate = async (_id, operation) => { unlinkOperation = operation; };
        await unlinkIssueFromTask({ taskId, user });
        assert.equal(unlinkOperation.$set.githubIssue, null);
    });

    test("syncs issues webhooks once and maps closed state to Completed", async () => {
        const calls = [];
        Task.findOneAndUpdate = (filter, update) => { calls.push({ filter, update }); return { lean: async () => ({ _id: taskId, title: task.title, assignedTo: null, status: "Completed", githubIssue: { issueNumber: 12, state: "closed" } }) }; };
        const payload = { action: "closed", issue: { id: 99, number: 12 }, repository: { id: 456 } };
        validateGithubIssuesWebhookPayload(payload);
        await handleGithubIssuesWebhook("closed", payload, "delivery-1");
        assert.equal(calls[0].update.$set.status, "Completed");
        assert.equal(calls[0].filter["githubIssue.lastWebhookDeliveryId"].$ne, "delivery-1");
        assert.throws(() => validateGithubIssuesWebhookPayload({ action: "closed", issue: {}, repository: {} }));
    });
});
