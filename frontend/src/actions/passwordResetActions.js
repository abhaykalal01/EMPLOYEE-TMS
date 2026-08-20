"use server";
// Same exports and return objects as the monolith's passwordResetActions —
// token generation/validation and the reset email now run in the backend.
// The backend responds with the exact { success, message } / { error } objects
// these actions returned, so the forgot/reset password pages are unchanged.
import { backendFetchRaw } from "@/lib/backendApi";

export async function requestPasswordReset(prevState, formData) {
    try {
        const email = (formData.get("email") || "").toString().trim().toLowerCase();

        if (!email) {
            return { error: "Email is required." };
        }

        const { data } = await backendFetchRaw("/api/auth/forgot-password", {
            method: "POST",
            body: { email },
        });

        return data || { error: "An unexpected error occurred. Please try again." };
    } catch (error) {
        console.error("Request password reset error:", error);
        return { error: "An unexpected error occurred. Please try again." };
    }
}

export async function resetPassword(prevState, formData) {
    try {
        const token = (formData.get("token") || "").toString().trim();
        const password = (formData.get("password") || "").toString();
        const confirmPassword = (formData.get("confirmPassword") || "").toString();

        const { data } = await backendFetchRaw("/api/auth/reset-password", {
            method: "POST",
            body: { token, password, confirmPassword },
        });

        return data || { error: "An unexpected error occurred. Please try again." };
    } catch (error) {
        console.error("Reset password error:", error);
        return { error: "An unexpected error occurred. Please try again." };
    }
}
