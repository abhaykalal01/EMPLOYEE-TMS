// Ported from src/app/api/notifications/route.js — identical request/response
// shapes so the unchanged NotificationBell component keeps working.
import {
    getUserNotifications,
    markNotificationsAsRead,
    markNotificationAsRead,
    deleteNotification,
} from "@/lib/notifications";

export async function getNotifications(req, res) {
    try {
        const user = req.user;

        if (!user) {
            return res.status(200).json({ notifications: [] });
        }

        const notifications = await getUserNotifications(user._id);

        return res.json({ notifications });
    } catch (error) {
        console.error("GET /api/notifications error:", error);
        return res.status(200).json({ notifications: [] });
    }
}

export async function postNotifications(req, res) {
    try {
        const user = req.user;

        if (!user) {
            return res.status(401).json({ error: "Unauthorized" });
        }

        const { markAllRead, notificationId, action } = req.body || {};

        // Mark all as read
        if (markAllRead) {
            await markNotificationsAsRead(user._id);
            return res.json({ success: true });
        }

        // Mark single notification as read
        if (action === "mark-read" && notificationId) {
            const notification = await markNotificationAsRead(notificationId, user._id);
            return res.json({ success: true, notification });
        }

        // Delete notification
        if (action === "delete" && notificationId) {
            await deleteNotification(notificationId, user._id);
            return res.json({ success: true });
        }

        return res.status(400).json({ error: "Invalid action" });
    } catch (error) {
        console.error("POST /api/notifications error:", error);
        return res.status(500).json({ error: "Failed to process request" });
    }
}
