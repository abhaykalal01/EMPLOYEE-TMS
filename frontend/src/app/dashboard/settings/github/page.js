import Link from "next/link";
import { redirect } from "next/navigation";
import { Code2, Link2, ShieldCheck, Unlink, CheckCircle2, AlertCircle } from "lucide-react";
import { getCurrentUser } from "@/lib/getCurrentUser";
import { getGithubConnectionStatus } from "@/services/githubService";
import { disconnectGithub } from "@/actions/githubActions";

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

export default async function GitHubSettingsPage({ searchParams }) {
    const user = await getCurrentUser();
    if (!user) {
        redirect("/login");
    }

    const params = await searchParams;
    let status;
    try {
        status = await getGithubConnectionStatus();
    } catch {
        status = { configured: false, connection: null, installations: [] };
    }

    const message = params?.github === "connected"
        ? { text: "GitHub account connected successfully.", success: true }
        : params?.github === "error"
            ? { text: "GitHub authorization did not complete. Please try again.", success: false }
            : null;

    return (
        <div style={{ background: c.bg, minHeight: "100vh", color: c.text }}>
            <div style={{ maxWidth: "760px", margin: "0 auto", padding: "28px 20px 64px" }}>
                <div style={{ fontSize: "11px", fontWeight: 700, letterSpacing: "0.12em", color: c.textMuted, marginBottom: "12px" }}>
                    SETTINGS&nbsp;/&nbsp;<span style={{ color: "#c4b5fd" }}>GITHUB</span>
                </div>
                <div style={{ display: "flex", gap: "14px", alignItems: "flex-start", marginBottom: "24px" }}>
                    <div style={{ width: "44px", height: "44px", borderRadius: "12px", display: "grid", placeItems: "center", background: "linear-gradient(135deg, #24292f, #57606a)", color: "#fff" }}>
                        <Code2 size={21} />
                    </div>
                    <div>
                        <h1 style={{ fontSize: "24px", fontWeight: 700, margin: 0 }}>GitHub Connection</h1>
                        <p style={{ fontSize: "13px", color: c.textSecondary, margin: "5px 0 0" }}>
                            Authorize your GitHub identity for future task development workflows.
                        </p>
                    </div>
                </div>

                {message && (
                    <div style={{ display: "flex", gap: "8px", alignItems: "center", padding: "12px 14px", marginBottom: "18px", borderRadius: "10px", color: message.success ? "#6ee7b7" : "#fca5a5", background: message.success ? "rgba(16,185,129,0.1)" : "rgba(239,68,68,0.1)", border: `1px solid ${message.success ? "rgba(16,185,129,0.3)" : "rgba(239,68,68,0.3)"}` }}>
                        {message.success ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />} {message.text}
                    </div>
                )}

                <section style={{ background: c.surface, border: `1px solid ${c.border}`, borderRadius: "16px", overflow: "hidden" }}>
                    <div style={{ padding: "22px 24px", borderBottom: `1px solid ${c.border}` }}>
                        <h2 style={{ fontSize: "15px", fontWeight: 700, margin: 0 }}>Your GitHub account</h2>
                        <p style={{ color: c.textSecondary, fontSize: "13px", margin: "5px 0 0" }}>
                            Tokens are encrypted before storage and never displayed in Employee TMS.
                        </p>
                    </div>

                    {!status.configured ? (
                        <div style={{ padding: "24px" }}>
                            <p style={{ color: "#fcd34d", fontSize: "13px", margin: 0 }}>
                                GitHub integration is not configured yet. An administrator must set the GitHub App environment variables on the backend.
                            </p>
                        </div>
                    ) : status.connection ? (
                        <div style={{ padding: "24px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "20px" }}>
                                <div aria-hidden="true" style={{ width: "42px", height: "42px", borderRadius: "50%", display: "grid", placeItems: "center", background: "var(--app-surface-subtle)", fontWeight: 700 }}>
                                    {status.connection.login.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                    <strong style={{ display: "block", fontSize: "15px" }}>@{status.connection.login}</strong>
                                    {status.connection.tokenExpired ? (
                                        <span style={{ color: "#fcd34d", fontSize: "12px" }}>Authorization expired — reconnect below</span>
                                    ) : (
                                        <span style={{ color: "#6ee7b7", fontSize: "12px" }}>Connected</span>
                                    )}
                                </div>
                            </div>
                            {status.connection.tokenExpired && (
                                <Link href="/api/github/oauth/start" style={{ display: "inline-flex", alignItems: "center", gap: "8px", borderRadius: "9px", padding: "10px 15px", marginBottom: "14px", color: "#fff", fontSize: "13px", fontWeight: 600, textDecoration: "none", background: `linear-gradient(135deg, ${c.accentFrom}, ${c.accentTo})` }}>
                                    <Link2 size={15} /> Reconnect GitHub
                                </Link>
                            )}
                            <form action={disconnectGithub}>
                                <button type="submit" style={{ display: "inline-flex", gap: "7px", alignItems: "center", border: "1px solid rgba(239,68,68,0.35)", borderRadius: "9px", background: "rgba(239,68,68,0.1)", color: "#fca5a5", padding: "9px 13px", fontSize: "13px", fontWeight: 600, cursor: "pointer" }}>
                                    <Unlink size={15} /> Disconnect GitHub
                                </button>
                            </form>
                        </div>
                    ) : (
                        <div style={{ padding: "24px" }}>
                            <p style={{ color: c.textSecondary, fontSize: "13px", margin: "0 0 18px" }}>No GitHub account is connected to your Employee TMS profile.</p>
                            <Link href="/api/github/oauth/start" style={{ display: "inline-flex", alignItems: "center", gap: "8px", borderRadius: "9px", padding: "10px 15px", color: "#fff", fontSize: "13px", fontWeight: 600, textDecoration: "none", background: `linear-gradient(135deg, ${c.accentFrom}, ${c.accentTo})` }}>
                                <Link2 size={15} /> Connect GitHub
                            </Link>
                        </div>
                    )}
                </section>

                {status.connection && (
                    <section style={{ marginTop: "18px", background: c.surface, border: `1px solid ${c.border}`, borderRadius: "16px", padding: "22px 24px" }}>
                        <h2 style={{ fontSize: "15px", fontWeight: 700, margin: 0 }}>Accessible GitHub App installations</h2>
                        <p style={{ color: c.textSecondary, fontSize: "13px", margin: "5px 0 16px" }}>This is connection metadata only; repository selection starts in a later phase.</p>
                        {status.installations.length === 0 ? <p style={{ color: c.textMuted, fontSize: "13px", margin: 0 }}>No accessible installations were returned by GitHub.</p> : (
                            <div style={{ display: "grid", gap: "9px" }}>
                                {status.installations.map((installation) => <div key={installation.installationId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "11px 12px", borderRadius: "9px", background: "var(--app-surface-subtle)", fontSize: "13px" }}>
                                    <span>{installation.accountLogin}</span><span style={{ color: c.textMuted }}>{installation.accountType || "Account"}</span>
                                </div>)}
                            </div>
                        )}
                    </section>
                )}

                <div style={{ display: "flex", gap: "9px", alignItems: "flex-start", marginTop: "18px", padding: "15px", borderRadius: "12px", border: `1px solid ${c.border}`, color: c.textSecondary }}>
                    <ShieldCheck size={17} color="#93c5fd" style={{ flexShrink: 0 }} />
                    <p style={{ fontSize: "12px", lineHeight: 1.55, margin: 0 }}>Admins and employees can connect only their own GitHub account. Employee TMS does not yet access repositories, create issues, or publish commits or pull requests.</p>
                </div>
            </div>
        </div>
    );
}
