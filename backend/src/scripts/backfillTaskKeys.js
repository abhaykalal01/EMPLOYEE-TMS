// One-time backfill: assigns taskKey (TMS-n) to tasks created before the
// field existed, in creation order. Safe to re-run — only touches tasks
// without a key. Run with: npm run backfill:task-keys
import "dotenv/config";
import mongoose from "mongoose";
import Task from "@/models/Task";
import { connectDB } from "@/lib/db";
import { nextTaskKey } from "@/lib/taskKey";

async function backfillTaskKeys() {
    await connectDB();

    const tasks = await Task.find({ taskKey: { $exists: false } })
        .sort({ createdAt: 1 })
        .select("_id title createdAt");

    if (tasks.length === 0) {
        console.log("All tasks already have a taskKey. Nothing to do.");
        return;
    }

    console.log(`Backfilling taskKey for ${tasks.length} task(s)...`);

    for (const task of tasks) {
        const taskKey = await nextTaskKey();
        // overwriteImmutable: taskKey is immutable in the schema, which would
        // otherwise strip it from query updates — here we set it for the
        // first time, never change an existing one ($exists guard).
        await Task.updateOne(
            { _id: task._id, taskKey: { $exists: false } },
            { $set: { taskKey } },
            { overwriteImmutable: true }
        );
        console.log(`  ${taskKey} -> ${task.title} (${task._id})`);
    }

    console.log("Done.");
}

backfillTaskKeys()
    .catch((error) => {
        console.error("Backfill failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
