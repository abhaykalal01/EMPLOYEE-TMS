import { Router } from "express";
import { getComments, postComments } from "@/controllers/taskCommentController";
import { attachUser } from "@/middleware/auth";

const router = Router();

// Controllers replicate the original route's own 401 handling, so the
// non-rejecting attachUser middleware is used.
router.get("/", attachUser, getComments);
router.post("/", attachUser, postComments);

export default router;
