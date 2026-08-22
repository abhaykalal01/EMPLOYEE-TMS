"use client";

import { useEffect, useState } from "react";

export function CountUp({ value, duration = 900 }) {
    const target = Number(value) || 0;
    const [display, setDisplay] = useState(0);

    useEffect(() => {
        let raf;
        const start = performance.now();
        const tick = (now) => {
            const progress = Math.min((now - start) / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            setDisplay(Math.round(eased * target));
            if (progress < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [target, duration]);

    return <>{display}</>;
}

export function StatusDonut({ segments, size = 176, strokeWidth = 18 }) {
    const [mounted, setMounted] = useState(false);
    useEffect(() => {
        const raf = requestAnimationFrame(() => setMounted(true));
        return () => cancelAnimationFrame(raf);
    }, []);

    const total = segments.reduce((sum, s) => sum + s.value, 0);
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;

    const fractions = segments.map((segment) => (total ? segment.value / total : 0));
    const arcs = segments.map((segment, index) => {
        const before = fractions.slice(0, index).reduce((sum, f) => sum + f, 0);
        return {
            ...segment,
            length: mounted ? fractions[index] * circumference : 0,
            offset: mounted ? -(before * circumference) : 0,
        };
    });

    return (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "18px" }}>
            <div style={{ position: "relative", width: size, height: size }}>
                <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }} aria-hidden="true">
                    <circle
                        cx={size / 2}
                        cy={size / 2}
                        r={radius}
                        fill="none"
                        stroke="var(--app-surface-subtle)"
                        strokeWidth={strokeWidth}
                    />
                    {arcs.map((arc) => (
                        <circle
                            key={arc.label}
                            cx={size / 2}
                            cy={size / 2}
                            r={radius}
                            fill="none"
                            stroke={arc.color}
                            strokeWidth={strokeWidth}
                            strokeLinecap={arc.length > 0 && arc.length < circumference ? "butt" : "round"}
                            strokeDasharray={`${arc.length} ${circumference - arc.length}`}
                            strokeDashoffset={arc.offset}
                            style={{ transition: "stroke-dasharray 1s cubic-bezier(0.22, 1, 0.36, 1), stroke-dashoffset 1s cubic-bezier(0.22, 1, 0.36, 1)" }}
                        />
                    ))}
                </svg>
                <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center" }}>
                    <div>
                        <div style={{ fontSize: "26px", fontWeight: 700, color: "var(--app-text)", lineHeight: 1 }}>
                            <CountUp value={total} />
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--app-text-muted)", marginTop: "5px", letterSpacing: "0.04em" }}>
                            {total === 0 ? "NO TASKS" : "TOTAL TASKS"}
                        </div>
                    </div>
                </div>
            </div>
            <div style={{ display: "grid", gap: "8px", width: "100%" }}>
                {segments.map((segment) => (
                    <div key={segment.label} style={{ display: "flex", alignItems: "center", gap: "9px", fontSize: "12.5px" }}>
                        <span style={{ width: "9px", height: "9px", borderRadius: "3px", background: segment.color, flexShrink: 0 }} />
                        <span style={{ color: "var(--app-text-secondary)", flex: 1 }}>{segment.label}</span>
                        <span style={{ fontWeight: 700, color: "var(--app-text)" }}>{segment.value}</span>
                        <span style={{ color: "var(--app-text-muted)", fontSize: "11.5px", width: "38px", textAlign: "right" }}>
                            {total ? Math.round((segment.value / total) * 100) : 0}%
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}

export function ProgressBar({ label, value, gradient }) {
    const [mounted, setMounted] = useState(false);
    useEffect(() => {
        const raf = requestAnimationFrame(() => setMounted(true));
        return () => cancelAnimationFrame(raf);
    }, []);
    const clamped = Math.max(0, Math.min(100, value || 0));

    return (
        <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "7px" }}>
                <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--app-text-secondary)" }}>{label}</span>
                <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--app-text)" }}>
                    <CountUp value={clamped} />%
                </span>
            </div>
            <div style={{ height: "8px", borderRadius: "999px", background: "var(--app-surface-subtle)", overflow: "hidden" }}>
                <div
                    style={{
                        height: "100%",
                        borderRadius: "999px",
                        width: mounted ? `${clamped}%` : "0%",
                        background: gradient || "linear-gradient(90deg, var(--accent-from), var(--accent-to))",
                        transition: "width 1s cubic-bezier(0.22, 1, 0.36, 1)",
                    }}
                />
            </div>
        </div>
    );
}
