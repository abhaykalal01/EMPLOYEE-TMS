import { createIssueForTask, linkExistingIssueToTask, listIssueRepositoriesForTask, unlinkIssueFromTask } from "@/services/githubIssueService";

function statusFor(error) {
    if (error.message === "Task not found.") return 404;
    if (error.message.includes("not authorized")) return 403;
    if (error.rateLimited) return 429;
    if (error.name === "GithubReauthorizationRequiredError") return 401;
    return 400;
}

export async function issueRepositories(req, res) {
    try { return res.json({ repositories: await listIssueRepositoriesForTask({ taskId: req.params.id, user: req.user }) }); }
    catch (error) { return res.status(statusFor(error)).json({ error: error.message || "Unable to load GitHub repositories." }); }
}

export async function createGithubIssue(req, res) {
    try {
        const issue = await createIssueForTask({ taskId: req.params.id, user: req.user, repositoryId: req.body?.repositoryId, syncEnabled: req.body?.syncEnabled });
        return res.status(201).json({ issue });
    } catch (error) { return res.status(statusFor(error)).json({ error: error.message || "Unable to create GitHub issue." }); }
}

export async function linkGithubIssue(req, res) {
    try {
        const issue = await linkExistingIssueToTask({ taskId: req.params.id, user: req.user, repositoryId: req.body?.repositoryId, issueNumber: req.body?.issueNumber, syncEnabled: req.body?.syncEnabled });
        return res.json({ issue });
    } catch (error) { return res.status(statusFor(error)).json({ error: error.message || "Unable to link GitHub issue." }); }
}

export async function unlinkGithubIssue(req, res) {
    try { await unlinkIssueFromTask({ taskId: req.params.id, user: req.user }); return res.json({ success: true }); }
    catch (error) { return res.status(statusFor(error)).json({ error: error.message || "Unable to unlink GitHub issue." }); }
}
