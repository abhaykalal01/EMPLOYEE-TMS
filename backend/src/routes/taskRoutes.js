import { Router } from "express";
import {
    listTasksPaginated,
    listAllTasks,
    listMyTasksPaginated,
    listMyTasks,
    myTaskStats,
    taskById,
    createTask,
    updateTask,
    updateTaskStatus,
    deleteTask,
} from "@/controllers/taskController";
import { requireAuth, requireAdmin } from "@/middleware/auth";
import { githubApiRateLimiter } from "@/middleware/rateLimit";
import { createGithubIssue, issueRepositories, linkGithubIssue, unlinkGithubIssue } from "@/controllers/githubIssueController";
import { githubTaskActivity } from "@/controllers/githubActivityController";

const router = Router();

// Static paths must be declared before "/:id"
router.get("/", requireAdmin, listTasksPaginated);
router.get("/all", requireAdmin, listAllTasks);
router.get("/mine", requireAuth, listMyTasksPaginated);
router.get("/mine/all", requireAuth, listMyTasks);
router.get("/stats", requireAuth, myTaskStats);
router.get("/:id/github-issue/repositories", requireAuth, issueRepositories);
router.get("/:id/github-activity", requireAuth, githubTaskActivity);
// Issue create/link call the GitHub REST API, so they share the per-user
// GitHub API rate limit.
router.post("/:id/github-issue", requireAuth, githubApiRateLimiter, createGithubIssue);
router.post("/:id/github-issue/link", requireAuth, githubApiRateLimiter, linkGithubIssue);
router.delete("/:id/github-issue", requireAuth, unlinkGithubIssue);
router.get("/:id", requireAuth, taskById);

router.post("/", requireAdmin, createTask);
router.put("/:id", requireAdmin, updateTask);
router.patch("/:id/status", requireAuth, updateTaskStatus);
router.delete("/:id", requireAdmin, deleteTask);

export default router;
