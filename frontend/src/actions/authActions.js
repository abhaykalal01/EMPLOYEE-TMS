"use server";
// Same exports and behavior as the monolith's authActions: loginUser still
// sets the same four cookies and redirects, but credential verification and
// JWT signing now happen in the backend (POST /api/auth/login).
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { backendFetchRaw } from "@/lib/backendApi";

export async function loginUser(prevState, formData) {
    try {
        const email = formData.get("email");
        const password = formData.get("password");

        const { ok, data } = await backendFetchRaw("/api/auth/login", {
            method: "POST",
            body: { email, password },
        });

        if (!ok || !data?.token) {
            return {
                error: data?.error || "An error occurred during login",
                field: data?.field || "general",
            };
        }

        const { token, user } = data;

        // Save Cookie
        const cookieStore = await cookies();

        cookieStore.set("token", token, {
            httpOnly: true,
            sameSite: "lax",
            path: "/",
        });

        cookieStore.set("userId", user._id.toString(), {
            httpOnly: false,
            sameSite: "lax",
            path: "/",
        });

        cookieStore.set("userName", user.name || user.email, {
            httpOnly: false,
            sameSite: "lax",
            path: "/",
        });

        cookieStore.set("userRole", user.role, {
            httpOnly: false,
            sameSite: "lax",
            path: "/",
        });

        redirect("/dashboard");
    } catch (error) {
        // Catch redirect (which throws) and re-throw it
        if (error?.digest?.startsWith("NEXT_REDIRECT")) {
            throw error;
        }

        // Return other errors as validation messages
        return {
            error: error.message || "An error occurred during login",
            field: "general",
        };
    }
}

export async function logoutUser() {

    const cookieStore =
        await cookies();

    cookieStore.delete(
        "token"
    );
    cookieStore.delete("userId");
    cookieStore.delete("userName");
    cookieStore.delete("userRole");

    redirect("/login");

}
