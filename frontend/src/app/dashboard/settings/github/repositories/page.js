import { redirect } from "next/navigation";
import { FolderGit2, GitBranch, Code2, BookMarked, Plus, RefreshCw, Trash2, Power, AlertTriangle, CheckCircle2, Building2 } from "lucide-react";
import { getCurrentUser } from "@/lib/getCurrentUser";
import { getAuthorizedInstallations, getAvailableRepositories, getRegisteredRepositories } from "@/services/githubService";
import { registerGithubRepository, removeGithubRepository, updateGithubRepository } from "@/actions/githubActions";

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
@keyframes ghRepoFadeUp {
    from { opacity: 0; transform: translateY(14px); }
    to { opacity: 1; transform: translateY(0); }
}
.gh-repo-animate {
    opacity: 0;
    animation: ghRepoFadeUp 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.gh-repo-card {
    background: linear-gradient(180deg, var(--app-surface-subtle) 0%, transparent 60%), var(--app-surface);
    border: 1px solid var(--app-border);
    border-radius: 16px;
    box-shadow: 0 10px 30px -18px var(--shadow-soft);
}
.gh-repo-row {
    transition: background 0.18s ease, border-color 0.18s ease, transform 0.18s ease;
}
.gh-repo-row:hover {
    background: var(--app-surface-subtle);
    border-color: rgba(124, 58, 237, 0.28);
    transform: translateY(-1px);
}
.gh-repo-btn {
    transition: transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease, background 0.15s ease, border-color 0.15s ease;
    cursor: pointer;
}
.gh-repo-btn:hover { transform: translateY(-1px); filter: brightness(1.1); }
.gh-repo-btn:active { transform: translateY(0) scale(0.97); }
.gh-repo-btn-primary {
    box-shadow: 0 8px 20px -8px rgba(124, 58, 237, 0.55);
}
.gh-repo-btn-primary:hover { box-shadow: 0 12px 26px -10px rgba(124, 58, 237, 0.65); }
.gh-repo-btn-ghost:hover { background: var(--app-surface-subtle-hover) !important; }
.gh-repo-btn-danger:hover { background: rgba(239, 68, 68, 0.18) !important; }
.gh-repo-select {
    appearance: none;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 12px center;
    transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.gh-repo-select:focus {
    outline: none;
    border-color: rgba(124, 58, 237, 0.55) !important;
    box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.18);
}
@media (max-width: 640px) {
    .gh-repo-form-row { flex-direction: column !important; align-items: stretch !important; }
    .gh-repo-form-row .gh-repo-btn { justify-content: center; }
    .gh-repo-item { flex-direction: column !important; align-items: flex-start !important; }
    .gh-repo-item-actions { width: 100%; justify-content: flex-end; }
}
`;

const selectStyle = {
    flex: 1,
    minWidth: 0,
    padding: "10px 36px 10px 13px",
    borderRadius: "10px",
    border: `1px solid ${c.border}`,
    background: "var(--app-surface-inset)",
    color: c.text,
    fontSize: "13px",
    fontWeight: 500,
};

function Badge({ tone, icon, children }) {
    const tones = {
        success: { color: "#6ee7b7", bg: "rgba(16,185,129,0.12)", border: "rgba(16,185,129,0.3)" },
        muted: { color: "var(--app-text-muted)", bg: "var(--app-surface-subtle)", border: "var(--app-border)" },
        warning: { color: "#fcd34d", bg: "rgba(245,158,11,0.12)", border: "rgba(245,158,11,0.3)" },
    };
    const t = tones[tone] || tones.muted;
    return (
        <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", padding: "3px 9px", borderRadius: "999px", fontSize: "11px", fontWeight: 600, letterSpacing: "0.02em", color: t.color, background: t.bg, border: `1px solid ${t.border}`, whiteSpace: "nowrap" }}>
            {icon}{children}
        </span>
    );
}

export default async function RepositorySettingsPage({ searchParams }) {
    const user = await getCurrentUser(); if (!user || user.role !== "admin") redirect("/dashboard");
    const params = await searchParams; const [installations, registered] = await Promise.all([getAuthorizedInstallations(), getRegisteredRepositories()]);
    const installationId = params?.installationId || installations[0]?.installationId; const available = installationId ? await getAvailableRepositories(installationId) : [];
    const activeInstallation = installations.find((i) => String(i.installationId) === String(installationId));

    return (
        <div style={{ background: c.bg, minHeight: "100vh", color: c.text }}>
            <style dangerouslySetInnerHTML={{ __html: styles }} />
            <div style={{ maxWidth: "900px", margin: "0 auto", padding: "28px 20px 64px" }}>

                {/* Header */}
                <div className="gh-repo-animate" style={{ animationDelay: "0ms" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, letterSpacing: "0.12em", color: c.textMuted, marginBottom: "12px" }}>
                        SETTINGS&nbsp;/&nbsp;GITHUB&nbsp;/&nbsp;<span style={{ color: "#c4b5fd" }}>REPOSITORIES</span>
                    </div>
                    <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", marginBottom: "26px" }}>
                        <div style={{ width: "44px", height: "44px", borderRadius: "12px", display: "grid", placeItems: "center", flexShrink: 0, background: `linear-gradient(135deg, ${c.accentFrom}, ${c.accentTo})`, color: "#fff", boxShadow: "0 8px 20px -8px rgba(124, 58, 237, 0.6)" }}>
                            <FolderGit2 size={21} />
                        </div>
                        <div>
                            <h1 style={{ fontSize: "24px", fontWeight: 700, margin: 0, letterSpacing: "-0.02em" }}>Repository Management</h1>
                            <p style={{ fontSize: "13px", color: c.textSecondary, margin: "5px 0 0", lineHeight: 1.5 }}>
                                Register and enable GitHub repositories for task workflows. Only admins can manage this list.
                            </p>
                        </div>
                    </div>
                </div>

                {/* GitHub account / installation card */}
                <section className="gh-repo-animate gh-repo-card" style={{ animationDelay: "80ms", padding: "20px 22px", marginBottom: "16px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px" }}>
                        <Code2 size={16} color="#c4b5fd" />
                        <h2 style={{ fontSize: "14px", fontWeight: 700, margin: 0 }}>GitHub App installation</h2>
                        {activeInstallation && (
                            <Badge tone="success" icon={<CheckCircle2 size={11} />}>Connected</Badge>
                        )}
                    </div>

                    {installations.length === 0 ? (
                        <p style={{ color: c.textMuted, fontSize: "13px", margin: 0 }}>
                            No authorized GitHub App installations were found. Connect GitHub from the GitHub settings page first.
                        </p>
                    ) : (
                        <>
                            {activeInstallation && (
                                <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px", padding: "12px 14px", borderRadius: "12px", background: "var(--app-surface-inset)", border: `1px solid ${c.border}` }}>
                                    <div aria-hidden="true" style={{ width: "38px", height: "38px", borderRadius: "10px", display: "grid", placeItems: "center", flexShrink: 0, background: "linear-gradient(135deg, #24292f, #57606a)", color: "#fff", fontWeight: 700, fontSize: "15px" }}>
                                        {(activeInstallation.accountLogin || "?").charAt(0).toUpperCase()}
                                    </div>
                                    <div style={{ minWidth: 0 }}>
                                        <strong style={{ display: "block", fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>@{activeInstallation.accountLogin}</strong>
                                        <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", color: c.textMuted, fontSize: "12px" }}>
                                            <Building2 size={11} /> {activeInstallation.accountType || "Account"} · Installation {activeInstallation.installationId}
                                        </span>
                                    </div>
                                </div>
                            )}

                            <form method="get" className="gh-repo-form-row" style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                                <select name="installationId" defaultValue={installationId} className="gh-repo-select" style={selectStyle}>
                                    <option value="">Select installation</option>
                                    {installations.map(i => <option key={i.installationId} value={i.installationId}>{i.accountLogin}</option>)}
                                </select>
                                <button type="submit" className="gh-repo-btn gh-repo-btn-ghost" style={{ display: "inline-flex", alignItems: "center", gap: "7px", padding: "10px 16px", borderRadius: "10px", border: `1px solid ${c.border}`, background: "var(--app-surface-subtle)", color: c.text, fontSize: "13px", fontWeight: 600, flexShrink: 0 }}>
                                    <RefreshCw size={14} /> Load
                                </button>
                            </form>
                        </>
                    )}
                </section>

                {/* Register repository card */}
                {installationId && (
                    <section className="gh-repo-animate gh-repo-card" style={{ animationDelay: "160ms", padding: "20px 22px", marginBottom: "16px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
                            <Plus size={16} color="#93c5fd" />
                            <h2 style={{ fontSize: "14px", fontWeight: 700, margin: 0 }}>Register a repository</h2>
                        </div>
                        <p style={{ color: c.textSecondary, fontSize: "12.5px", margin: "0 0 14px", lineHeight: 1.5 }}>
                            Pick an available repository from this installation to make it usable in Employee TMS.
                        </p>
                        <form action={registerGithubRepository} className="gh-repo-form-row" style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                            <input type="hidden" name="installationId" value={installationId} />
                            <select name="githubRepositoryId" required className="gh-repo-select" style={selectStyle}>
                                <option value="">Register repository…</option>
                                {available.map(r => <option key={r.githubRepositoryId} value={r.githubRepositoryId}>{r.fullName}</option>)}
                            </select>
                            <button type="submit" className="gh-repo-btn gh-repo-btn-primary" style={{ display: "inline-flex", alignItems: "center", gap: "7px", padding: "10px 16px", borderRadius: "10px", border: "none", background: `linear-gradient(135deg, ${c.accentFrom}, ${c.accentTo})`, color: "#fff", fontSize: "13px", fontWeight: 600, flexShrink: 0 }}>
                                <Plus size={14} /> Register
                            </button>
                        </form>
                    </section>
                )}

                {/* Registered repositories */}
                <section className="gh-repo-animate gh-repo-card" style={{ animationDelay: "240ms", overflow: "hidden" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", padding: "18px 22px", borderBottom: `1px solid ${c.border}` }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                            <BookMarked size={16} color="#c4b5fd" />
                            <h2 style={{ fontSize: "14px", fontWeight: 700, margin: 0 }}>Registered repositories</h2>
                        </div>
                        <Badge tone="muted">{registered.length} total</Badge>
                    </div>

                    {registered.length ? (
                        <div style={{ padding: "12px", display: "grid", gap: "8px" }}>
                            {registered.map((r, index) => (
                                <div key={r._id} className="gh-repo-row gh-repo-item gh-repo-animate" style={{ animationDelay: `${300 + index * 50}ms`, display: "flex", gap: "12px", alignItems: "center", justifyContent: "space-between", padding: "13px 14px", borderRadius: "12px", border: "1px solid transparent" }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
                                        <div style={{ width: "34px", height: "34px", borderRadius: "9px", display: "grid", placeItems: "center", flexShrink: 0, background: "var(--app-surface-subtle)", border: `1px solid ${c.border}`, color: c.textSecondary }}>
                                            <GitBranch size={15} />
                                        </div>
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ fontSize: "13.5px", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.fullName}</div>
                                            <div style={{ display: "flex", gap: "6px", marginTop: "5px", flexWrap: "wrap" }}>
                                                {r.isEnabled
                                                    ? <Badge tone="success" icon={<CheckCircle2 size={11} />}>Enabled</Badge>
                                                    : <Badge tone="muted">Disabled</Badge>}
                                                {!r.isAvailable && <Badge tone="warning" icon={<AlertTriangle size={11} />}>Access removed</Badge>}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="gh-repo-item-actions" style={{ display: "flex", gap: "8px", alignItems: "center", flexShrink: 0 }}>
                                        <form action={updateGithubRepository} style={{ display: "inline" }}>
                                            <input type="hidden" name="id" value={r._id} />
                                            <input type="hidden" name="isEnabled" value={String(!r.isEnabled)} />
                                            <button type="submit" className="gh-repo-btn gh-repo-btn-ghost" style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "7px 12px", borderRadius: "8px", border: `1px solid ${c.border}`, background: "var(--app-surface-subtle)", color: c.text, fontSize: "12px", fontWeight: 600 }}>
                                                <Power size={13} /> {r.isEnabled ? "Disable" : "Enable"}
                                            </button>
                                        </form>
                                        <form action={removeGithubRepository} style={{ display: "inline" }}>
                                            <input type="hidden" name="id" value={r._id} />
                                            <button type="submit" className="gh-repo-btn gh-repo-btn-danger" style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "7px 12px", borderRadius: "8px", border: "1px solid rgba(239,68,68,0.35)", background: "rgba(239,68,68,0.1)", color: "#fca5a5", fontSize: "12px", fontWeight: 600 }}>
                                                <Trash2 size={13} /> Remove
                                            </button>
                                        </form>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div style={{ padding: "48px 24px", textAlign: "center" }}>
                            <div style={{ width: "52px", height: "52px", borderRadius: "14px", display: "grid", placeItems: "center", margin: "0 auto 14px", background: "var(--app-surface-subtle)", border: `1px solid ${c.border}`, color: c.textMuted }}>
                                <FolderGit2 size={24} />
                            </div>
                            <h3 style={{ fontSize: "14px", fontWeight: 700, margin: "0 0 6px" }}>No repositories registered</h3>
                            <p style={{ color: c.textSecondary, fontSize: "12.5px", margin: 0, lineHeight: 1.55 }}>
                                {installationId
                                    ? "Use the form above to register your first repository from this installation."
                                    : "Select a GitHub App installation above to see the repositories you can register."}
                            </p>
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
