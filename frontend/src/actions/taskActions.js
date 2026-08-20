"use server";
// Same exports and behavior as the monolith's taskActions — validation,
// persistence, notifications, socket emissions, and emails now run in the
// backend (/api/tasks). revalidatePath/redirect behavior is unchanged.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { backendFetch } from "@/lib/backendApi";

export async function createTask(formData) {
    try {
        const title = (formData.get("title") || "").toString().trim();
        const status = (formData.get("status") || "Pending").toString();
        const assignedTo = (formData.get("assignedTo") || "").toString().trim();

        await backendFetch("/api/tasks", {
            method: "POST",
            body: { title, status, assignedTo },
        });

        revalidatePath("/dashboard/tasks");
        revalidatePath("/dashboard/my-tasks");
        revalidatePath("/dashboard");
        redirect("/dashboard/tasks");
    } catch (error) {
        if (error?.digest?.startsWith("NEXT_REDIRECT")) {
            throw error;
        }
        console.error("Create task error:", error);
        throw error;
    }
}

export async function deleteTask(formData) {
    try {
        const id = (formData.get("id") || "").toString();

        await backendFetch(`/api/tasks/${encodeURIComponent(id)}`, {
            method: "DELETE",
        });

        revalidatePath("/dashboard/tasks");
        revalidatePath("/dashboard/my-tasks");
        revalidatePath("/dashboard");
    } catch (error) {
        console.error("Delete task error:", error);
        throw error;
    }
}

export async function updateTask(formData) {
    try {
        const id = (formData.get("id") || "").toString();
        const title = (formData.get("title") || "").toString().trim();
        const status = (formData.get("status") || "Pending").toString();
        const assignedTo = (formData.get("assignedTo") || "").toString().trim();

        await backendFetch(`/api/tasks/${encodeURIComponent(id)}`, {
            method: "PUT",
            body: { title, status, assignedTo },
        });

        revalidatePath("/dashboard/tasks");
        revalidatePath("/dashboard/my-tasks");
        revalidatePath("/dashboard");

        redirect("/dashboard/tasks");
    } catch (error) {
        if (error?.digest?.startsWith("NEXT_REDIRECT")) {
            throw error;
        }
        console.error("Update task error:", error);
        throw error;
    }
}

export async function updateTaskStatus(formData) {
    try {
        const id = (formData.get("id") || "").toString();
        const status = (formData.get("status") || "").toString();

        await backendFetch(`/api/tasks/${encodeURIComponent(id)}/status`, {
            method: "PATCH",
            body: { status },
        });

        revalidatePath("/dashboard/my-tasks");
        revalidatePath("/dashboard/tasks");
        revalidatePath("/dashboard");
    } catch (error) {
        console.error("Update task status error:", error);
        throw error;
    }
}
