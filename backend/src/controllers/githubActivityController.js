import { getGithubActivityForTask, getGithubActivityReport } from "@/services/githubActivityService";

export async function githubTaskActivity(req, res) {
    try { return res.json(await getGithubActivityForTask({ taskId: req.params.id, user: req.user })); }
    catch (error) {
        const status = error.message === "Task not found." ? 404 : error.message?.includes("not authorized") ? 403 : 400;
        return res.status(status).json({ error: error.message || "Unable to load GitHub activity." });
    }
}

// Admin-only via requireAdmin on the route. Filter validation happens in
// parseGithubActivityReportFilters, so invalid input is a clean 400.
export async function githubActivityReport(req, res) {
    try { return res.json(await getGithubActivityReport(req.query)); }
    catch (error) {
        const status = error.message?.startsWith("Invalid") ? 400 : 500;
        if (status === 500) console.error("GET /api/reports/github-activity error:", error);
        return res.status(status).json({ error: status === 400 ? error.message : "Unable to load the GitHub activity report." });
    }
}
