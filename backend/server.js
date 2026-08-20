// Backend entry point — mirrors the original monolith's custom server.js:
// one HTTP server hosting both the API (Express, replacing Next.js request
// handling) and the Socket.IO server (initSocketServer, unchanged).
import "dotenv/config";
import { createServer } from "http";
import { initSocketServer } from "@/lib/socket";
import { connectDB } from "@/lib/db";
import { createApp } from "@/app";

const dev = process.env.NODE_ENV !== "production";
// Use localhost for development, 0.0.0.0 for production (Docker/cloud compatibility)
const hostname = dev ? "localhost" : "0.0.0.0";
const port = parseInt(process.env.PORT || "5000", 10);

const app = createApp();
const server = createServer(app);

initSocketServer(server);

connectDB().catch((error) => {
    console.error("Initial MongoDB connection failed:", error.message);
});

server.listen(port, hostname, () => {
    const displayHost = hostname === "0.0.0.0" ? "localhost" : hostname;
    console.log(`> API ready on http://${displayHost}:${port}`);
    console.log(`> Socket.IO server attached`);
});
