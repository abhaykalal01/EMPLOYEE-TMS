import mongoose from "mongoose";

// A repository deliberately contains metadata and configuration only. GitHub
// App installation tokens are minted per request and are never persisted.
const repositorySchema = new mongoose.Schema(
    {
        githubRepositoryId: {
            type: Number,
            required: true,
            unique: true,
            index: true,
        },
        installationId: {
            type: Number,
            required: true,
            index: true,
        },
        ownerLogin: {
            type: String,
            required: true,
        },
        name: {
            type: String,
            required: true,
        },
        fullName: {
            type: String,
            required: true,
        },
        htmlUrl: {
            type: String,
            required: true,
        },
        isPrivate: {
            type: Boolean,
            default: true,
        },
        defaultBranch: {
            type: String,
            default: null,
        },
        // Administrators control enabled state. Webhooks can make a repo
        // unavailable, but never silently re-enable a manually disabled repo.
        isEnabled: {
            type: Boolean,
            default: true,
        },
        isAvailable: {
            type: Boolean,
            default: true,
        },
        registeredBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        lastSyncedAt: {
            type: Date,
            default: Date.now,
        },
    },
    { timestamps: true }
);

repositorySchema.index({ installationId: 1, isEnabled: 1 });

export default mongoose.models.Repository || mongoose.model("Repository", repositorySchema);
