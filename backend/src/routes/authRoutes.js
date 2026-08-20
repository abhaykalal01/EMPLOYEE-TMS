import { Router } from "express";
import { login, me, registerAdmin, registerLegacy } from "@/controllers/authController";
import { requestPasswordReset, resetPassword } from "@/controllers/passwordResetController";
import { requireAuth } from "@/middleware/auth";

const router = Router();

// Real login used by the frontend loginUser server action
router.post("/login", login);
router.get("/me", requireAuth, me);

// Preserved monolith endpoints
router.post("/admin", registerAdmin); // was POST /api/auth/admin
router.post("/register", registerLegacy); // was POST /api/auth/login (legacy admin creation)

// Ported from src/actions/passwordResetActions.js
router.post("/forgot-password", requestPasswordReset);
router.post("/reset-password", resetPassword);

export default router;
