// Server-side HTTP client for the Node.js backend. Replaces the direct
// Mongoose access the monolith's services/actions had: the caller's JWT
// (token cookie) is forwarded as a Bearer token so the backend can enforce
// the same requireAuth/requireAdmin rules.
import { cookies } from "next/headers";

export const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:5000";

export async function backendFetch(path, { method = "GET", body } = {}) {
    const cookieStore = await cookies();
    const token = cookieStore.get("token")?.value;

    const res = await fetch(`${BACKEND_URL}${path}`, {
        method,
        cache: "no-store",
        headers: {
            "content-type": "application/json",
            ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });

    let data = null;
    try {
        data = await res.json();
    } catch {
        data = null;
    }

    if (!res.ok) {
        // Backend controllers return the same error strings the original
        // server actions threw, so error boundaries render identical messages.
        throw new Error(data?.error || data?.message || `Backend request failed (${res.status})`);
    }

    return data;
}

// Variant that never throws — returns { ok, status, data } for callers that
// need the original actions' "return an error object" behavior (login,
// password reset forms driven by useActionState).
export async function backendFetchRaw(path, { method = "GET", body } = {}) {
    const cookieStore = await cookies();
    const token = cookieStore.get("token")?.value;

    const res = await fetch(`${BACKEND_URL}${path}`, {
        method,
        cache: "no-store",
        headers: {
            "content-type": "application/json",
            ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });

    let data = null;
    try {
        data = await res.json();
    } catch {
        data = null;
    }

    return { ok: res.ok, status: res.status, data };
}
