import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/getCurrentUser";
import { getTasks } from "@/services/taskService";
import { getUsers, getEmployeeCount } from "@/services/userService";
import { getGithubActivityReport, getRegisteredRepositories } from "@/services/githubService";
import Pagination from "@/components/Pagination";
import { Users, ListChecks, Clock, CheckCircle2, BarChart3, GitCommitHorizontal, GitPullRequest, GitBranch } from "lucide-react";

const c = {
    bg: "var(--app-bg)",
    surface: "var(--app-surface)",
    border: "var(--app-border)",
    text: "var(--app-text)",
    textSecondary: "var(--app-text-secondary)",
    textMuted: "var(--app-text-muted)",
};

const GITHUB_TYPE_TABS = [
    { value: "all", label: "All activity" },
    { value: "commit", label: "Commits" },
    { value: "pull_request", label: "Pull requests" },
];

export default async function ReportsPage({ searchParams }) {
    const user = await getCurrentUser();

    if (!user) {
        redirect("/login");
    }

    if (user.role !== "admin") {
        redirect("/dashboard");
    }

    const params = (await searchParams) || {};
    const ghType = GITHUB_TYPE_TABS.some((tab) => tab.value === params.ghType) ? params.ghType : "all";
    const ghRepo = typeof params.ghRepo === "string" ? params.ghRepo : "";
    const ghPage = Math.max(1, Number.parseInt(params.ghPage, 10) || 1);

    const [tasks, users, employeeCount] = await Promise.all([
        getTasks(),
        getUsers(),
        getEmployeeCount(),
    ]);

    // The GitHub feed degrades gracefully: a backend/GitHub outage must not
    // take down the rest of the reports page.
    let githubReport = null;
    let githubRepositories = [];
    try {
        [githubReport, githubRepositories] = await Promise.all([
            getGithubActivityReport({ page: ghPage, type: ghType, repositoryId: ghRepo }),
            getRegisteredRepositories(),
        ]);
    } catch {
        githubReport = null;
    }

    const adminCount = users.filter((u) => u.role === "admin").length;
    const pendingTasks = tasks.filter((t) => t.status === "Pending").length;
    const inProgressTasks = tasks.filter((t) => t.status === "In Progress").length;
    const completedTasks = tasks.filter((t) => t.status === "Completed").length;
    const unassignedTasks = tasks.filter((t) => !t.assignedTo).length;
    const completionRate = Math.round((completedTasks / Math.max(1, tasks.length)) * 100);

    return (
        <div style={{ background: c.bg, minHeight: "100vh", color: c.text }}>
            <div style={{ maxWidth: "1120px", margin: "0 auto", padding: "28px 20px 64px" }}>
                <div style={{ marginBottom: "24px" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, letterSpacing: "0.12em", color: c.textMuted }}>
                        DASHBOARD&nbsp;/&nbsp;<span style={{ color: "#c4b5fd" }}>REPORTS</span>
                    </div>
                    <h1 style={{ fontSize: "24px", fontWeight: 700, margin: "6px 0 0" }}>HR Reports</h1>
                    <p style={{ fontSize: "13px", color: c.textSecondary, marginTop: "4px" }}>
                        Workforce and task performance summary
                    </p>
                </div>

                <div
                    style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                        gap: "16px",
                        marginBottom: "24px",
                    }}
                >
                    <ReportCard icon={Users} label="Total Employees" value={employeeCount} tone="#c4b5fd" />
                    <ReportCard icon={Users} label="Admins" value={adminCount} tone="#a78bfa" />
                    <ReportCard icon={ListChecks} label="Total Tasks" value={tasks.length} tone={c.text} />
                    <ReportCard icon={Clock} label="Pending" value={pendingTasks} tone="#fcd34d" />
                    <ReportCard icon={BarChart3} label="In Progress" value={inProgressTasks} tone="#93c5fd" />
                    <ReportCard icon={CheckCircle2} label="Completed" value={completedTasks} tone="#6ee7b7" />
                </div>

                <div style={{ display: "grid", gap: "20px", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
                    <div style={{ background: c.surface, border: `1px solid ${c.border}`, borderRadius: "14px", padding: "24px" }}>
                        <h2 style={{ fontSize: "14px", fontWeight: 700, margin: "0 0 16px" }}>Task Completion Rate</h2>
                        <div style={{ fontSize: "36px", fontWeight: 700, color: "#6ee7b7" }}>{completionRate}%</div>
                        <p style={{ fontSize: "13px", color: c.textSecondary, marginTop: "8px" }}>
                            {completedTasks} of {tasks.length} tasks completed
                        </p>
                        <div style={{ height: "8px", borderRadius: "999px", background: "rgba(255,255,255,0.06)", marginTop: "16px", overflow: "hidden" }}>
                            <div
                                style={{
                                    height: "100%",
                                    width: `${completionRate}%`,
                                    background: "linear-gradient(90deg, #7c3aed, #2563eb)",
                                    borderRadius: "999px",
                                }}
                            />
                        </div>
                    </div>

                    <div style={{ background: c.surface, border: `1px solid ${c.border}`, borderRadius: "14px", padding: "24px" }}>
                        <h2 style={{ fontSize: "14px", fontWeight: 700, margin: "0 0 16px" }}>Assignment Overview</h2>
                        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                            <Row label="Assigned tasks" value={tasks.length - unassignedTasks} />
                            <Row label="Unassigned tasks" value={unassignedTasks} warn={unassignedTasks > 0} />
                            <Row label="Active employees" value={employeeCount} />
                        </div>
                    </div>
                </div>

                <GithubActivitySection
                    report={githubReport}
                    repositories={githubRepositories}
                    type={ghType}
                    repositoryId={ghRepo}
                />
            </div>
        </div>
    );
}

function buildGithubFeedHref({ type, repositoryId, page }) {
    const query = new URLSearchParams();
    if (type && type !== "all") query.set("ghType", type);
    if (repositoryId) query.set("ghRepo", repositoryId);
    if (page && page > 1) query.set("ghPage", String(page));
    const qs = query.toString();
    return qs ? `/dashboard/reports?${qs}` : "/dashboard/reports";
}

function GithubActivitySection({ report, repositories, type, repositoryId }) {
    return (
        <div style={{ background: c.surface, border: `1px solid ${c.border}`, borderRadius: "14px", marginTop: "24px", overflow: "hidden" }}>
            <div style={{ padding: "24px 24px 0" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <GitBranch size={16} color="#c4b5fd" />
                    <h2 style={{ fontSize: "14px", fontWeight: 700, margin: 0 }}>GitHub Activity</h2>
                </div>
                <p style={{ fontSize: "13px", color: c.textSecondary, margin: "4px 0 16px" }}>
                    Commits and pull requests linked to tasks across all registered repositories
                </p>

                <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center", marginBottom: "16px" }}>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        {GITHUB_TYPE_TABS.map((tab) => {
                            const active = tab.value === type;
                            return (
                                <Link
                                    key={tab.value}
                                    href={buildGithubFeedHref({ type: tab.value, repositoryId, page: 1 })}
                                    style={{
                                        borderRadius: "999px",
                                        border: `1px solid ${active ? "#7c3aed" : c.border}`,
                                        padding: "6px 14px",
                                        fontSize: "12px",
                                        fontWeight: 600,
                                        textDecoration: "none",
                                        color: active ? "#fff" : c.textSecondary,
                                        background: active ? "linear-gradient(135deg, #7c3aed, #2563eb)" : "transparent",
                                    }}
                                >
                                    {tab.label}
                                </Link>
                            );
                        })}
                    </div>

                    <form method="GET" action="/dashboard/reports" style={{ display: "flex", gap: "8px", alignItems: "center", marginLeft: "auto" }}>
                        {type !== "all" ? <input type="hidden" name="ghType" value={type} /> : null}
                        <select
                            name="ghRepo"
                            defaultValue={repositoryId}
                            style={{
                                background: c.bg,
                                color: c.text,
                                border: `1px solid ${c.border}`,
                                borderRadius: "9px",
                                padding: "7px 10px",
                                fontSize: "12px",
                                maxWidth: "240px",
                            }}
                        >
                            <option value="">All repositories</option>
                            {(repositories || []).map((repository) => (
                                <option key={repository._id} value={repository._id}>
                                    {repository.fullName}
                                </option>
                            ))}
                        </select>
                        <button
                            type="submit"
                            style={{
                                borderRadius: "9px",
                                border: `1px solid ${c.border}`,
                                background: "transparent",
                                color: c.textSecondary,
                                padding: "7px 14px",
                                fontSize: "12px",
                                fontWeight: 600,
                                cursor: "pointer",
                            }}
                        >
                            Filter
                        </button>
                    </form>
                </div>
            </div>

            {!report ? (
                <p style={{ fontSize: "13px", color: c.textMuted, padding: "0 24px 24px" }}>
                    GitHub activity is unavailable right now. Check that the backend is running and GitHub integration is configured.
                </p>
            ) : report.items.length === 0 ? (
                <p style={{ fontSize: "13px", color: c.textMuted, padding: "0 24px 24px" }}>
                    No GitHub activity matches the current filters yet. Commits and pull requests referencing task keys (e.g. TMS-12) appear here.
                </p>
            ) : (
                <>
                    <div style={{ padding: "0 24px 8px" }}>
                        {report.items.map((item) => (
                            <GithubActivityRow key={item.id} item={item} />
                        ))}
                    </div>
                    <div style={{ padding: "0 4px" }}>
                        <Pagination
                            currentPage={report.page}
                            totalPages={report.totalPages}
                            buildHref={(page) => buildGithubFeedHref({ type, repositoryId, page })}
                        />
                    </div>
                </>
            )}
        </div>
    );
}

function GithubActivityRow({ item }) {
    const isCommit = item.type === "commit";
    const Icon = isCommit ? GitCommitHorizontal : GitPullRequest;
    const tone = isCommit ? "#93c5fd" : item.merged ? "#c4b5fd" : item.state === "closed" ? "#fca5a5" : "#6ee7b7";
    const detail = isCommit
        ? `${item.sha ? item.sha.slice(0, 7) : ""}${item.branch ? ` on ${item.branch}` : ""}`
        : `#${item.number} ${item.merged ? "merged" : item.reviewState ? `review: ${item.reviewState.replace("_", " ")}` : item.action || item.state}`;
    const occurred = item.occurredAt ? new Date(item.occurredAt).toLocaleString() : "";

    return (
        <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", padding: "12px 0", borderBottom: `1px solid ${c.border}` }}>
            <Icon size={16} color={tone} style={{ marginTop: "2px", flexShrink: 0 }} />
            <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: "13px", fontWeight: 600, color: c.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {item.url ? (
                        <a href={item.url} target="_blank" rel="noopener noreferrer" style={{ color: "inherit", textDecoration: "none" }}>
                            {item.title}
                        </a>
                    ) : (
                        item.title
                    )}
                </div>
                <div style={{ fontSize: "12px", color: c.textSecondary, marginTop: "2px", display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    {item.task?.taskKey ? (
                        <Link
                            href={`/dashboard/tasks/${item.task._id}`}
                            style={{ color: "#c4b5fd", fontWeight: 700, textDecoration: "none" }}
                        >
                            {item.task.taskKey}
                        </Link>
                    ) : null}
                    <span>{detail}</span>
                    {item.repository?.fullName ? <span>{item.repository.fullName}</span> : null}
                    {item.actor ? <span>by {item.actor}</span> : null}
                    {occurred ? <span>{occurred}</span> : null}
                </div>
            </div>
        </div>
    );
}

function ReportCard({ icon: Icon, label, value, tone }) {
    return (
        <div style={{ background: c.surface, border: `1px solid ${c.border}`, borderRadius: "14px", padding: "20px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
                <Icon size={16} color={tone} />
                <span style={{ fontSize: "11px", fontWeight: 700, color: c.textMuted, letterSpacing: "0.05em" }}>
                    {label.toUpperCase()}
                </span>
            </div>
            <div style={{ fontSize: "28px", fontWeight: 700, color: tone }}>{value}</div>
        </div>
    );
}

function Row({ label, value, warn }) {
    return (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "13px", color: c.textSecondary }}>{label}</span>
            <span style={{ fontSize: "14px", fontWeight: 700, color: warn ? "#fca5a5" : c.text }}>{value}</span>
        </div>
    );
}
