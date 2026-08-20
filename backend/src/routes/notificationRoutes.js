import { Router } from "express";
import { getNotifications, postNotifications } from "@/controllers/notificationController";
import { attachUser } from "@/middleware/auth";

const router = Router();

// The original Next.js route returned { notifications: [] } with 200 for
// unauthenticated GETs, so attachUser (non-rejecting) is used here.
router.get("/", attachUser, getNotifications);
router.post("/", attachUser, postNotifications);

export default router;
