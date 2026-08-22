const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

let io;

const ADMIN_ROOM = "admins";

// Minimal cookie-header parser (avoids pulling cookie-parser into the
// Socket.IO handshake path).
function parseCookies(header) {
    const cookies = {};

    if (!header) {
        return cookies;
    }

    for (const part of header.split(";")) {
        const index = part.indexOf("=");
        if (index === -1) {
            continue;
        }

        const name = part.slice(0, index).trim();
        const value = part.slice(index + 1).trim();

        if (name) {
            try {
                cookies[name] = decodeURIComponent(value);
            } catch {
                cookies[name] = value;
            }
        }
    }

    return cookies;
}

// Verifies the JWT from the handshake (socket.io `auth.token` or the same
// httpOnly `token` cookie the REST API uses). Returns { userId, role } or
// null. Identity is server-verified — never taken from client payloads.
function authenticateHandshake(socket) {
    const authToken = socket.handshake.auth?.token;
    const cookieToken = parseCookies(socket.handshake.headers?.cookie).token;
    const token = authToken || cookieToken;

    if (!token) {
        return null;
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        if (!decoded?.userId) {
            return null;
        }

        return {
            userId: decoded.userId.toString(),
            role: decoded.role || "employee",
        };
    } catch {
        return null;
    }
}

function initSocketServer(httpServer) {
    if (io) {
        return io;
    }

    // Mirrors getAllowedOrigins in app.js (kept CJS-local because this module
    // is require()d): defaults plus FRONTEND_URL/NEXT_PUBLIC_APP_URL plus the
    // comma-separated CORS_ALLOWED_ORIGINS production list.
    const extraOrigins = (process.env.CORS_ALLOWED_ORIGINS || "")
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean);
    const allowedOrigins = [
        ...new Set(
            [
                "http://localhost:3000",
                "http://127.0.0.1:3000",
                process.env.FRONTEND_URL,
                process.env.NEXT_PUBLIC_APP_URL,
                ...extraOrigins,
            ].filter(Boolean)
        ),
    ];

    io = new Server(httpServer, {
        cors: {
            origin: (origin, callback) => {
                if (!origin || allowedOrigins.includes(origin)) {
                    callback(null, true);
                    return;
                }
                callback(new Error("Not allowed by CORS"));
            },
            methods: ["GET", "POST"],
            credentials: true,
        },
    });

    // Reject unauthenticated connections before any event handling.
    io.use((socket, next) => {
        const identity = authenticateHandshake(socket);

        if (!identity) {
            next(new Error("Unauthorized"));
            return;
        }

        socket.userId = identity.userId;
        socket.userRole = identity.role;
        next();
    });

    io.on("connection", (socket) => {
        // Rooms are joined from the verified JWT identity.
        socket.join(`user:${socket.userId}`);

        if (socket.userRole === "admin") {
            socket.join(ADMIN_ROOM);
        }

        // Legacy no-op: older clients emit `authenticate` with a userId.
        // Identity now comes from the verified handshake, so the payload is
        // deliberately ignored.
        socket.on("authenticate", () => {});

        // Join task discussion room
        socket.on("join-task", ({ taskId } = {}) => {
            if (!taskId) {
                return;
            }
            socket.join(`task:${taskId}`);
        });

        // Leave task discussion room
        socket.on("leave-task", ({ taskId } = {}) => {
            if (!taskId) {
                return;
            }
            socket.leave(`task:${taskId}`);
        });

        // Mark message as read (reader identity from the verified socket)
        socket.on("mark-message-read", ({ taskId, commentId } = {}) => {
            if (!taskId || !commentId) {
                return;
            }
            // Broadcast read receipt to task room
            socket.to(`task:${taskId}`).emit("message-read", { commentId, userId: socket.userId });
        });
    });

    return io;
}

function getSocketServer() {
    return io;
}

function emitNotification({ userId, notification }) {
    if (!io) {
        return;
    }

    io.to(`user:${userId}`).emit("notification:new", notification);
}

function emitTaskComment({ taskId, comment }) {
    if (!io) {
        return;
    }

    io.to(`task:${taskId}`).emit("task-comment:new", comment);
}

function emitCommentDeleted({ taskId, commentId }) {
    if (!io) {
        return;
    }

    io.to(`task:${taskId}`).emit("task-comment:deleted", { commentId });
}

function emitMessageRead({ taskId, commentId, userId }) {
    if (!io) {
        return;
    }

    io.to(`task:${taskId}`).emit("message-read", { commentId, userId });
}

function emitTaskIssueUpdate({ taskId, issue, status }) {
    if (!io) {
        return;
    }
    io.to(`task:${taskId}`).emit("task-github-issue:updated", { taskId, issue, status });
}

function emitTaskGithubActivity({ taskId, activity }) {
    if (!io) {
        return;
    }
    io.to(`task:${taskId}`).emit("task-github-activity:new", { taskId, activity });
}

module.exports = {
    ADMIN_ROOM,
    initSocketServer,
    getSocketServer,
    emitNotification,
    emitTaskComment,
    emitCommentDeleted,
    emitMessageRead,
    emitTaskIssueUpdate,
    emitTaskGithubActivity,
};
