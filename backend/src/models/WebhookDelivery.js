import mongoose from "mongoose";

const RETENTION_DAYS = 30;
const schema = new mongoose.Schema(
    {
        deliveryId: { type: String, required: true, unique: true, index: true, trim: true },
        event: { type: String, required: true, trim: true },
        action: { type: String, default: null },
        status: { type: String, enum: ["received", "processing", "processed", "failed", "ignored"], default: "received" },
        attempts: { type: Number, default: 0, min: 0 },
        // Raw payloads and provider error details are deliberately not retained.
        error: { type: String, default: null, maxlength: 200 },
        receivedAt: { type: Date, default: Date.now },
        processedAt: { type: Date, default: null },
        expiresAt: {
            type: Date,
            default: () => new Date(Date.now() + RETENTION_DAYS * 24 * 60 * 60 * 1000),
            index: { expires: 0 },
        },
    },
    { timestamps: true }
);

// Operational queries: find failed/stuck deliveries newest-first.
schema.index({ status: 1, receivedAt: -1 });

export default mongoose.models.WebhookDelivery || mongoose.model("WebhookDelivery", schema);
