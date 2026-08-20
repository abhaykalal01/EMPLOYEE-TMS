// Same contract as the monolith's getCurrentUser (returns the user object or
// null, never throws), but the user is now resolved by the backend's
// GET /api/auth/me instead of a direct Mongoose lookup.
import { cookies } from "next/headers";
import { BACKEND_URL } from "./backendApi";

export async function getCurrentUser() {
    try {
        const cookieStore = await cookies();
        const token = cookieStore.get("token")?.value;

        if (!token) {
            return null;
        }

        const res = await fetch(`${BACKEND_URL}/api/auth/me`, {
            cache: "no-store",
            headers: { authorization: `Bearer ${token}` },
        });

        if (!res.ok) {
            return null;
        }

        const data = await res.json();
        return data.user || null;
    } catch {
        return null;
    }
}
