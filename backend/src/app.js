import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import apiRoutes from "@/routes/index";

export function createApp() {
    const app = express();

    const allowedOrigins = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        process.env.FRONTEND_URL,
        process.env.NEXT_PUBLIC_APP_URL,
    ].filter(Boolean);

    app.use(
        cors({
            origin: (origin, callback) => {
                if (!origin || allowedOrigins.includes(origin)) {
                    callback(null, true);
                    return;
                }
                callback(new Error("Not allowed by CORS"));
            },
            credentials: true,
        })
    );

    app.use(express.json());
    app.use(cookieParser());

    app.get("/", (req, res) => {
        res.json({ name: "employee-tms-backend", status: "ok" });
    });

    app.use("/api", apiRoutes);

    app.use((req, res) => {
        res.status(404).json({ error: "Not found" });
    });

    // Express error handler (e.g. CORS rejections, JSON parse errors)
    app.use((err, req, res, next) => {
        console.error("Unhandled API error:", err);
        res.status(500).json({ error: err.message || "Internal Server Error" });
    });

    return app;
}
