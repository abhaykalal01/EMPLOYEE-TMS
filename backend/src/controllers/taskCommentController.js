// Ported from src/app/api/task-comments/route.js — identical request/response
// shapes and socket emissions.
import {
    getTaskComments,
    createTaskComment,
    markCommentAsRead,
    deleteTaskComment,
} from "@/services/taskCommentService";
import { getTaskById } from "@/services/taskService";
import { emitTaskComment, emitCommentDeleted, emitMessageRead } from "@/lib/socket";
import { createNotification, emitNotification } from "@/lib/notifications";

export async function getComments(req, res) {
    try {
        const user = req.user;

        if (!user) {
            return res.status(401).json({ error: "Unauthorized" });
        }

        const taskId = req.query.taskId;

        if (!taskId) {
            return res.status(400).json({ error: "Task ID required" });
        }

        // Verify user has access to this task
        const task = await getTaskById(taskId);

        if (!task) {
            return res.status(404).json({ error: "Task not found" });
        }

        // Only admin or assigned employee can view comments
        if (user.role !== "admin" && task.assignedTo?._id !== user._id) {
            return res.status(403).json({ error: "Forbidden" });
        }

        const comments = await getTaskComments(taskId);

        return res.json({ comments });
    } catch (error) {
        console.error("GET /api/task-comments error:", error);
        return res.status(500).json({ error: "Failed to fetch comments" });
    }
}

export async function postComments(req, res) {
    try {
        const user = req.user;

        if (!user) {
            return res.status(401).json({ error: "Unauthorized" });
        }

        const { taskId, message, action, commentId } = req.body || {};

        // Handle different actions
        if (action === "mark-read" && commentId) {
            const updatedComment = await markCommentAsRead({
                commentId,
                userId: user._id,
            });

            if (updatedComment) {
                emitMessageRead({
                    taskId,
                    commentId,
                    userId: user._id,
                });
            }

            return res.json({ success: true, comment: updatedComment });
        }

        if (action === "delete" && commentId) {
            const result = await deleteTaskComment({
                commentId,
                userId: user._id,
                userRole: user.role,
            });

            emitCommentDeleted({
                taskId,
                commentId,
            });

            return res.json(result);
        }

        // Default: Create new comment
        if (!taskId || !message) {
            return res.status(400).json({ error: "Task ID and message required" });
        }

        // Verify user has access to this task
        const task = await getTaskById(taskId);

        if (!task) {
            return res.status(404).json({ error: "Task not found" });
        }

        // Only admin or assigned employee can comment
        if (user.role !== "admin" && task.assignedTo?._id !== user._id) {
            return res.status(403).json({ error: "Forbidden" });
        }

        const comment = await createTaskComment({
            taskId,
            userId: user._id,
            userName: user.name,
            userRole: user.role,
            message: message.trim(),
        });

        // Emit real-time comment to task room
        emitTaskComment({
            taskId,
            comment,
        });

        // Send notification to other party
        const recipientId = user.role === "admin" ? task.assignedTo?._id : task.assignedTo?._id;

        if (recipientId && recipientId !== user._id) {
            const notification = await createNotification({
                senderId: user._id,
                receiverId: recipientId,
                senderName: user.name,
                message: `New comment on task: ${task.title}`,
                type: "task_comment",
                taskId: task._id,
                taskTitle: task.title,
            });

            if (notification) {
                emitNotification({
                    userId: recipientId,
                    notification: {
                        ...notification.toObject(),
                        _id: notification._id.toString(),
                        senderId: notification.senderId.toString(),
                        receiverId: notification.receiverId.toString(),
                        taskId: notification.taskId?.toString() || null,
                    },
                });
            }
        }

        return res.json({ success: true, comment });
    } catch (error) {
        console.error("POST /api/task-comments error:", error);
        return res.status(500).json({ error: error.message || "Failed to process request" });
    }
}
