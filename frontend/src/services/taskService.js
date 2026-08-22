// Same exports and return shapes as the monolith's taskService, now backed by
// the Node.js backend API instead of direct Mongoose queries. The dashboard
// pages that import these functions are byte-identical to the originals.
import { backendFetch } from "@/lib/backendApi";

export async function getTasks() {
    const data = await backendFetch("/api/tasks/all");
    return data.tasks;
}

export async function getTasksPaginated({ page = 1, limit = 10, search = "" } = {}) {
    const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        search: search.toString(),
    });
    return backendFetch(`/api/tasks?${params}`);
}

export async function getTasksForUser(user) {
    const data = await backendFetch("/api/tasks/mine/all");
    return data.tasks;
}

export async function getTasksForUserPaginated({ user, page = 1, limit = 10, statusFilter = "" } = {}) {
    const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        status: statusFilter || "",
    });
    return backendFetch(`/api/tasks/mine?${params}`);
}

export async function getTaskById(id) {
    try {
        const data = await backendFetch(`/api/tasks/${encodeURIComponent(id)}`);
        return data.task;
    } catch {
        // Original returned null for invalid/missing ids
        return null;
    }
}

export async function getTaskStatsForUser(user) {
    const data = await backendFetch("/api/tasks/stats");
    return data.stats;
}

export async function getIssueRepositoriesForTask(id) {
    const data = await backendFetch(`/api/tasks/${encodeURIComponent(id)}/github-issue/repositories`);
    return data.repositories || [];
}

export async function getGithubActivityForTask(id) {
    return backendFetch(`/api/tasks/${encodeURIComponent(id)}/github-activity`);
}
