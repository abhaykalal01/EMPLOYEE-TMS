import mongoose from "mongoose";

// One GitHub App user authorization per Employee TMS user. Tokens are always
// encrypted by githubService before they reach this model.
const githubConnectionSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            unique: true,
            index: true,
        },
        githubUserId: {
            type: Number,
            required: true,
            index: true,
        },
        login: {
            type: String,
            required: true,
        },
        avatarUrl: {
            type: String,
            default: null,
        },
        accessTokenEncrypted: {
            type: String,
            required: true,
            select: false,
        },
        refreshTokenEncrypted: {
            type: String,
            default: null,
            select: false,
        },
        expiresAt: {
            type: Date,
            default: null,
        },
        refreshTokenExpiresAt: {
            type: Date,
            default: null,
        },
    },
    { timestamps: true }
);

githubConnectionSchema.index({ githubUserId: 1 });

export default mongoose.models.GithubConnection || mongoose.model("GithubConnection", githubConnectionSchema);
