import Link from "next/link";

const c = {
    surface: "var(--app-surface)",
    text: "var(--app-text)",
    textSecondary: "var(--app-text-secondary)",
    textMuted: "var(--app-text-muted)",
    accentFrom: "var(--accent-from)",
    accentTo: "var(--accent-to)",
};

/**
 * Reusable Empty State Component
 *
 * Server Component — hover states are handled with CSS (see globals.css) so no
 * event handlers are passed across the server/client boundary. This also lets
 * callers keep passing icon components (e.g. `icon={Inbox}`) from the server.
 *
 * @param {Object} props
 * @param {React.ComponentType} props.icon - Lucide icon component
 * @param {string} props.title - Main heading
 * @param {string} props.description - Description text
 * @param {Object} [props.action] - Optional action button
 * @param {string} props.action.label - Button label
 * @param {string} props.action.href - Button link
 * @param {React.ComponentType} [props.action.icon] - Button icon
 * @returns {JSX.Element}
 */
export default function EmptyState({ icon: Icon, title, description, action }) {
    return (
        <div style={{ textAlign: "center", padding: "64px 24px" }}>
            {Icon && (
                <div
                    className="empty-state-icon"
                    style={{
                        width: "52px",
                        height: "52px",
                        borderRadius: "14px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        margin: "0 auto 16px",
                    }}
                >
                    <Icon size={22} color={c.textMuted} />
                </div>
            )}

            <h3
                style={{
                    fontSize: "15px",
                    fontWeight: 600,
                    color: c.text,
                    margin: "0 0 6px",
                }}
            >
                {title}
            </h3>

            <p
                style={{
                    fontSize: "13px",
                    color: c.textSecondary,
                    margin: 0,
                    maxWidth: "400px",
                    marginLeft: "auto",
                    marginRight: "auto",
                }}
            >
                {description}
            </p>

            {action && (
                <Link
                    href={action.href}
                    className="empty-state-action"
                    style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        marginTop: "20px",
                        fontSize: "13px",
                        fontWeight: 600,
                        color: "#fff",
                        background: `linear-gradient(135deg, ${c.accentFrom}, ${c.accentTo})`,
                        borderRadius: "9px",
                        padding: "10px 18px",
                        textDecoration: "none",
                    }}
                >
                    {action.icon && <action.icon size={14} />}
                    {action.label}
                </Link>
            )}
        </div>
    );
}

/**
 * Empty State for Search Results
 *
 * Takes an `onClear` callback, so it lives in its own client module and is
 * re-exported here to keep the existing import path working.
 */
export { default as EmptySearchState } from "./EmptySearchState";
