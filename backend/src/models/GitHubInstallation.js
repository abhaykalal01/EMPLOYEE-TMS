import mongoose from "mongoose";

// Installation metadata only. No installation access token is created or
// stored during Phase 2; that is deliberately deferred to later phases.
const gitHubInstallationSchema = new mongoose.Schema(
    {
        installationId: {
            type: Number,
            required: true,
            unique: true,
            index: true,
        },
        appId: {
            type: Number,
            default: null,
        },
        accountId: {
            type: Number,
            default: null,
        },
        accountLogin: {
            type: String,
            required: true,
        },
        accountType: {
            type: String,
            default: null,
        },
        accountAvatarUrl: {
            type: String,
            default: null,
        },
        repositorySelection: {
            type: String,
            enum: ["all", "selected"],
            default: null,
        },
        permissions: {
            type: mongoose.Schema.Types.Mixed,
            default: {},
        },
        suspendedAt: {
            type: Date,
            default: null,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        lastSeenAt: {
            type: Date,
            default: Date.now,
        },
        authorizedUsers: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
            },
        ],
    },
    { timestamps: true }
);

gitHubInstallationSchema.index({ authorizedUsers: 1 });

export default mongoose.models.GitHubInstallation || mongoose.model("GitHubInstallation", gitHubInstallationSchema);
