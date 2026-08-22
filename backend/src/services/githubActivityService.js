import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { extractTaskKeys } from "@/lib/taskKey";
import { emitTaskGithubActivity } from "@/lib/socket";
import { createNotification, emitNotification } from "@/lib/notifications";
import GitHubCommit from "@/models/GitHubCommit";
import GitHubPullRequest from "@/models/GitHubPullRequest";
import Repository from "@/models/Repository";
import Task from "@/models/Task";
import User from "@/models/User";
import { requireTaskAccess } from "@/services/githubIssueService";

async function activeRepository(githubRepositoryId) {
    return Repository.findOne({ githubRepositoryId, isEnabled: true, isAvailable: true }).lean();
}

async function tasksForText(text) {
    const taskKeys = extractTaskKeys(text);
    if (!taskKeys.length) return [];
    return Task.find({ taskKey: { $in: taskKeys } }).select("_id taskKey title assignedTo").lean();
}

function commitDocument({ task, repository, commit, branch, deliveryId }) {
    return {
        taskId: task._id,
        repositoryId: repository._id,
        githubRepositoryId: repository.githubRepositoryId,
        sha: commit.id,
        message: commit.message,
        url: commit.url || null,
        branch,
        authorName: commit.author?.name || commit.committer?.name || null,
        authorEmail: commit.author?.email || commit.committer?.email || null,
        committedAt: commit.timestamp ? new Date(commit.timestamp) : null,
        deliveryId,
    };
}

export async function handleGithubPushWebhook(payload, deliveryId) {
    await connectDB();
    const repository = await activeRepository(payload.repository.id);
    if (!repository) return;
    const branch = typeof payload.ref === "string" ? payload.ref.replace(/^refs\/heads\//, "") : null;
    for (const commit of payload.commits || []) {
        if (!commit?.id || typeof commit.message !== "string") continue;
        const tasks = await tasksForText(commit.message);
        for (const task of tasks) {
            const result = await GitHubCommit.updateOne(
                { sha: commit.id, taskId: task._id },
                { $setOnInsert: commitDocument({ task, repository, commit, branch, deliveryId }) },
                { upsert: true }
            );
            if (result.upsertedCount || result.upsertedId) {
                emitTaskGithubActivity({ taskId: task._id.toString(), activity: { type: "commit", sha: commit.id, message: commit.message, url: commit.url || null, committedAt: commit.timestamp || null } });
            }
        }
    }
}

function prFields(payload, repository, task, action, deliveryId, reviewState = null) {
    const pr = payload.pull_request;
    const event = { action, reviewState, actorLogin: payload.sender?.login || null, deliveryId, occurredAt: new Date() };
    return {
        taskId: task._id,
        repositoryId: repository._id,
        githubRepositoryId: repository.githubRepositoryId,
        githubPullRequestId: pr.id,
        number: pr.number,
        nodeId: pr.node_id || null,
        url: pr.html_url || null,
        title: pr.title || "Untitled pull request",
        state: pr.state === "closed" ? "closed" : "open",
        merged: Boolean(pr.merged),
        mergedAt: pr.merged_at ? new Date(pr.merged_at) : null,
        authorLogin: pr.user?.login || null,
        headRef: pr.head?.ref || null,
        baseRef: pr.base?.ref || null,
        lastAction: action,
        lastDeliveryId: deliveryId,
        event,
    };
}

async function notifyImportantPullRequest(taskId, fields) {
    const importantReview = ["approved", "changes_requested"].includes(fields.event.reviewState);
    if (!(fields.action === "opened" || fields.merged || importantReview)) return;
    const task = await Task.findById(taskId).select("title assignedTo").lean();
    if (!task?.assignedTo) return;
    const sender = await User.findOne({ role: "admin" }).select("_id").lean();
    if (!sender) return;
    const detail = fields.merged ? "was merged" : importantReview ? `received a ${fields.event.reviewState.replace("_", " ")} review` : "was opened";
    const notification = await createNotification({ senderId: sender._id, receiverId: task.assignedTo, senderName: "GitHub", message: `Pull request #${fields.number} ${detail}: ${fields.title}`, type: "github_pr_updated", taskId: task._id, taskTitle: task.title });
    if (!notification) return;
    const payload = notification.toObject();
    payload._id = notification._id.toString(); payload.senderId = notification.senderId.toString(); payload.receiverId = notification.receiverId.toString(); payload.taskId = notification.taskId?.toString() || null;
    emitNotification({ userId: task.assignedTo.toString(), notification: payload });
}

async function findTaskForPullRequest(payload) {
    const existing = await GitHubPullRequest.findOne({ githubPullRequestId: payload.pull_request.id, githubRepositoryId: payload.repository.id }).select("taskId lastDeliveryId").lean();
    if (existing) return { _id: existing.taskId, lastDeliveryId: existing.lastDeliveryId };
    const tasks = await tasksForText(`${payload.pull_request.title || ""}\n${payload.pull_request.body || ""}`);
    return tasks[0] || null;
}

export async function handleGithubPullRequestWebhook(action, payload, deliveryId, reviewState = null) {
    await connectDB();
    const repository = await activeRepository(payload.repository.id);
    if (!repository) return;
    const task = await findTaskForPullRequest(payload);
    if (!task || task.lastDeliveryId === deliveryId) return;
    const fields = prFields(payload, repository, task, action, deliveryId, reviewState);
    const result = await GitHubPullRequest.findOneAndUpdate(
        { githubPullRequestId: fields.githubPullRequestId, taskId: fields.taskId, lastDeliveryId: { $ne: deliveryId } },
        {
            $set: {
                repositoryId: fields.repositoryId, githubRepositoryId: fields.githubRepositoryId, number: fields.number, nodeId: fields.nodeId, url: fields.url,
                title: fields.title, state: fields.state, merged: fields.merged, mergedAt: fields.mergedAt, authorLogin: fields.authorLogin,
                headRef: fields.headRef, baseRef: fields.baseRef, lastAction: fields.lastAction, lastDeliveryId: deliveryId,
            },
            $setOnInsert: { taskId: fields.taskId, githubPullRequestId: fields.githubPullRequestId },
            $push: { events: fields.event },
        },
        { upsert: true, new: true }
    ).lean();
    if (!result) return;
    await notifyImportantPullRequest(fields.taskId, fields);
    emitTaskGithubActivity({ taskId: fields.taskId.toString(), activity: { type: "pull_request", id: result._id?.toString?.() || null, number: fields.number, title: fields.title, url: fields.url, state: fields.state, merged: fields.merged, action, reviewState } });
}

export async function handleGithubPullRequestReviewWebhook(action, payload, deliveryId) {
    if (action !== "submitted") return;
    const reviewState = payload.review?.state?.toLowerCase();
    if (!reviewState) return;
    await handleGithubPullRequestWebhook("review", payload, deliveryId, reviewState);
}

export async function getGithubActivityForTask({ taskId, user }) {
    await requireTaskAccess({ taskId, user });
    const [commits, pullRequests] = await Promise.all([
        GitHubCommit.find({ taskId }).sort({ committedAt: -1, createdAt: -1 }).limit(100).lean(),
        GitHubPullRequest.find({ taskId }).sort({ updatedAt: -1 }).limit(100).lean(),
    ]);
    const activity = [
        ...commits.map((commit) => ({ type: "commit", id: commit._id.toString(), sha: commit.sha, message: commit.message, url: commit.url, branch: commit.branch, authorName: commit.authorName, occurredAt: commit.committedAt || commit.createdAt })),
        ...pullRequests.flatMap((pr) => (pr.events || []).map((event) => ({ type: "pull_request", id: `${pr._id}-${event.deliveryId}`, number: pr.number, title: pr.title, url: pr.url, state: pr.state, merged: pr.merged, action: event.action, reviewState: event.reviewState, actorLogin: event.actorLogin, occurredAt: event.occurredAt }))),
    ].sort((a, b) => new Date(b.occurredAt) - new Date(a.occurredAt));
    return { activity, pullRequests: pullRequests.map((pr) => ({ _id: pr._id.toString(), number: pr.number, title: pr.title, url: pr.url, state: pr.state, merged: pr.merged, lastAction: pr.lastAction })) };
}

const REPORT_TYPES = new Set(["all", "commit", "pull_request"]);
const REPORT_MAX_LIMIT = 50;
const REPORT_DEFAULT_LIMIT = 20;

function parseReportInteger(value, { fallback, min, max, name }) {
    if (value === undefined || value === null || value === "") return fallback;
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) throw new Error(`Invalid ${name}.`);
    return parsed;
}

function parseReportDate(value, name) {
    if (value === undefined || value === null || value === "") return null;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) throw new Error(`Invalid ${name} date.`);
    return parsed;
}

// Pure input validation for the admin activity report; throws on anything it
// does not recognize so unvalidated values never reach the aggregation.
export function parseGithubActivityReportFilters(query = {}) {
    const type = query.type ? String(query.type) : "all";
    if (!REPORT_TYPES.has(type)) throw new Error("Invalid activity type filter.");
    let repositoryId = null;
    if (query.repositoryId) {
        if (!mongoose.isValidObjectId(query.repositoryId)) throw new Error("Invalid repository filter.");
        repositoryId = String(query.repositoryId);
    }
    const from = parseReportDate(query.from, "from");
    const to = parseReportDate(query.to, "to");
    if (from && to && from > to) throw new Error("Invalid date range.");
    return {
        page: parseReportInteger(query.page, { fallback: 1, min: 1, max: 100000, name: "page" }),
        limit: parseReportInteger(query.limit, { fallback: REPORT_DEFAULT_LIMIT, min: 1, max: REPORT_MAX_LIMIT, name: "limit" }),
        type,
        repositoryId,
        from,
        to,
    };
}

// Builds the aggregation stages for the cross-collection (commits ∪ PR
// events) feed. Exported for tests; contains no user input that has not been
// through parseGithubActivityReportFilters.
export function buildGithubActivityReportPipelines({ repositoryId }) {
    const match = repositoryId ? { repositoryId: new mongoose.Types.ObjectId(repositoryId) } : {};
    const commitPipeline = [
        { $match: match },
        {
            $project: {
                type: { $literal: "commit" }, taskId: 1, repositoryId: 1, title: "$message", sha: 1, url: 1, branch: 1,
                actor: "$authorName", occurredAt: { $ifNull: ["$committedAt", "$createdAt"] },
            },
        },
    ];
    const pullRequestPipeline = [
        { $match: match },
        { $unwind: "$events" },
        {
            $project: {
                type: { $literal: "pull_request" }, taskId: 1, repositoryId: 1, number: 1, title: 1, url: 1, state: 1, merged: 1,
                action: "$events.action", reviewState: "$events.reviewState", actor: "$events.actorLogin", occurredAt: "$events.occurredAt",
            },
        },
    ];
    return { commitPipeline, pullRequestPipeline };
}

// Admin-only (enforced at the route) GitHub activity feed for the Reports
// page: commits and pull request events across all tasks, newest first, with
// type/repository/date filters and offset pagination.
export async function getGithubActivityReport(filters) {
    const { page, limit, type, repositoryId, from, to } = parseGithubActivityReportFilters(filters);
    await connectDB();

    const { commitPipeline, pullRequestPipeline } = buildGithubActivityReportPipelines({ repositoryId });
    const occurredAt = {};
    if (from) occurredAt.$gte = from;
    if (to) occurredAt.$lte = to;
    const tail = [
        ...(from || to ? [{ $match: { occurredAt } }] : []),
        { $sort: { occurredAt: -1, _id: -1 } },
        { $facet: { items: [{ $skip: (page - 1) * limit }, { $limit: limit }], total: [{ $count: "count" }] } },
    ];

    let aggregation;
    if (type === "commit") {
        aggregation = GitHubCommit.aggregate([...commitPipeline, ...tail]);
    } else if (type === "pull_request") {
        aggregation = GitHubPullRequest.aggregate([...pullRequestPipeline, ...tail]);
    } else {
        aggregation = GitHubCommit.aggregate([
            ...commitPipeline,
            { $unionWith: { coll: GitHubPullRequest.collection.name, pipeline: pullRequestPipeline } },
            ...tail,
        ]);
    }

    const [result] = await aggregation;
    const rawItems = result?.items || [];
    const total = result?.total?.[0]?.count || 0;

    // Hydrate task keys/titles and repository names in two batched lookups.
    const taskIds = [...new Set(rawItems.map((item) => item.taskId?.toString()).filter(Boolean))];
    const repositoryIds = [...new Set(rawItems.map((item) => item.repositoryId?.toString()).filter(Boolean))];
    const [tasks, repositories] = await Promise.all([
        taskIds.length ? Task.find({ _id: { $in: taskIds } }).select("taskKey title").lean() : [],
        repositoryIds.length ? Repository.find({ _id: { $in: repositoryIds } }).select("fullName htmlUrl").lean() : [],
    ]);
    const taskById = new Map(tasks.map((task) => [task._id.toString(), task]));
    const repositoryById = new Map(repositories.map((repository) => [repository._id.toString(), repository]));

    const items = rawItems.map((item) => {
        const task = taskById.get(item.taskId?.toString());
        const repository = repositoryById.get(item.repositoryId?.toString());
        return {
            id: `${item.type}-${item._id.toString()}${item.type === "pull_request" ? `-${new Date(item.occurredAt || 0).getTime()}` : ""}`,
            type: item.type,
            title: item.title,
            url: item.url || null,
            actor: item.actor || null,
            occurredAt: item.occurredAt || null,
            sha: item.sha || null,
            branch: item.branch || null,
            number: item.number || null,
            state: item.state || null,
            merged: Boolean(item.merged),
            action: item.action || null,
            reviewState: item.reviewState || null,
            task: task ? { _id: task._id.toString(), taskKey: task.taskKey || null, title: task.title } : null,
            repository: repository ? { _id: repository._id.toString(), fullName: repository.fullName, htmlUrl: repository.htmlUrl } : null,
        };
    });

    return { items, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)), type, repositoryId, from, to };
}

export function validateGithubPushWebhookPayload(payload) {
    if (!payload?.repository?.id || !Array.isArray(payload.commits)) throw new Error("Push webhook payload is invalid.");
}

export function validateGithubPullRequestWebhookPayload(payload) {
    if (!payload?.repository?.id || !payload?.pull_request?.id || !payload?.pull_request?.number || typeof payload.pull_request.title !== "string") throw new Error("Pull request webhook payload is invalid.");
}
