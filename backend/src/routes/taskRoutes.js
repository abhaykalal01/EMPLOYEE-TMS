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

const router = Router();

// Static paths must be declared before "/:id"
router.get("/", requireAdmin, listTasksPaginated);
router.get("/all", requireAdmin, listAllTasks);
router.get("/mine", requireAuth, listMyTasksPaginated);
router.get("/mine/all", requireAuth, listMyTasks);
router.get("/stats", requireAuth, myTaskStats);
router.get("/:id", requireAuth, taskById);

router.post("/", requireAdmin, createTask);
router.put("/:id", requireAdmin, updateTask);
router.patch("/:id/status", requireAuth, updateTaskStatus);
router.delete("/:id", requireAdmin, deleteTask);

export default router;
