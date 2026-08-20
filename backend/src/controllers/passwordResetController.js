// Ported from src/actions/passwordResetActions.js — identical logic and
// response objects ({ success, message } / { error }); the frontend server
// actions forward these objects to useActionState unchanged.
import crypto from "crypto";
import bcrypt from "bcryptjs";
import User from "@/models/User";
import PasswordResetToken from "@/models/PasswordResetToken";
import { connectDB } from "@/lib/db";
import { sendEmail } from "@/lib/mail";
import { passwordResetEmailTemplate } from "@/lib/emailTemplates";

// Hash token for secure DB storage
function hashToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
}

export async function requestPasswordReset(req, res) {
    try {
        await connectDB();

        const email = (req.body?.email || "").toString().trim().toLowerCase();

        if (!email) {
            return res.status(400).json({ error: "Email is required." });
        }

        const user = await User.findOne({ email });

        // Security best practice: do not leak whether an email exists or not.
        // Return success message even if email is not registered.
        if (!user) {
            return res.json({ success: true, message: "If that email address exists in our system, we have sent reset instructions." });
        }

        // Generate secure random token
        const rawToken = crypto.randomBytes(32).toString("hex");
        const hashedToken = hashToken(rawToken);

        // Set expiry to 1 hour from now
        const expiresAt = new Date(Date.now() + 3600000);

        // Remove any existing tokens for this user first
        await PasswordResetToken.deleteMany({ userId: user._id });

        // Store token in DB
        await PasswordResetToken.create({
            userId: user._id,
            token: hashedToken,
            expiresAt,
        });

        // Send reset email
        const emailResult = await sendEmail({
            to: user.email,
            ...passwordResetEmailTemplate({
                name: user.name,
                resetToken: rawToken,
            }),
        });

        if (!emailResult) {
            console.error(`[PasswordReset] Failed to send password reset email to ${email}`);
        }

        return res.json({ success: true, message: "If that email address exists in our system, we have sent reset instructions." });
    } catch (error) {
        console.error("Request password reset error:", error);
        return res.status(500).json({ error: "An unexpected error occurred. Please try again." });
    }
}

export async function resetPassword(req, res) {
    try {
        await connectDB();

        const token = (req.body?.token || "").toString().trim();
        const password = (req.body?.password || "").toString();
        const confirmPassword = (req.body?.confirmPassword || "").toString();

        if (!token) {
            return res.status(400).json({ error: "Invalid reset token." });
        }

        if (!password || password.length < 8) {
            return res.status(400).json({ error: "Password must be at least 8 characters long." });
        }

        if (password !== confirmPassword) {
            return res.status(400).json({ error: "Passwords do not match." });
        }

        // Lookup hashed token
        const hashedToken = hashToken(token);
        const resetTokenDoc = await PasswordResetToken.findOne({
            token: hashedToken,
            expiresAt: { $gt: new Date() },
        });

        if (!resetTokenDoc) {
            return res.status(400).json({ error: "This link is invalid or has expired. Please request a new password reset." });
        }

        const user = await User.findById(resetTokenDoc.userId);
        if (!user) {
            return res.status(404).json({ error: "User account not found." });
        }

        // Update password
        const hashedPassword = await bcrypt.hash(password, 10);
        user.password = hashedPassword;
        await user.save();

        // Clean up used token
        await PasswordResetToken.deleteMany({ userId: user._id });

        return res.json({ success: true, message: "Your password has been successfully reset. You can now log in." });
    } catch (error) {
        console.error("Reset password error:", error);
        return res.status(500).json({ error: "An unexpected error occurred. Please try again." });
    }
}
