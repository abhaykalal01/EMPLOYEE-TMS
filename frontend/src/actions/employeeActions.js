"use server";
// Same exports and behavior as the monolith's employeeActions — validation,
// persistence, and welcome/role-change emails now run in the backend
// (/api/employees). revalidatePath/redirect behavior is unchanged, and the
// backend returns the exact error strings these actions used to throw.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { backendFetch } from "@/lib/backendApi";

export async function createEmployee(formData) {
    const name = (formData.get("name") || "").toString().trim();
    const email = (formData.get("email") || "").toString().trim().toLowerCase();
    const password = (formData.get("password") || "").toString();
    const role = (formData.get("role") || "employee").toString();

    await backendFetch("/api/employees", {
        method: "POST",
        body: { name, email, password, role },
    });

    revalidatePath("/dashboard/employees");
    redirect("/dashboard/employees");
}

export async function updateEmployee(formData) {
    try {
        const id = (formData.get("id") || "").toString().trim();
        const name = (formData.get("name") || "").toString().trim();
        const email = (formData.get("email") || "").toString().trim().toLowerCase();
        const role = (formData.get("role") || "employee").toString().trim().toLowerCase();

        await backendFetch(`/api/employees/${encodeURIComponent(id)}`, {
            method: "PUT",
            body: { name, email, role },
        });

        revalidatePath("/dashboard/employees");
        revalidatePath(`/dashboard/employees/${id}/edit`);
        redirect("/dashboard/employees");
    } catch (error) {
        if (error?.digest?.startsWith("NEXT_REDIRECT")) {
            throw error;
        }
        console.error("Update employee error:", error);
        throw error;
    }
}

export async function deleteEmployee(formData) {
    const id = (formData.get("id") || "").toString();

    if (!id) {
        throw new Error("Employee id is required.");
    }

    await backendFetch(`/api/employees/${encodeURIComponent(id)}`, {
        method: "DELETE",
    });

    revalidatePath("/dashboard/employees");
}
