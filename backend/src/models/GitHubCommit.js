import mongoose from "mongoose";

const gitHubCommitSchema = new mongoose.Schema({
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "Task", required: true, index: true },
    repositoryId: { type: mongoose.Schema.Types.ObjectId, ref: "Repository", required: true, index: true },
    githubRepositoryId: { type: Number, required: true, index: true },
    sha: { type: String, required: true, trim: true },
    message: { type: String, required: true },
    url: { type: String, default: null },
    branch: { type: String, default: null },
    authorName: { type: String, default: null },
    authorEmail: { type: String, default: null },
    committedAt: { type: Date, default: null },
    deliveryId: { type: String, required: true, index: true },
}, { timestamps: true });

gitHubCommitSchema.index({ sha: 1, taskId: 1 }, { unique: true });
gitHubCommitSchema.index({ taskId: 1, committedAt: -1 });
// Reports feed: repository-filtered and global newest-first scans.
gitHubCommitSchema.index({ repositoryId: 1, committedAt: -1 });
gitHubCommitSchema.index({ committedAt: -1 });

export default mongoose.models.GitHubCommit || mongoose.model("GitHubCommit", gitHubCommitSchema);
