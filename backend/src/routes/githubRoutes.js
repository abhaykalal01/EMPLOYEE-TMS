import { Router } from "express";
import {
    completeGithubOAuthCallback,
    disconnectGithub,
    githubConnectionStatus,
    startGithubOAuth,
} from "@/controllers/githubController";
import { requireAuth } from "@/middleware/auth";
import { githubApiRateLimiter } from "@/middleware/rateLimit";

const router = Router();

// Both roles can authorize and disconnect their own GitHub identity. The
// callback authenticates the originating user through signed OAuth state.
// Rate limits protect the downstream GitHub OAuth endpoints from abuse.
router.get("/oauth/start", requireAuth, githubApiRateLimiter, startGithubOAuth);
router.get("/oauth/callback", githubApiRateLimiter, completeGithubOAuthCallback);
router.get("/status", requireAuth, githubConnectionStatus);
router.delete("/connection", requireAuth, disconnectGithub);

export default router;
