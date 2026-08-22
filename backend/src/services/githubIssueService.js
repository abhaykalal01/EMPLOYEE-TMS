import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { emitTaskIssueUpdate } from "@/lib/socket";
import { createNotification, emitNotification } from "@/lib/notifications";
import { createGitHubInstallationAccessToken, GithubApiError } from "@/services/githubService";
import GitHubInstallation from "@/models/GitHubInstallation";
import Repository from "@/models/Repository";
import Task from "@/models/Task";
import User from "@/models/User";

const GITHUB_API_URL = "https://api.github.com";
const TASK_STATUSES = { open: "In Progress", closed: "Completed" };

function issueHeaders(token) {
    return { accept: "application/vnd.github+json", authorization: `Bearer ${token}`, "user-agent": "employee-tms", "x-github-api-version": "2022-11-28" };
}

function validPositiveInteger(value) {
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0 ? number : null;
}

function serializeIssue(issue) {
    return {
        issueId: issue.id,
        issueNumber: issue.number,
        nodeId: issue.node_id || null,
        url: issue.html_url,
        state: issue.state,
    };
}

function issueLink(repository, issue, syncEnabled = true, deliveryId = null) {
    return {
        repositoryId: repository._id,
        githubRepositoryId: repository.githubRepositoryId,
        repositoryFullName: repository.fullName,
        ...serializeIssue(issue),
        syncEnabled,
        lastSyncedAt: new Date(),
        lastWebhookDeliveryId: deliveryId,
    };
}

export async function requireTaskAccess({ taskId, user, taskModel = Task, connect = connectDB }) {
    if (!mongoose.isValidObjectId(taskId)) throw new Error("Invalid task id.");
    await connect();
    const task = await taskModel.findById(taskId);
    if (!task) throw new Error("Task not found.");
    if (user.role !== "admin" && (!task.assignedTo || task.assignedTo.toString() !== user._id.toString())) {
        throw new Error("You are not authorized to access this task.");
    }
    return task;
}

async function requireIssueRepositoryAccess({ repositoryId, user, repositoryModel = Repository, installationModel = GitHubInstallation }) {
    if (!mongoose.isValidObjectId(repositoryId)) throw new Error("Invalid repository id.");
    const repository = await repositoryModel.findOne({ _id: repositoryId, isEnabled: true, isAvailable: true }).lean();
    if (!repository) throw new Error("Repository is unavailable.");
    const installation = await installationModel.exists({ installationId: repository.installationId, authorizedUsers: user._id, isActive: true });
    if (!installation) throw new Error("You are not authorized to use this GitHub repository.");
    return repository;
}

export async function listIssueRepositoriesForTask({ taskId, user }) {
    await requireTaskAccess({ taskId, user });
    const installations = await GitHubInstallation.find({ authorizedUsers: user._id, isActive: true }).select("installationId").lean();
    const installationIds = installations.map((installation) => installation.installationId);
    const repositories = await Repository.find({ installationId: { $in: installationIds }, isEnabled: true, isAvailable: true }).sort({ fullName: 1 }).lean();
    return repositories.map((repository) => ({ _id: repository._id.toString(), fullName: repository.fullName, installationId: repository.installationId }));
}

async function githubIssueRequest(repository, path, options = {}) {
    const token = await createGitHubInstallationAccessToken(repository.installationId);
    const response = await fetch(`${GITHUB_API_URL}${path}`, { ...options, headers: { ...issueHeaders(token), ...(options.headers || {}) } });
    const payload = await response.json().catch(() => null);
    // GithubApiError keeps rate-limit failures distinguishable (429 to the
    // client) while still never exposing raw GitHub error payloads.
    if (!response.ok) throw new GithubApiError(response.status, payload, response.headers);
    return payload;
}

async function saveIssueLink({ task, repository, issue, syncEnabled }) {
    if (!issue?.id || !issue?.number || !issue?.html_url || issue.pull_request || !["open", "closed"].includes(issue.state)) {
        throw new Error("GitHub returned an invalid issue.");
    }
    try {
        const updated = await Task.findByIdAndUpdate(task._id, { $set: { githubIssue: issueLink(repository, issue, syncEnabled) } }, { new: true }).lean();
        return updated.githubIssue;
    } catch (error) {
        if (error?.code === 11000) throw new Error("This GitHub issue is already linked to another task.");
        throw error;
    }
}

export async function createIssueForTask({ taskId, user, repositoryId, syncEnabled = true }) {
    const task = await requireTaskAccess({ taskId, user });
    const repository = await requireIssueRepositoryAccess({ repositoryId, user });
    const issue = await githubIssueRequest(repository, `/repos/${encodeURIComponent(repository.ownerLogin)}/${encodeURIComponent(repository.name)}/issues`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: `[${task.taskKey || "TMS"}] ${task.title}`, body: `Created from Employee TMS task ${task.taskKey || task._id}.` }),
    });
    return saveIssueLink({ task, repository, issue, syncEnabled: syncEnabled !== false });
}

export async function linkExistingIssueToTask({ taskId, user, repositoryId, issueNumber, syncEnabled = true }) {
    const normalizedIssueNumber = validPositiveInteger(issueNumber);
    if (!normalizedIssueNumber) throw new Error("Invalid GitHub issue number.");
    const task = await requireTaskAccess({ taskId, user });
    const repository = await requireIssueRepositoryAccess({ repositoryId, user });
    const issue = await githubIssueRequest(repository, `/repositories/${repository.githubRepositoryId}/issues/${normalizedIssueNumber}`);
    return saveIssueLink({ task, repository, issue, syncEnabled: syncEnabled !== false });
}

export async function unlinkIssueFromTask({ taskId, user }) {
    await requireTaskAccess({ taskId, user });
    await Task.findByIdAndUpdate(taskId, { $set: { githubIssue: null } });
}

async function notifyIssueStateChanged(task, previousStatus) {
    if (!task.assignedTo) return;
    const sender = await User.findOne({ role: "admin" }).select("_id name").lean();
    if (!sender) return;
    const notification = await createNotification({
        senderId: sender._id,
        receiverId: task.assignedTo,
        senderName: "GitHub",
        message: `GitHub issue #${task.githubIssue.issueNumber} ${task.githubIssue.state}; task status is now ${task.status}.`,
        type: "github_issue_updated",
        taskId: task._id,
        taskTitle: task.title,
    });
    if (notification) {
        const payload = notification.toObject();
        payload._id = notification._id.toString();
        payload.senderId = notification.senderId.toString();
        payload.receiverId = notification.receiverId.toString();
        payload.taskId = notification.taskId?.toString() || null;
        emitNotification({ userId: task.assignedTo.toString(), notification: payload });
    }
}

// Webhooks only update TMS state; no GitHub write is made here. Combined with
// Phase 4 delivery-id deduplication, this prevents GitHub↔TMS feedback loops.
export async function handleGithubIssuesWebhook(action, payload, deliveryId) {
    if (!["opened", "closed", "reopened"].includes(action) || !payload?.issue?.id || !payload?.repository?.id) return;
    const issueState = action === "closed" ? "closed" : "open";
    const taskStatus = TASK_STATUSES[issueState];
    await connectDB();
    const task = await Task.findOneAndUpdate(
        {
            "githubIssue.githubRepositoryId": payload.repository.id,
            "githubIssue.issueId": payload.issue.id,
            "githubIssue.syncEnabled": true,
            "githubIssue.state": { $ne: issueState },
            "githubIssue.lastWebhookDeliveryId": { $ne: deliveryId },
        },
        { $set: { status: taskStatus, "githubIssue.state": issueState, "githubIssue.lastSyncedAt": new Date(), "githubIssue.lastWebhookDeliveryId": deliveryId } },
        { new: true }
    ).lean();
    if (!task) return;
    await notifyIssueStateChanged(task, null);
    emitTaskIssueUpdate({ taskId: task._id.toString(), issue: task.githubIssue, status: task.status });
}

export function validateGithubIssuesWebhookPayload(payload) {
    if (!payload?.issue || !payload?.repository || !validPositiveInteger(payload.issue.id) || !validPositiveInteger(payload.issue.number) || !validPositiveInteger(payload.repository.id)) {
        throw new Error("Issues webhook payload is invalid.");
    }
}
