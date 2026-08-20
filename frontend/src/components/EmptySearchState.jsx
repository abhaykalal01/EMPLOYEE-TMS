"use client";

const c = {
    text: "var(--app-text)",
    textSecondary: "var(--app-text-secondary)",
};

/**
 * Empty State for Search Results
 *
 * Client Component because it accepts an `onClear` callback.
 */
export default function EmptySearchState({ searchTerm, onClear }) {
    return (
        <div style={{ textAlign: "center", padding: "64px 24px" }}>
            <div
                style={{
                    fontSize: "48px",
                    marginBottom: "16px",
                    opacity: 0.5,
                }}
            >
                🔍
            </div>

            <h3
                style={{
                    fontSize: "15px",
                    fontWeight: 600,
                    color: c.text,
                    margin: "0 0 6px",
                }}
            >
                No results for &ldquo;{searchTerm}&rdquo;
            </h3>

            <p
                style={{
                    fontSize: "13px",
                    color: c.textSecondary,
                    margin: "0 0 20px",
                }}
            >
                Try adjusting your search or filter to find what you&apos;re looking for.
            </p>

            {onClear && (
                <button
                    type="button"
                    onClick={onClear}
                    className="empty-state-clear"
                    style={{
                        fontSize: "13px",
                        fontWeight: 600,
                        color: c.text,
                        border: "1px solid var(--app-border)",
                        borderRadius: "8px",
                        padding: "8px 16px",
                        cursor: "pointer",
                    }}
                >
                    Clear search
                </button>
            )}
        </div>
    );
}
