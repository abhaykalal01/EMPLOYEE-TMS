import { Router } from "express";
import { auditLog } from "@/lib/auditLog";
import { githubWebhookRateLimiter } from "@/middleware/rateLimit";
import { enqueueWebhookDelivery, parseGithubWebhookPayload, registerWebhookDelivery, validateGithubWebhookPayload, validateWebhookDeliveryHeaders, verifyGithubWebhookSignature } from "@/services/githubWebhookService";

const router = Router();

router.post("/", githubWebhookRateLimiter, async (req, res) => {
    if (!process.env.GITHUB_WEBHOOK_SECRET) return res.status(503).json({ error: "GitHub webhook processing is not configured." });
    if (!verifyGithubWebhookSignature(req.body, req.get("x-hub-signature-256"))) {
        auditLog("github.webhook.rejected", { reason: "invalid_signature", ip: req.ip }, { level: "warn" });
        return res.status(401).json({ error: "Invalid webhook signature." });
    }
    try {
        const payload = parseGithubWebhookPayload(req.body);
        const event = req.get("x-github-event");
        const deliveryId = req.get("x-github-delivery");
        validateWebhookDeliveryHeaders({ deliveryId, event });
        validateGithubWebhookPayload(event, payload);
        const { duplicate } = await registerWebhookDelivery({ deliveryId, event, payload });
        if (duplicate) {
            console.info("GitHub webhook duplicate", { deliveryId, event, action: payload.action || null });
            return res.status(202).json({ received: true, duplicate: true });
        }
        res.status(202).json({ received: true, deliveryId });
        enqueueWebhookDelivery({ deliveryId, event, payload });
    } catch {
        auditLog("github.webhook.rejected", { reason: "invalid_payload", ip: req.ip }, { level: "warn" });
        return res.status(400).json({ error: "Invalid GitHub webhook payload." });
    }
});

export default router;
