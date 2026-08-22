// Ported from src/actions/taskActions.js (create/update/delete/status — same
// validation, notification, and email behavior; revalidatePath/redirect stay
// in the frontend actions) plus read endpoints backed by the unchanged
// taskService.
import mongoose from "mongoose";
import Task from "@/models/Task";
import User from "@/models/User";
import { connectDB } from "@/lib/db";
import { createNotification, emitNotification } from "@/lib/notifications";
import { nextTaskKey } from "@/lib/taskKey";
import { queueEmail } from "@/lib/mail";
import { taskAssignedEmailTemplate, taskStatusChangedEmailTemplate } from "@/lib/emailTemplates";
import {
    getTasks,
    getTasksPaginated,
    getTasksForUser,
    getTasksForUserPaginated,
    getTaskById,
    getTaskStatsForUser,
} from "@/services/taskService";
import { requireTaskAccess } from "@/services/githubIssueService";

const VALID_STATUSES = ["Pending", "In Progress", "Completed"];

async function notifyRecipients({ actor, recipients, message, type }) {
    for (const recipient of recipients) {
        if (!recipient?.userId || recipient.userId === actor?._id) {
            continue;
        }

        const notification = await createNotification({
            senderId: actor._id,
            receiverId: recipient.userId,
            senderName: actor.name || (actor.role === "admin" ? "Admin" : "Employee"),
            message,
            type,
        });

        if (notification) {
            const payload = notification.toObject();
            payload._id = notification._id.toString();
            payload.senderId = notification.senderId.toString();
            payload.receiverId = notification.receiverId.toString();
            emitNotification({ userId: recipient.userId, notification: payload });
        }
    }
}

export async function listTasksPaginated(req, res) {
    try {
        const { page, limit, search } = req.query;
        const result = await getTasksPaginated({
            page: page || 1,
            limit: limit || 10,
            search: search || "",
        });
        return res.json(result);
    } catch (error) {
        console.error("GET /api/tasks error:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch tasks" });
    }
}

export async function listAllTasks(req, res) {
    try {
        const tasks = await getTasks();
        return res.json({ tasks });
    } catch (error) {
        console.error("GET /api/tasks/all error:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch tasks" });
    }
}

export async function listMyTasksPaginated(req, res) {
    try {
        const { page, limit, status } = req.query;
        const result = await getTasksForUserPaginated({
            user: req.user,
            page: page || 1,
            limit: limit || 10,
            statusFilter: status || "",
        });
        return res.json(result);
    } catch (error) {
        console.error("GET /api/tasks/mine error:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch tasks" });
    }
}

export async function listMyTasks(req, res) {
    try {
        const tasks = await getTasksForUser(req.user);
        return res.json({ tasks });
    } catch (error) {
        console.error("GET /api/tasks/mine/all error:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch tasks" });
    }
}

export async function myTaskStats(req, res) {
    try {
        const stats = await getTaskStatsForUser(req.user);
        return res.json({ stats });
    } catch (error) {
        console.error("GET /api/tasks/stats error:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch task stats" });
    }
}

export async function taskById(req, res) {
    try {
        await requireTaskAccess({ taskId: req.params.id, user: req.user });
        const task = await getTaskById(req.params.id);

        if (!task) {
            return res.status(404).json({ error: "Task not found." });
        }

        return res.json({ task });
    } catch (error) {
        if (error.message?.includes("not authorized")) {
            return res.status(403).json({ error: error.message });
        }
        if (error.message === "Invalid task id.") {
            return res.status(404).json({ error: "Task not found." });
        }
        console.error("GET /api/tasks/:id error:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch task" });
    }
}

export async function createTask(req, res) {
    try {
        const actor = req.user;
        await connectDB();

        const title = (req.body?.title || "").toString().trim();
        const status = (req.body?.status || "Pending").toString();
        const assignedTo = (req.body?.assignedTo || "").toString().trim();

        if (!title) {
            return res.status(400).json({ error: "Title is required." });
        }

        if (!VALID_STATUSES.includes(status)) {
            return res.status(400).json({ error: "Invalid status." });
        }

        const taskData = { title, status };

        if (assignedTo) {
            if (!mongoose.isValidObjectId(assignedTo)) {
                return res.status(400).json({ error: "Invalid employee selected." });
            }
            taskData.assignedTo = assignedTo;
        }

        taskData.taskKey = await nextTaskKey();

        const task = await Task.create(taskData);

        if (task.assignedTo) {
            await notifyRecipients({
                actor,
                recipients: [{ userId: task.assignedTo.toString() }],
                message: `${actor.name || "Admin"} assigned you a new task: ${task.title}`,
                type: "task_assigned",
            });

            const employee = await User.findById(task.assignedTo);
            if (employee && employee.email) {
                queueEmail({
                    to: employee.email,
                    ...taskAssignedEmailTemplate({
                        employeeName: employee.name,
                        taskTitle: task.title,
                        creatorName: actor.name || "Admin",
                    }),
                });
            }
        }

        return res.status(201).json({ success: true, task: { _id: task._id.toString(), title: task.title, status: task.status, taskKey: task.taskKey } });
    } catch (error) {
        console.error("Create task error:", error);
        return res.status(500).json({ error: error.message || "Failed to create task" });
    }
}

export async function updateTask(req, res) {
    try {
        const actor = req.user;
        await connectDB();

        const id = (req.params.id || "").toString();
        const title = (req.body?.title || "").toString().trim();
        const status = (req.body?.status || "Pending").toString();
        const assignedTo = (req.body?.assignedTo || "").toString().trim();

        if (!title) {
            return res.status(400).json({ error: "Title is required." });
        }

        if (!VALID_STATUSES.includes(status)) {
            return res.status(400).json({ error: "Invalid status." });
        }

        const updateData = { title, status };

        if (assignedTo) {
            if (!mongoose.isValidObjectId(assignedTo)) {
                return res.status(400).json({ error: "Invalid employee selected." });
            }
            updateData.assignedTo = assignedTo;
        } else {
            updateData.assignedTo = null;
        }

        const previousTask = await Task.findById(id);
        const task = await Task.findByIdAndUpdate(id, updateData, { new: true });

        if (task?.assignedTo) {
            await notifyRecipients({
                actor,
                recipients: [{ userId: task.assignedTo.toString() }],
                message: `${actor.name || "Admin"} updated task: ${task.title}`,
                type: "task_updated",
            });

            if (task.assignedTo.toString() !== previousTask?.assignedTo?.toString()) {
                const employee = await User.findById(task.assignedTo);
                if (employee && employee.email) {
                    queueEmail({
                        to: employee.email,
                        ...taskAssignedEmailTemplate({
                            employeeName: employee.name,
                            taskTitle: task.title,
                            creatorName: actor.name || "Admin",
                        }),
                    });
                }
            } else if (previousTask && previousTask.status !== status) {
                const employee = await User.findById(task.assignedTo);
                if (employee && employee.email) {
                    queueEmail({
                        to: employee.email,
                        ...taskStatusChangedEmailTemplate({
                            recipientName: employee.name,
                            taskTitle: task.title,
                            oldStatus: previousTask.status,
                            newStatus: status,
                            actorName: actor.name || "Admin",
                        }),
                    });
                }
            }
        } else if (previousTask?.assignedTo && !task?.assignedTo) {
            await notifyRecipients({
                actor,
                recipients: [{ userId: previousTask.assignedTo.toString() }],
                message: `${actor.name || "Admin"} removed you from task: ${task?.title || "a task"}`,
                type: "task_updated",
            });
        }

        return res.json({ success: true });
    } catch (error) {
        console.error("Update task error:", error);
        return res.status(500).json({ error: error.message || "Failed to update task" });
    }
}

export async function updateTaskStatus(req, res) {
    try {
        const user = req.user;
        await connectDB();

        const id = (req.params.id || "").toString();
        const status = (req.body?.status || "").toString();

        if (!id || !mongoose.isValidObjectId(id)) {
            return res.status(400).json({ error: "Invalid task id." });
        }

        if (!VALID_STATUSES.includes(status)) {
            return res.status(400).json({ error: "Invalid status." });
        }

        const task = await Task.findById(id);

        if (!task) {
            return res.status(404).json({ error: "Task not found." });
        }

        if (user.role !== "admin") {
            if (!task.assignedTo || task.assignedTo.toString() !== user._id) {
                return res.status(403).json({ error: "You can only update tasks assigned to you." });
            }
        }

        const updatedTask = await Task.findByIdAndUpdate(id, { status }, { new: true });

        if (user.role === "admin" && updatedTask?.assignedTo) {
            await notifyRecipients({
                actor: user,
                recipients: [{ userId: updatedTask.assignedTo.toString() }],
                message: `${user.name || "Admin"} changed task status to ${status}: ${updatedTask.title}`,
                type: "task_status_updated",
            });
        }

        if (user.role !== "admin") {
            const admins = await mongoose.model("User").find({ role: "admin" }).select("_id");
            await notifyRecipients({
                actor: user,
                recipients: admins.map((admin) => ({ userId: admin._id.toString() })),
                message: `${user.name || "Employee"} marked task '${updatedTask.title}' as ${status}.`,
                type: "task_status_updated",
            });
        }

        if (task.status !== status) {
            if (user.role === "admin" && updatedTask?.assignedTo) {
                const employee = await User.findById(updatedTask.assignedTo);
                if (employee && employee.email) {
                    queueEmail({
                        to: employee.email,
                        ...taskStatusChangedEmailTemplate({
                            recipientName: employee.name,
                            taskTitle: updatedTask.title,
                            oldStatus: task.status,
                            newStatus: status,
                            actorName: user.name || "Admin",
                        }),
                    });
                }
            } else if (user.role !== "admin") {
                const admins = await User.find({ role: "admin" }).select("name email");
                for (const admin of admins) {
                    if (admin.email) {
                        queueEmail({
                            to: admin.email,
                            ...taskStatusChangedEmailTemplate({
                                recipientName: admin.name,
                                taskTitle: updatedTask.title,
                                oldStatus: task.status,
                                newStatus: status,
                                actorName: user.name || "Employee",
                            }),
                        });
                    }
                }
            }
        }

        return res.json({ success: true });
    } catch (error) {
        console.error("Update task status error:", error);
        return res.status(500).json({ error: error.message || "Failed to update task status" });
    }
}

export async function deleteTask(req, res) {
    try {
        const actor = req.user;
        await connectDB();

        const id = (req.params.id || "").toString();
        const task = await Task.findById(id);

        await Task.findByIdAndDelete(id);

        if (task?.assignedTo) {
            await notifyRecipients({
                actor,
                recipients: [{ userId: task.assignedTo.toString() }],
                message: `${actor.name || "Admin"} deleted task: ${task.title}`,
                type: "task_deleted",
            });
        }

        return res.json({ success: true });
    } catch (error) {
        console.error("Delete task error:", error);
        return res.status(500).json({ error: error.message || "Failed to delete task" });
    }
}
