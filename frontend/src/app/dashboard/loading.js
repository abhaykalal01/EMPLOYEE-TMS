export default function Loading() {
    const card = {
        background: "var(--app-surface)",
        border: "1px solid var(--app-border)",
        borderRadius: "16px",
    };
    return (
        <div style={{ background: "var(--app-bg)", minHeight: "100vh" }}>
            <style
                dangerouslySetInnerHTML={{
                    __html: `
                        .dash-skel-kpis { display: grid; grid-template-columns: 1fr; gap: 14px; margin-bottom: 18px; }
                        @media (min-width: 560px) { .dash-skel-kpis { grid-template-columns: repeat(2, 1fr); } }
                        @media (min-width: 1020px) { .dash-skel-kpis { grid-template-columns: repeat(4, 1fr); } }
                        .dash-skel-main { display: grid; grid-template-columns: 1fr; gap: 16px; align-items: start; }
                        @media (min-width: 1020px) { .dash-skel-main { grid-template-columns: minmax(0, 1fr) 330px; } }
                    `,
                }}
            />
            <div style={{ maxWidth: "1120px", margin: "0 auto", padding: "28px 20px 64px" }}>
                <div style={{ marginBottom: "26px" }}>
                    <div className="skeleton" style={{ width: "90px", height: "11px", borderRadius: "6px", marginBottom: "10px" }} />
                    <div className="skeleton" style={{ width: "260px", maxWidth: "100%", height: "24px", borderRadius: "7px", marginBottom: "9px" }} />
                    <div className="skeleton" style={{ width: "340px", maxWidth: "100%", height: "12px", borderRadius: "6px" }} />
                </div>
                <div className="dash-skel-kpis">
                    {[0, 1, 2, 3].map((i) => (
                        <div key={i} style={{ ...card, padding: "18px 20px", display: "flex", alignItems: "center", gap: "14px" }}>
                            <div className="skeleton" style={{ width: "42px", height: "42px", borderRadius: "11px", flexShrink: 0 }} />
                            <div style={{ flex: 1 }}>
                                <div className="skeleton" style={{ width: "52px", height: "20px", borderRadius: "6px", marginBottom: "8px" }} />
                                <div className="skeleton" style={{ width: "90px", height: "10px", borderRadius: "5px" }} />
                            </div>
                        </div>
                    ))}
                </div>
                <div className="dash-skel-main">
                    <div style={{ ...card, padding: "12px" }}>
                        <div className="skeleton" style={{ width: "150px", height: "14px", borderRadius: "6px", margin: "8px 8px 16px" }} />
                        {[0, 1, 2, 3, 4].map((i) => (
                            <div key={i} className="skeleton" style={{ width: "100%", height: "48px", borderRadius: "11px", marginBottom: i < 4 ? "8px" : 0 }} />
                        ))}
                    </div>
                    <div style={{ ...card, padding: "20px", display: "grid", gap: "18px", justifyItems: "center" }}>
                        <div className="skeleton" style={{ width: "150px", height: "14px", borderRadius: "6px", justifySelf: "start" }} />
                        <div className="skeleton" style={{ width: "176px", height: "176px", borderRadius: "50%" }} />
                        <div style={{ width: "100%", display: "grid", gap: "10px" }}>
                            {[0, 1, 2].map((i) => (
                                <div key={i} className="skeleton" style={{ width: "100%", height: "12px", borderRadius: "6px" }} />
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
