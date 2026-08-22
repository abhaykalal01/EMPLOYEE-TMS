export default function Loading() {
    const card = {
        background: "var(--app-surface)",
        border: "1px solid var(--app-border)",
        borderRadius: "16px",
    };
    return (
        <div style={{ background: "var(--app-bg)", minHeight: "100vh" }}>
            <div style={{ maxWidth: "900px", margin: "0 auto", padding: "28px 20px 64px" }}>
                <div className="skeleton" style={{ width: "180px", height: "12px", borderRadius: "6px", marginBottom: "16px" }} />
                <div style={{ display: "flex", gap: "14px", alignItems: "center", marginBottom: "26px" }}>
                    <div className="skeleton" style={{ width: "44px", height: "44px", borderRadius: "12px", flexShrink: 0 }} />
                    <div style={{ flex: 1 }}>
                        <div className="skeleton" style={{ width: "240px", height: "20px", borderRadius: "6px", marginBottom: "8px" }} />
                        <div className="skeleton" style={{ width: "320px", maxWidth: "100%", height: "12px", borderRadius: "6px" }} />
                    </div>
                </div>
                <div style={{ ...card, padding: "20px 22px", marginBottom: "16px" }}>
                    <div className="skeleton" style={{ width: "200px", height: "14px", borderRadius: "6px", marginBottom: "16px" }} />
                    <div className="skeleton" style={{ width: "100%", height: "40px", borderRadius: "10px" }} />
                </div>
                <div style={{ ...card, padding: "12px" }}>
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="skeleton" style={{ width: "100%", height: "58px", borderRadius: "12px", marginBottom: i < 2 ? "8px" : 0 }} />
                    ))}
                </div>
            </div>
        </div>
    );
}
