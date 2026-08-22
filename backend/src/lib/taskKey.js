// Human-readable task keys (TMS-1, TMS-2, ...) — referenced later in GitHub
// branch names, commit messages, and PR titles to link work back to tasks.
import Counter from "@/models/Counter";

export const TASK_KEY_PREFIX = "TMS";

// Word-bounded so e.g. "XTMS-1" or "TMS-1a" never match.
export const TASK_KEY_PATTERN = /\bTMS-(\d+)\b/gi;

export function extractTaskKeys(...texts) {
    const keys = new Set();
    for (const text of texts) {
        if (typeof text !== "string") continue;
        for (const match of text.matchAll(TASK_KEY_PATTERN)) {
            const number = Number(match[1]);
            if (Number.isSafeInteger(number) && number > 0) keys.add(`${TASK_KEY_PREFIX}-${number}`);
        }
    }
    return [...keys];
}

export async function nextTaskKey() {
    const seq = await Counter.nextSequence("task");
    return `${TASK_KEY_PREFIX}-${seq}`;
}
