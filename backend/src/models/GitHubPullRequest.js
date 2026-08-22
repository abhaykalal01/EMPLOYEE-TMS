import mongoose from "mongoose";

const prEventSchema = new mongoose.Schema({
    action: { type: String, required: true },
    reviewState: { type: String, default: null },
    actorLogin: { type: String, default: null },
    deliveryId: { type: String, required: true },
    occurredAt: { type: Date, default: Date.now },
}, { _id: false });

const gitHubPullRequestSchema = new mongoose.Schema({
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "Task", required: true, index: true },
    repositoryId: { type: mongoose.Schema.Types.ObjectId, ref: "Repository", required: true, index: true },
    githubRepositoryId: { type: Number, required: true, index: true },
    githubPullRequestId: { type: Number, required: true },
    number: { type: Number, required: true },
    nodeId: { type: String, default: null },
    url: { type: String, default: null },
    title: { type: String, required: true },
    state: { type: String, enum: ["open", "closed"], required: true },
    merged: { type: Boolean, default: false },
    mergedAt: { type: Date, default: null },
    authorLogin: { type: String, default: null },
    headRef: { type: String, default: null },
    baseRef: { type: String, default: null },
    lastAction: { type: String, default: null },
    lastDeliveryId: { type: String, default: null },
    events: { type: [prEventSchema], default: [] },
}, { timestamps: true });

gitHubPullRequestSchema.index({ githubPullRequestId: 1, taskId: 1 }, { unique: true });
gitHubPullRequestSchema.index({ taskId: 1, updatedAt: -1 });
// Reports feed: repository-filtered scans before the events unwind.
gitHubPullRequestSchema.index({ repositoryId: 1, updatedAt: -1 });

export default mongoose.models.GitHubPullRequest || mongoose.model("GitHubPullRequest", gitHubPullRequestSchema);
