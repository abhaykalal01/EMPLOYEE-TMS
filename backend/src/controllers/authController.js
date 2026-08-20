// Ported from:
// - src/actions/authActions.js  (loginUser — credential check + JWT signing;
//   cookie writing and the redirect stay in the frontend server action)
// - src/app/api/auth/admin/route.js  (registerAdmin)
// - src/app/api/auth/login/route.js  (legacy admin-creation endpoint, exposed
//   here as POST /api/auth/register to free the /login path for real login)
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "@/models/User";
import { connectDB } from "@/lib/db";

export async function login(req, res) {
    try {
        await connectDB();

        const { email, password } = req.body || {};

        // Find User
        const user = await User.findOne({ email });

        if (!user) {
            return res.status(404).json({ error: "User not found", field: "email" });
        }

        // Compare Password
        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(401).json({ error: "Invalid password", field: "password" });
        }

        // Generate Token
        const token = jwt.sign(
            {
                userId: user._id,
                role: user.role,
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "1d",
            }
        );

        return res.json({
            token,
            user: {
                _id: user._id.toString(),
                name: user.name || null,
                email: user.email,
                role: user.role,
            },
        });
    } catch (error) {
        return res.status(500).json({
            error: error.message || "An error occurred during login",
            field: "general",
        });
    }
}

export async function me(req, res) {
    // requireAuth middleware has already populated req.user
    return res.json({ user: req.user });
}

export async function registerAdmin(req, res) {
    try {
        await connectDB();

        const { name, email, password } = req.body || {};

        const existingUser = await User.findOne({ email });

        if (existingUser) {
            return res.status(400).json({ message: "User already exists" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await User.create({
            name,
            email,
            password: hashedPassword,
            role: "admin",
        });

        return res.status(201).json(user);
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
}

// Legacy behavior of POST /api/auth/login in the monolith (it *created* an
// admin user rather than logging in). Preserved verbatim under /register.
export async function registerLegacy(req, res) {
    try {
        await connectDB();

        const { email, password } = req.body || {};

        const existingUser = await User.findOne({ email });

        if (existingUser) {
            return res.status(400).json({ message: "User already exists" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await User.create({
            email,
            password: hashedPassword,
            role: "admin",
        });

        return res.status(201).json({
            _id: user._id.toString(),
            email: user.email,
            role: user.role,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
        });
    } catch (error) {
        return res.status(500).json({ message: error?.message ?? "Internal Server Error" });
    }
}
