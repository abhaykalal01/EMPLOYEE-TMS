import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import apiRoutes from "@/routes/index";
import githubWebhookRoutes from "@/routes/githubWebhookRoutes";

// Shared by Express CORS and Socket.IO (lib/socket.cjs) so both surfaces
// accept exactly the same origins. Production adds origins through the
// comma-separated CORS_ALLOWED_ORIGINS env var.
export function getAllowedOrigins() {
    const extra = (process.env.CORS_ALLOWED_ORIGINS || "")
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean);

    return [
        ...new Set(
            [
                "http://localhost:3000",
                "http://127.0.0.1:3000",
                process.env.FRONTEND_URL,
                process.env.NEXT_PUBLIC_APP_URL,
                ...extra,
            ].filter(Boolean)
        ),
    ];
}

export function createApp() {
    const app = express();

    // Behind a TLS-terminating reverse proxy (nginx/Caddy/ALB) this makes
    // req.ip and req.secure reflect the real client. TRUST_PROXY accepts the
    // standard Express values ("1", "true", "loopback", a CIDR, ...).
    if (process.env.TRUST_PROXY) {
        const value = process.env.TRUST_PROXY;
        app.set("trust proxy", value === "true" ? true : /^\d+$/.test(value) ? Number(value) : value);
    }
    app.disable("x-powered-by");

    // Minimal security headers for a JSON API (dependency-free; the frontend
    // is served separately, so no CSP is set here).
    app.use((req, res, next) => {
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("X-Frame-Options", "DENY");
        res.setHeader("Referrer-Policy", "no-referrer");
        if (process.env.NODE_ENV === "production") {
            res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
        }
        next();
    });

    const allowedOrigins = getAllowedOrigins();

    app.use(
        cors({
            origin: (origin, callback) => {
                if (!origin || allowedOrigins.includes(origin)) {
                    callback(null, true);
                    return;
                }
                const error = new Error("Not allowed by CORS");
                error.status = 403;
                callback(error);
            },
            credentials: true,
        })
    );

    // GitHub webhook signature verification needs the raw body bytes, so this
    // route is mounted before express.json() with a raw parser (req.body is a
    // Buffer here and only here).
    app.use(
        "/api/github/webhooks",
        express.raw({ type: "application/json", limit: "1mb" }),
        githubWebhookRoutes
    );

    app.use(express.json());
    app.use(cookieParser());

    app.get("/", (req, res) => {
        res.json({ name: "employee-tms-backend", status: "ok" });
    });

    // Unauthenticated liveness/readiness probe for load balancers and uptime
    // monitors. Exposes connection state only — no versions, hosts, or names.
    app.get("/api/health", (req, res) => {
        const dbReady = mongoose.connection.readyState === 1;
        res.status(dbReady ? 200 : 503).json({
            status: dbReady ? "ok" : "degraded",
            db: dbReady ? "connected" : "disconnected",
            uptime: Math.floor(process.uptime()),
        });
    });

    app.use("/api", apiRoutes);

    app.use((req, res) => {
        res.status(404).json({ error: "Not found" });
    });

    // Express error handler (e.g. CORS rejections, JSON parse errors). Never
    // reflect internal error messages in production responses.
    app.use((err, req, res, next) => {
        const status = err.status || (err.type === "entity.parse.failed" ? 400 : 500);
        if (status >= 500) console.error("Unhandled API error:", err);
        const message =
            status === 403 ? "Not allowed by CORS" :
            status === 400 ? "Invalid request body." :
            process.env.NODE_ENV === "production" ? "Internal Server Error" : err.message || "Internal Server Error";
        res.status(status).json({ error: message });
    });

    return app;
}
