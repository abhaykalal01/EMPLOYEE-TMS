import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import GitHubCommit from "@/models/GitHubCommit";
import GitHubPullRequest from "@/models/GitHubPullRequest";
import Repository from "@/models/Repository";
import Task from "@/models/Task";
import { buildGithubActivityReportPipelines, handleGithubPullRequestReviewWebhook, handleGithubPullRequestWebhook, handleGithubPushWebhook, parseGithubActivityReportFilters, validateGithubPullRequestWebhookPayload, validateGithubPushWebhookPayload } from "@/services/githubActivityService";
import { extractTaskKeys } from "@/lib/taskKey";

const task = { _id: "507f1f77bcf86cd799439011", taskKey: "TMS-7", title: "Webhook work", assignedTo: null };
const repository = { _id: "507f191e810c19729de860ea", githubRepositoryId: 987, installationId: 123 };
const originals = { repositoryFindOne: Repository.findOne, taskFind: Task.find, taskFindById: Task.findById, commitUpdateOne: GitHubCommit.updateOne, prFindOne: GitHubPullRequest.findOne, prFindOneAndUpdate: GitHubPullRequest.findOneAndUpdate };

function setupRepositoryAndTask() {
    Repository.findOne = () => ({ lean: async () => repository });
    Task.find = () => ({ select: () => ({ lean: async () => [task] }) });
    Task.findById = () => ({ select: () => ({ lean: async () => ({ _id: task._id, assignedTo: null }) }) });
}

afterEach(() => {
    Repository.findOne = originals.repositoryFindOne; Task.find = originals.taskFind; Task.findById = originals.taskFindById;
    GitHubCommit.updateOne = originals.commitUpdateOne; GitHubPullRequest.findOne = originals.prFindOne; GitHubPullRequest.findOneAndUpdate = originals.prFindOneAndUpdate;
});

describe("GitHub commit and pull request activity", () => {
    test("extracts normalized, unique task keys from commit and PR text", () => {
        assert.deepEqual(extractTaskKeys("fix tms-007", "TMS-7 follow-up", "ignore XTMS-8 and TMS-9x"), ["TMS-7"]);
    });

    test("stores matched push commits and relies on the unique commit/task key for replay safety", async () => {
        setupRepositoryAndTask();
        const writes = [];
        GitHubCommit.updateOne = async (filter, update) => { writes.push({ filter, update }); return { upsertedCount: writes.length === 1 ? 1 : 0 }; };
        const payload = { installation: { id: 123 }, repository: { id: 987 }, ref: "refs/heads/main", commits: [{ id: "abc123", message: "Implement TMS-7", url: "https://github.com/x/y/commit/abc123", timestamp: "2026-01-01T00:00:00Z", author: { name: "Dev", email: "dev@example.test" } }] };
        validateGithubPushWebhookPayload(payload);
        await handleGithubPushWebhook(payload, "delivery-push");
        await handleGithubPushWebhook(payload, "delivery-push-replay");
        assert.equal(writes.length, 2);
        assert.equal(writes[0].filter.sha, "abc123");
        assert.equal(writes[0].update.$setOnInsert.branch, "main");
    });

    test("stores PR opened/merged/review activity and ignores a repeated delivery", async () => {
        setupRepositoryAndTask();
        let existing = null;
        const writes = [];
        GitHubPullRequest.findOne = () => ({ select: () => ({ lean: async () => existing }) });
        GitHubPullRequest.findOneAndUpdate = (_filter, update) => {
            writes.push(update);
            existing = { taskId: task._id, lastDeliveryId: update.$set.lastDeliveryId };
            return { lean: async () => ({ _id: "pr-doc" }) };
        };
        const payload = { action: "opened", installation: { id: 123 }, repository: { id: 987 }, sender: { login: "dev" }, pull_request: { id: 555, number: 12, title: "TMS-7: webhook pipeline", body: "Implements TMS-7", html_url: "https://github.com/x/y/pull/12", state: "open", merged: false, user: { login: "dev" }, head: { ref: "feature" }, base: { ref: "main" } } };
        validateGithubPullRequestWebhookPayload(payload);
        await handleGithubPullRequestWebhook("opened", payload, "delivery-pr");
        await handleGithubPullRequestWebhook("opened", payload, "delivery-pr");
        assert.equal(writes.length, 1);
        assert.equal(writes[0].$push.events.action, "opened");
        payload.pull_request.state = "closed"; payload.pull_request.merged = true; payload.pull_request.merged_at = "2026-01-02T00:00:00Z";
        await handleGithubPullRequestWebhook("closed", payload, "delivery-pr-merged");
        assert.equal(writes[1].$set.merged, true);
        payload.review = { state: "approved" };
        await handleGithubPullRequestReviewWebhook("submitted", payload, "delivery-pr-review");
        assert.equal(writes[2].$push.events.reviewState, "approved");
    });
});

describe("GitHub activity report (Reports page feed)", () => {
    test("applies defaults and normalizes valid filters", () => {
        assert.deepEqual(parseGithubActivityReportFilters({}), { page: 1, limit: 20, type: "all", repositoryId: null, from: null, to: null });
        const filters = parseGithubActivityReportFilters({ page: "3", limit: "10", type: "commit", repositoryId: "507f191e810c19729de860ea", from: "2026-01-01", to: "2026-02-01" });
        assert.equal(filters.page, 3);
        assert.equal(filters.limit, 10);
        assert.equal(filters.type, "commit");
        assert.equal(filters.repositoryId, "507f191e810c19729de860ea");
        assert.ok(filters.from instanceof Date && filters.to instanceof Date);
    });

    test("rejects invalid or hostile filter input before it reaches the aggregation", () => {
        assert.throws(() => parseGithubActivityReportFilters({ type: "$where" }), /Invalid activity type/);
        assert.throws(() => parseGithubActivityReportFilters({ repositoryId: "{\"$ne\":null}" }), /Invalid repository/);
        assert.throws(() => parseGithubActivityReportFilters({ page: "0" }), /Invalid page/);
        assert.throws(() => parseGithubActivityReportFilters({ page: "-1" }), /Invalid page/);
        assert.throws(() => parseGithubActivityReportFilters({ limit: "500" }), /Invalid limit/);
        assert.throws(() => parseGithubActivityReportFilters({ from: "not-a-date" }), /Invalid from/);
        assert.throws(() => parseGithubActivityReportFilters({ from: "2026-02-01", to: "2026-01-01" }), /Invalid date range/);
    });

    test("builds repository-scoped commit and PR-event pipelines", () => {
        const { commitPipeline, pullRequestPipeline } = buildGithubActivityReportPipelines({ repositoryId: "507f191e810c19729de860ea" });
        assert.equal(commitPipeline[0].$match.repositoryId.toString(), "507f191e810c19729de860ea");
        assert.equal(commitPipeline[1].$project.type.$literal, "commit");
        assert.equal(pullRequestPipeline[1].$unwind, "$events");
        assert.equal(pullRequestPipeline[2].$project.occurredAt, "$events.occurredAt");

        const unscoped = buildGithubActivityReportPipelines({ repositoryId: null });
        assert.deepEqual(unscoped.commitPipeline[0].$match, {});
    });
});
