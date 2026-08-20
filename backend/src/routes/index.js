import { Router } from "express";
import authRoutes from "@/routes/authRoutes";
import taskRoutes from "@/routes/taskRoutes";
import employeeRoutes from "@/routes/employeeRoutes";
import notificationRoutes from "@/routes/notificationRoutes";
import taskCommentRoutes from "@/routes/taskCommentRoutes";
import { testEmail } from "@/controllers/emailController";
import { listAllUsers } from "@/controllers/employeeController";
import { attachUser, requireAdmin } from "@/middleware/auth";

const router = Router();

router.use("/auth", authRoutes);
router.use("/tasks", taskRoutes);
router.use("/employees", employeeRoutes);
router.use("/notifications", notificationRoutes);
router.use("/task-comments", taskCommentRoutes);

// was GET /api/users equivalent (userService.getUsers, used by reports page)
router.get("/users", requireAdmin, listAllUsers);

// was POST /api/test-email (route handled its own admin check → attachUser)
router.post("/test-email", attachUser, testEmail);

// was GET /api/socket (health check; Socket.IO is attached to this server)
router.get("/socket", (req, res) => {
    res.json({ ok: true });
});

export default router;
