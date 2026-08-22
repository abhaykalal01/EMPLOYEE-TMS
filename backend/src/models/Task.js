import mongoose from "mongoose"; 

const taskSchema =
    new mongoose.Schema(
        {
            title: {
                type: String,
                required: true,
            },

            // Human-readable key (TMS-1, TMS-2, ...) assigned on create via
            // lib/taskKey. Sparse: tasks created before this field existed
            // have none until scripts/backfillTaskKeys.js runs.
            taskKey: {
                type: String,
                unique: true,
                sparse: true,
                immutable: true,
            },

            status: {
                type: String,
                enum: ["Pending", "In Progress", "Completed"],
                default: "Pending",
            },

            assignedTo: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
                default: null,
            },

            // One optional GitHub Issue link per task. Tokens are never kept
            // here; installation access tokens remain short-lived and in memory.
            githubIssue: {
                repositoryId: { type: mongoose.Schema.Types.ObjectId, ref: "Repository", default: null },
                githubRepositoryId: { type: Number, default: null },
                repositoryFullName: { type: String, default: null },
                issueId: { type: Number, default: null },
                issueNumber: { type: Number, default: null },
                nodeId: { type: String, default: null },
                url: { type: String, default: null },
                state: { type: String, enum: ["open", "closed"], default: null },
                syncEnabled: { type: Boolean, default: true },
                lastSyncedAt: { type: Date, default: null },
                lastWebhookDeliveryId: { type: String, default: null },
            },
        },
        {
            timestamps: true,
        }
    );

export default
    mongoose.models.Task ||
    mongoose.model(
        "Task",
        taskSchema
    );

// An issue can be linked to only one TMS task, while unlinked tasks are not
// indexed thanks to the partial filter.
taskSchema.index(
    { "githubIssue.githubRepositoryId": 1, "githubIssue.issueNumber": 1 },
    { unique: true, partialFilterExpression: { "githubIssue.issueId": { $type: "number" } } }
);
