import { backendFetch } from "@/lib/backendApi";

export async function getGithubConnectionStatus() {
    return backendFetch("/api/github/status");
}
export async function getRegisteredRepositories() { const data = await backendFetch("/api/repositories"); return data.repositories; }
export async function getAuthorizedInstallations() { const data = await backendFetch("/api/repositories/installations"); return data.installations; }
export async function getAvailableRepositories(installationId) { const data = await backendFetch(`/api/repositories/available?installationId=${encodeURIComponent(installationId)}`); return data.repositories; }

// Phase 7: admin GitHub activity feed for the Reports page.
export async function getGithubActivityReport({ page = 1, limit = 20, type = "all", repositoryId = "" } = {}) {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (type && type !== "all") params.set("type", type);
    if (repositoryId) params.set("repositoryId", repositoryId);
    return backendFetch(`/api/reports/github-activity?${params}`);
}
