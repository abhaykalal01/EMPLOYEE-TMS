// Express equivalents of the original Next.js helpers:
// - getUserFromRequest ⇔ src/lib/getCurrentUser.js (token from cookie or Authorization header)
// - requireAuth / requireAdmin ⇔ src/lib/auth.js (same error messages)
import jwt from "jsonwebtoken";
import User from "@/models/User";
import { connectDB } from "@/lib/db";

export async function getUserFromRequest(req) {
    try {
        await connectDB();

        const header = req.headers.authorization || "";
        const bearerToken = header.startsWith("Bearer ") ? header.slice(7) : null;
        const token = bearerToken || req.cookies?.token;

        if (!token) {
            return null;
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.userId).select("-password");

        if (!user) {
            return null;
        }

        return {
            ...user.toObject(),
            _id: user._id.toString(),
            role: user.role || "employee",
        };
    } catch {
        return null;
    }
}

// Attaches req.user (or null) without rejecting the request.
export async function attachUser(req, res, next) {
    req.user = await getUserFromRequest(req);
    next();
}

export async function requireAuth(req, res, next) {
    req.user = await getUserFromRequest(req);

    if (!req.user) {
        res.status(401).json({ error: "Unauthorized. Please log in." });
        return;
    }

    next();
}

export async function requireAdmin(req, res, next) {
    req.user = await getUserFromRequest(req);

    if (!req.user) {
        res.status(401).json({ error: "Unauthorized. Please log in." });
        return;
    }

    if (req.user.role !== "admin") {
        res.status(403).json({ error: "Forbidden. Admin access required." });
        return;
    }

    next();
}
