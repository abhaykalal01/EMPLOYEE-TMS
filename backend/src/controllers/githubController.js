import crypto from "node:crypto";
import { auditLog } from "@/lib/auditLog";
import {
    buildGithubAuthorizationUrl,
    completeGithubOAuth,
    createGithubOAuthState,
    disconnectGithubConnection,
    getGithubConnectionStatus,
    getGithubOAuthStateCookieName,
    hasGithubOAuthConfiguration,
    verifyGithubOAuthState,
} from "@/services/githubService";

function frontendSettingsUrl(params) {
    const base = process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const url = new URL("/dashboard/settings/github", base);
    for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
    }
    return url.toString();
}

function clearStateCookie(res) {
    res.clearCookie(getGithubOAuthStateCookieName(), { path: "/api/github/oauth/callback" });
}

export async function startGithubOAuth(req, res) {
    try {
        if (!hasGithubOAuthConfiguration()) {
            return res.status(503).json({ error: "GitHub integration has not been configured by an administrator." });
        }

        const state = createGithubOAuthState(req.user);
        res.cookie(getGithubOAuthStateCookieName(), state, {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            maxAge: 10 * 60 * 1000,
            path: "/api/github/oauth/callback",
        });
        return res.redirect(buildGithubAuthorizationUrl(state));
    } catch (error) {
        console.error("Start GitHub OAuth error:", error);
        return res.status(500).json({ error: "Unable to start GitHub authorization." });
    }
}

export async function completeGithubOAuthCallback(req, res) {
    const stateCookieName = getGithubOAuthStateCookieName();
    try {
        const providerError = req.query?.error;
        if (providerError) {
            clearStateCookie(res);
            return res.redirect(frontendSettingsUrl({ github: "error", reason: "authorization_denied" }));
        }

        const state = typeof req.query?.state === "string" ? req.query.state : "";
        const cookieState = req.cookies?.[stateCookieName] || "";

        if (!state || !cookieState || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(cookieState))) {
            clearStateCookie(res);
            return res.redirect(frontendSettingsUrl({ github: "error", reason: "invalid_state" }));
        }

        const { userId } = verifyGithubOAuthState(state);
        await completeGithubOAuth({ code: req.query?.code, userId });
        clearStateCookie(res);
        auditLog("github.connection.created", { userId });
        return res.redirect(frontendSettingsUrl({ github: "connected" }));
    } catch (error) {
        console.error("GitHub OAuth callback error:", error);
        auditLog("github.oauth.callback_failed", { ip: req.ip }, { level: "warn" });
        clearStateCookie(res);
        return res.redirect(frontendSettingsUrl({ github: "error", reason: "callback_failed" }));
    }
}

export async function githubConnectionStatus(req, res) {
    try {
        const status = await getGithubConnectionStatus(req.user._id);
        return res.json(status);
    } catch (error) {
        console.error("GET /api/github/status error:", error);
        return res.status(500).json({ error: "Failed to load GitHub connection status." });
    }
}

export async function disconnectGithub(req, res) {
    try {
        await disconnectGithubConnection(req.user._id);
        auditLog("github.connection.deleted", { userId: req.user._id });
        return res.json({ success: true });
    } catch (error) {
        console.error("DELETE /api/github/connection error:", error);
        return res.status(500).json({ error: "Failed to disconnect GitHub." });
    }
}
