// Dependency-free fixed-window rate limiter for abuse protection on the
// GitHub webhook and API surfaces. In-memory by design: limits are per
// process, which is sufficient for a single-node deployment and degrades
// safely (never blocks legitimate traffic across restarts).
import { auditLog } from "@/lib/auditLog";

function defaultKeyGenerator(req) {
    // req.ip honors app.set("trust proxy", ...) so proxied deployments see the
    // real client address instead of the reverse proxy's.
    return req.ip || req.socket?.remoteAddress || "unknown";
}

export function createRateLimiter({ name, windowMs, max, keyGenerator = defaultKeyGenerator, now = Date.now }) {
    if (!name || !Number.isFinite(windowMs) || windowMs <= 0 || !Number.isFinite(max) || max <= 0) {
        throw new Error("createRateLimiter requires a name, a positive windowMs, and a positive max.");
    }

    const hits = new Map();

    function sweep(currentTime) {
        // Cheap periodic cleanup keeps the map bounded without timers.
        if (hits.size <= 10_000) return;
        for (const [key, entry] of hits) {
            if (entry.resetAt <= currentTime) hits.delete(key);
        }
    }

    function middleware(req, res, next) {
        const currentTime = now();
        const key = String(keyGenerator(req));
        let entry = hits.get(key);
        if (!entry || entry.resetAt <= currentTime) {
            entry = { count: 0, resetAt: currentTime + windowMs };
            hits.set(key, entry);
            sweep(currentTime);
        }
        entry.count += 1;

        const remaining = Math.max(0, max - entry.count);
        res.setHeader("RateLimit-Limit", String(max));
        res.setHeader("RateLimit-Remaining", String(remaining));

        if (entry.count > max) {
            const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - currentTime) / 1000));
            res.setHeader("Retry-After", String(retryAfterSeconds));
            // Only audit the first rejection per window per key to avoid a
            // flood of log lines amplifying the abuse itself.
            if (entry.count === max + 1) {
                auditLog("rate_limit.exceeded", { limiter: name, key, max, windowMs });
            }
            res.status(429).json({ error: "Too many requests. Please try again later." });
            return;
        }
        next();
    }

    middleware.reset = () => hits.clear();
    return middleware;
}

function envInteger(name, fallback) {
    const value = Number.parseInt(process.env[name] || "", 10);
    return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

// GitHub redelivers webhooks in bursts, so this ceiling is generous; it only
// exists to stop unauthenticated flooding of the HMAC verification path.
export const githubWebhookRateLimiter = createRateLimiter({
    name: "github-webhook",
    windowMs: envInteger("GITHUB_WEBHOOK_RATE_WINDOW_MS", 60_000),
    max: envInteger("GITHUB_WEBHOOK_RATE_MAX", 120),
});

// Authenticated GitHub API routes (OAuth start, issue creation, repository
// listing) call the GitHub REST API downstream; this protects both our
// process and the installation's GitHub rate budget.
export const githubApiRateLimiter = createRateLimiter({
    name: "github-api",
    windowMs: envInteger("GITHUB_API_RATE_WINDOW_MS", 60_000),
    max: envInteger("GITHUB_API_RATE_MAX", 30),
    keyGenerator: (req) => req.user?._id?.toString() || defaultKeyGenerator(req),
});
