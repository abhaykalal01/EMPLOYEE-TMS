import { Router } from "express";
import authRoutes from "@/routes/authRoutes";
import taskRoutes from "@/routes/taskRoutes";
import employeeRoutes from "@/routes/employeeRoutes";
import notificationRoutes from "@/routes/notificationRoutes";
import taskCommentRoutes from "@/routes/taskCommentRoutes";
import githubRoutes from "@/routes/githubRoutes";
import repositoryRoutes from "@/routes/repositoryRoutes";
import { testEmail } from "@/controllers/emailController";
import { listAllUsers } from "@/controllers/employeeController";
import { githubActivityReport } from "@/controllers/githubActivityController";
import { attachUser, requireAdmin } from "@/middleware/auth";

const router = Router();

router.use("/auth", authRoutes);
router.use("/tasks", taskRoutes);
router.use("/employees", employeeRoutes);
router.use("/notifications", notificationRoutes);
router.use("/task-comments", taskCommentRoutes);
router.use("/github", githubRoutes);
router.use("/repositories", repositoryRoutes);

// was GET /api/users equivalent (userService.getUsers, used by reports page)
router.get("/users", requireAdmin, listAllUsers);

// Phase 7: cross-task GitHub activity feed for the admin Reports page.
router.get("/reports/github-activity", requireAdmin, githubActivityReport);

// was POST /api/test-email (route handled its own admin check → attachUser)
router.post("/test-email", attachUser, testEmail);

// was GET /api/socket (health check; Socket.IO is attached to this server)
router.get("/socket", (req, res) => {
    res.json({ ok: true });
});

export default router;
