import Link from "next/link";
import { getCurrentUser } from "@/lib/getCurrentUser";
import { redirect } from "next/navigation";
import { getTasks, getTaskStatsForUser, getTasksForUser } from "@/services/taskService";
import { getEmployeeCount } from "@/services/userService";
import {
    Users,
    ListChecks,
    Clock,
    CheckCircle2,
    CircleDot,
    Circle,
    Plus,
    ArrowUpRight,
    Activity,
    PieChart,
    Inbox,
    Pencil,
} from "lucide-react";
import { CountUp, StatusDonut, ProgressBar } from "./ClientVisuals";

const c = {
    bg: "var(--app-bg)",
    surface: "var(--app-surface)",
    border: "var(--app-border)",
    text: "var(--app-text)",
    textSecondary: "var(--app-text-secondary)",
    textMuted: "var(--app-text-muted)",
    accentFrom: "var(--accent-from)",
    accentTo: "var(--accent-to)",
};

const styles = `
@keyframes dashFadeUp {
    from { opacity: 0; transform: translateY(14px); }
    to { opacity: 1; transform: translateY(0); }
}
.dash-animate {
    opacity: 0;
    animation: dashFadeUp 0.5s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.dash-card {
    background: linear-gradient(180deg, var(--app-surface-subtle) 0%, transparent 55%), var(--app-surface);
    border: 1px solid var(--app-border);
    border-radius: 16px;
    box-shadow: 0 10px 30px -18px var(--shadow-soft);
    transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}
.dash-kpi:hover {
    transform: translateY(-3px);
    border-color: rgba(124, 58, 237, 0.35);
    box-shadow: 0 16px 34px -16px rgba(124, 58, 237, 0.35);
}
.dash-kpi:hover .dash-kpi-icon { transform: scale(1.08); }
.dash-kpi-icon { transition: transform 0.2s ease; }
.dash-btn {
    transition: transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease, background 0.15s ease, border-color 0.15s ease;
}
.dash-btn:hover { transform: translateY(-1px); filter: brightness(1.1); }
.dash-btn:active { transform: translateY(0) scale(0.97); }
.dash-btn-primary { box-shadow: 0 8px 20px -8px rgba(124, 58, 237, 0.55); }
.dash-btn-primary:hover { box-shadow: 0 12px 26px -10px rgba(124, 58, 237, 0.65); }
.dash-btn-ghost:hover { background: var(--app-surface-subtle); border-color: rgba(124, 58, 237, 0.35) !important; }
.dash-row {
    transition: background 0.18s ease, border-color 0.18s ease, transform 0.18s ease;
    border: 1px solid transparent;
}
.dash-row:hover {
    background: var(--app-surface-subtle);
    border-color: rgba(124, 58, 237, 0.25);
    transform: translateY(-1px);
}
.dash-link {
    transition: gap 0.15s ease, color 0.15s ease;
}
.dash-link:hover { color: #c4b5fd !important; }
.dash-kpi-grid { display: grid; grid-template-columns: 1fr; gap: 14px; margin-bottom: 18px; }
@media (min-width: 560px) { .dash-kpi-grid { grid-template-columns: repeat(2, 1fr); } }
@media (min-width: 1020px) { .dash-kpi-grid { grid-template-columns: repeat(4, 1fr); } }
.dash-main-grid { display: grid; grid-template-columns: 1fr; gap: 16px; align-items: start; }
@media (min-width: 1020px) { .dash-main-grid { grid-template-columns: minmax(0, 1fr) 330px; } }
`;

export default async function DashboardPage() {
    const user = await getCurrentUser();

    if (!user) {
        redirect("/login");
    }

    if (user.role === "admin") {
        return <AdminDashboard />;
    }

    return <EmployeeDashboard user={user} />;
}

async function AdminDashboard() {
    const [tasks, employeeCount] = await Promise.all([
        getTasks(),
        getEmployeeCount(),
    ]);

    const totalTasks = tasks.length;
    const pendingTasks = tasks.filter((t) => t.status === "Pending").length;
    const inProgressTasks = tasks.filter((t) => t.status === "In Progress").length;
    const completedTasks = tasks.filter((t) => t.status === "Completed").length;
    const recentTasks = tasks.slice(0, 5);
    const completionRate = totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0;

    return (
        <Shell>
            <Header
                title="Admin Dashboard"
                subtitle="Company-wide HR and task operations overview"
                actions={
                    <>
                        <HeaderLink href="/dashboard/employees" label="Employees" />
                        <HeaderLink href="/dashboard/reports" label="Reports" />
                        <PrimaryLink href="/dashboard/tasks/create" label="Create Task" icon={Plus} />
                    </>
                }
            />

            <div className="dash-kpi-grid">
                <Kpi icon={Users} label="Total Employees" value={employeeCount} tone="#c4b5fd" delay={80} />
                <Kpi icon={ListChecks} label="Total Tasks" value={totalTasks} tone="#e2e8f0" delay={140} />
                <Kpi icon={Clock} label="Pending Tasks" value={pendingTasks} tone="#fcd34d" delay={200} />
                <Kpi icon={CheckCircle2} label="Completed Tasks" value={completedTasks} tone="#6ee7b7" delay={260} />
            </div>

            <div className="dash-main-grid">
                <Panel
                    title="Recent Tasks"
                    icon={Activity}
                    delay={340}
                    action={<PanelLink href="/dashboard/tasks" label="View all" />}
                >
                    {recentTasks.length === 0 ? (
                        <EmptyState
                            title="No tasks created yet"
                            message="Create your first task to see activity here."
                        />
                    ) : (
                        <TaskList tasks={recentTasks} showAssignee showActions baseDelay={420} />
                    )}
                </Panel>

                <Panel title="Task Overview" icon={PieChart} delay={400}>
                    <div style={{ padding: "22px 20px", display: "grid", gap: "22px" }}>
                        <StatusDonut
                            segments={[
                                { label: "Pending", value: pendingTasks, color: "#fcd34d" },
                                { label: "In Progress", value: inProgressTasks, color: "#93c5fd" },
                                { label: "Completed", value: completedTasks, color: "#6ee7b7" },
                            ]}
                        />
                        <ProgressBar
                            label="Completion rate"
                            value={completionRate}
                            gradient="linear-gradient(90deg, #34d399, #6ee7b7)"
                        />
                    </div>
                </Panel>
            </div>
        </Shell>
    );
}

async function EmployeeDashboard({ user }) {
    const [stats, myTasks] = await Promise.all([
        getTaskStatsForUser(user),
        getTasksForUser(user),
    ]);
    const recentTasks = myTasks.slice(0, 5);
    const completionRate = stats.total ? Math.round((stats.completed / stats.total) * 100) : 0;

    return (
        <Shell>
            <Header
                title="My Dashboard"
                subtitle={`Welcome back, ${user.name}`}
                actions={<HeaderLink href="/dashboard/my-tasks" label="My Tasks" />}
            />

            <div className="dash-kpi-grid">
                <Kpi icon={ListChecks} label="My Total Tasks" value={stats.total} tone="#e2e8f0" delay={80} />
                <Kpi icon={Circle} label="Pending Tasks" value={stats.pending} tone="#fcd34d" delay={140} />
                <Kpi icon={CircleDot} label="In Progress Tasks" value={stats.inProgress} tone="#93c5fd" delay={200} />
                <Kpi icon={CheckCircle2} label="Completed Tasks" value={stats.completed} tone="#6ee7b7" delay={260} />
            </div>

            <div className="dash-main-grid">
                <Panel
                    title="My Recent Tasks"
                    icon={Activity}
                    delay={340}
                    action={<PanelLink href="/dashboard/my-tasks" label="View all" />}
                >
                    {recentTasks.length === 0 ? (
                        <EmptyState
                            title="No tasks assigned yet"
                            message="Tasks assigned to you will appear here."
                        />
                    ) : (
                        <TaskList tasks={recentTasks} showAssignee={false} showActions={false} baseDelay={420} />
                    )}
                </Panel>

                <Panel title="My Progress" icon={PieChart} delay={400}>
                    <div style={{ padding: "22px 20px", display: "grid", gap: "22px" }}>
                        <StatusDonut
                            segments={[
                                { label: "Pending", value: stats.pending, color: "#fcd34d" },
                                { label: "In Progress", value: stats.inProgress, color: "#93c5fd" },
                                { label: "Completed", value: stats.completed, color: "#6ee7b7" },
                            ]}
                        />
                        <ProgressBar
                            label="Completion rate"
                            value={completionRate}
                            gradient="linear-gradient(90deg, #34d399, #6ee7b7)"
                        />
                    </div>
                </Panel>
            </div>
        </Shell>
    );
}

function Shell({ children }) {
    return (
        <div style={{ background: c.bg, minHeight: "100vh", color: c.text }}>
            <style dangerouslySetInnerHTML={{ __html: styles }} />
            <div style={{ maxWidth: "1120px", margin: "0 auto", padding: "28px 20px 64px" }}>
                {children}
            </div>
        </div>
    );
}

function Header({ title, subtitle, actions }) {
    return (
        <div
            className="dash-animate"
            style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "flex-end",
                justifyContent: "space-between",
                gap: "16px",
                marginBottom: "26px",
            }}
        >
            <div>
                <div style={{ fontSize: "11px", fontWeight: 700, letterSpacing: "0.12em", color: "#c4b5fd" }}>
                    OVERVIEW
                </div>
                <h1 style={{ fontSize: "26px", fontWeight: 700, letterSpacing: "-0.02em", margin: "5px 0 0" }}>
                    {title}
                </h1>
                <p style={{ fontSize: "13px", color: c.textSecondary, marginTop: "5px" }}>{subtitle}</p>
            </div>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>{actions}</div>
        </div>
    );
}

function Kpi({ icon: Icon, label, value, tone, delay = 0 }) {
    return (
        <div
            className="dash-card dash-kpi dash-animate"
            style={{ animationDelay: `${delay}ms`, padding: "18px 20px", display: "flex", alignItems: "center", gap: "14px" }}
        >
            <div
                className="dash-kpi-icon"
                style={{
                    width: "42px",
                    height: "42px",
                    borderRadius: "11px",
                    background: "var(--app-surface-subtle)",
                    border: `1px solid ${c.border}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                }}
            >
                <Icon size={18} color={tone} />
            </div>
            <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: "24px", fontWeight: 700, color: tone, lineHeight: 1.15 }}>
                    <CountUp value={value} />
                </div>
                <div style={{ fontSize: "11px", fontWeight: 600, letterSpacing: "0.05em", color: c.textMuted, marginTop: "3px", textTransform: "uppercase" }}>
                    {label}
                </div>
            </div>
        </div>
    );
}

function Panel({ title, icon: Icon, action, delay = 0, children }) {
    return (
        <div className="dash-card dash-animate" style={{ animationDelay: `${delay}ms`, overflow: "hidden" }}>
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    padding: "15px 20px",
                    borderBottom: `1px solid ${c.border}`,
                }}
            >
                <h2 style={{ display: "flex", alignItems: "center", gap: "9px", fontSize: "14px", fontWeight: 700, color: c.text, margin: 0 }}>
                    {Icon && <Icon size={15} color="#c4b5fd" />} {title}
                </h2>
                {action}
            </div>
            {children}
        </div>
    );
}

function PanelLink({ href, label }) {
    return (
        <Link
            href={href}
            className="dash-link"
            style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#a78bfa",
                textDecoration: "none",
            }}
        >
            {label} <ArrowUpRight size={12} />
        </Link>
    );
}

function HeaderLink({ href, label }) {
    return (
        <Link
            href={href}
            className="dash-btn dash-btn-ghost"
            style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "7px",
                fontSize: "13px",
                fontWeight: 600,
                color: c.text,
                border: `1px solid ${c.border}`,
                borderRadius: "10px",
                padding: "9px 15px",
                textDecoration: "none",
                background: "var(--app-surface-inset)",
            }}
        >
            {label}
        </Link>
    );
}

function PrimaryLink({ href, label, icon: Icon }) {
    return (
        <Link
            href={href}
            className="dash-btn dash-btn-primary"
            style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "7px",
                background: `linear-gradient(135deg, ${c.accentFrom}, ${c.accentTo})`,
                color: "#fff",
                fontSize: "13px",
                fontWeight: 600,
                borderRadius: "10px",
                padding: "9px 16px",
                textDecoration: "none",
            }}
        >
            <Icon size={15} /> {label}
        </Link>
    );
}

function EmptyState({ title, message }) {
    return (
        <div style={{ padding: "44px 24px", textAlign: "center" }}>
            <div
                style={{
                    width: "50px",
                    height: "50px",
                    borderRadius: "14px",
                    display: "grid",
                    placeItems: "center",
                    margin: "0 auto 13px",
                    background: "var(--app-surface-subtle)",
                    border: `1px solid ${c.border}`,
                    color: c.textMuted,
                }}
            >
                <Inbox size={22} />
            </div>
            <h3 style={{ fontSize: "14px", fontWeight: 700, margin: "0 0 5px", color: c.text }}>{title}</h3>
            <p style={{ fontSize: "12.5px", color: c.textSecondary, margin: 0, lineHeight: 1.55 }}>{message}</p>
        </div>
    );
}

function TaskList({ tasks, showAssignee, showActions, baseDelay = 0 }) {
    const status = {
        Completed: { color: "#6ee7b7", bg: "rgba(16,185,129,0.12)", border: "rgba(16,185,129,0.3)" },
        Pending: { color: "#fcd34d", bg: "rgba(245,158,11,0.12)", border: "rgba(245,158,11,0.3)" },
        "In Progress": { color: "#93c5fd", bg: "rgba(59,130,246,0.12)", border: "rgba(59,130,246,0.3)" },
    };

    return (
        <div style={{ padding: "10px", display: "grid", gap: "6px" }}>
            {tasks.map((task, index) => {
                const s = status[task.status] || { color: c.textSecondary, bg: "var(--app-surface-subtle)", border: c.border };
                return (
                    <div
                        key={task._id}
                        className="dash-row dash-animate"
                        style={{
                            animationDelay: `${baseDelay + index * 60}ms`,
                            display: "flex",
                            alignItems: "center",
                            gap: "12px",
                            padding: "12px 12px",
                            borderRadius: "11px",
                        }}
                    >
                        <span
                            aria-hidden="true"
                            style={{ width: "8px", height: "8px", borderRadius: "50%", background: s.color, flexShrink: 0, boxShadow: `0 0 8px ${s.color}55` }}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: "13px", fontWeight: 600, color: c.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {task.title}
                            </div>
                            {showAssignee && (
                                <div style={{ fontSize: "12px", color: c.textMuted, marginTop: "3px" }}>
                                    {task.assignedTo?.name || "Unassigned"}
                                </div>
                            )}
                        </div>
                        <span
                            style={{
                                fontSize: "11px",
                                fontWeight: 600,
                                padding: "3px 9px",
                                borderRadius: "999px",
                                whiteSpace: "nowrap",
                                color: s.color,
                                background: s.bg,
                                border: `1px solid ${s.border}`,
                                flexShrink: 0,
                            }}
                        >
                            {task.status}
                        </span>
                        {showActions && (
                            <Link
                                href={`/dashboard/tasks/${task._id}/edit`}
                                className="dash-link"
                                style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "5px",
                                    fontSize: "12px",
                                    fontWeight: 600,
                                    color: "#a78bfa",
                                    textDecoration: "none",
                                    flexShrink: 0,
                                }}
                            >
                                <Pencil size={12} /> Edit
                            </Link>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
