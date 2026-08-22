"use client";

import { useEffect, useState } from "react";
import { io } from "socket.io-client";

export default function GithubIssuePanel({ taskId, initialIssue, initialStatus, repositories, initialActivity = [], initialPullRequests = [] }) {
    const [issue, setIssue] = useState(initialIssue);
    const [taskStatus, setTaskStatus] = useState(initialStatus);
    const [activity, setActivity] = useState(initialActivity);
    const [pullRequests, setPullRequests] = useState(initialPullRequests);
    const [repositoryId, setRepositoryId] = useState(repositories[0]?._id || "");
    const [issueNumber, setIssueNumber] = useState("");
    const [syncEnabled, setSyncEnabled] = useState(true);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        const socket = io(process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:5000", { transports: ["websocket"], withCredentials: true });
        socket.emit("join-task", { taskId });
        socket.on("task-github-issue:updated", (update) => {
            setIssue(update.issue || null);
            setTaskStatus((current) => update.status || current);
        });
        socket.on("task-github-activity:new", (update) => {
            if (!update.activity) return;
            setActivity((current) => [{ ...update.activity, occurredAt: new Date().toISOString() }, ...current].slice(0, 100));
            if (update.activity.type === "pull_request") {
                setPullRequests((current) => {
                    const rest = current.filter((item) => item.number !== update.activity.number);
                    return [{ ...update.activity }, ...rest];
                });
            }
        });
        return () => socket.disconnect();
    }, [taskId]);

    async function request(path, method, body) {
        setBusy(true); setError("");
        try {
            const response = await fetch(`/api/tasks/${encodeURIComponent(taskId)}${path}`, {
                method,
                headers: body ? { "content-type": "application/json" } : undefined,
                body: body ? JSON.stringify(body) : undefined,
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "GitHub issue request failed.");
            setIssue(data.issue || null);
        } catch (requestError) { setError(requestError.message); }
        finally { setBusy(false); }
    }

    return <section className="mt-8 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold">GitHub Issue</h2>
        {issue ? <div className="mt-3">
            <p><a className="text-blue-600 underline" href={issue.url} target="_blank" rel="noreferrer">{issue.repositoryFullName} #{issue.issueNumber}</a></p>
            <p className="mt-1 text-sm text-slate-600">State: {issue.state} · Sync {issue.syncEnabled ? "enabled" : "disabled"} · TMS status: {taskStatus}</p>
            <button className="mt-3 rounded bg-red-600 px-3 py-2 text-sm text-white disabled:opacity-50" disabled={busy} onClick={() => request("/github-issue", "DELETE")}>Unlink issue</button>
        </div> : <div className="mt-3 space-y-3">
            {repositories.length === 0 ? <p className="text-sm text-slate-600">No enabled GitHub repositories are available to your account.</p> : <>
                <select className="w-full rounded border p-2" value={repositoryId} onChange={(event) => setRepositoryId(event.target.value)}>{repositories.map((repository) => <option key={repository._id} value={repository._id}>{repository.fullName}</option>)}</select>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={syncEnabled} onChange={(event) => setSyncEnabled(event.target.checked)} /> Sync issue state to this task</label>
                <div className="flex flex-wrap gap-2"><button className="rounded bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-50" disabled={busy || !repositoryId} onClick={() => request("/github-issue", "POST", { repositoryId, syncEnabled })}>Create GitHub issue</button>
                    <input className="w-32 rounded border p-2 text-sm" type="number" min="1" placeholder="Issue #" value={issueNumber} onChange={(event) => setIssueNumber(event.target.value)} />
                    <button className="rounded border px-3 py-2 text-sm disabled:opacity-50" disabled={busy || !repositoryId || !issueNumber} onClick={() => request("/github-issue/link", "POST", { repositoryId, issueNumber, syncEnabled })}>Link existing</button></div>
            </>}
        </div>}
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        {pullRequests.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{pullRequests.map((pr) => <a key={pr._id || pr.number} href={pr.url} target="_blank" rel="noreferrer" className={`rounded-full px-3 py-1 text-xs font-medium ${pr.merged ? "bg-purple-100 text-purple-800" : pr.state === "open" ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-700"}`}>PR #{pr.number} {pr.merged ? "merged" : pr.state}</a>)}</div>}
        <div className="mt-5 border-t pt-4"><h3 className="font-medium">GitHub activity</h3>{activity.length ? <ul className="mt-2 space-y-2 text-sm">{activity.map((item) => <li key={item.id || `${item.type}-${item.sha || item.number}-${item.occurredAt}`} className="rounded bg-slate-50 p-2">{item.type === "commit" ? <><strong>Commit</strong> <code>{item.sha?.slice(0, 7)}</code> {item.message} {item.url && <a className="ml-1 text-blue-600 underline" href={item.url} target="_blank" rel="noreferrer">View</a>}</> : <><strong>PR #{item.number}</strong> {item.action === "review" ? `review: ${item.reviewState}` : item.merged ? "merged" : item.action} — {item.title}</>}</li>)}</ul> : <p className="mt-2 text-sm text-slate-600">No linked commit or pull request activity yet.</p>}</div>
    </section>;
}
