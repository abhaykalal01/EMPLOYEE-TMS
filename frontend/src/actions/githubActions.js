"use server";

import { revalidatePath } from "next/cache";
import { backendFetch } from "@/lib/backendApi";

export async function disconnectGithub() {
    await backendFetch("/api/github/connection", { method: "DELETE" });
    revalidatePath("/dashboard/settings/github");
}
export async function registerGithubRepository(formData) { await backendFetch("/api/repositories", { method: "POST", body: { installationId: formData.get("installationId"), githubRepositoryId: formData.get("githubRepositoryId") } }); revalidatePath("/dashboard/settings/github/repositories"); }
export async function updateGithubRepository(formData) { await backendFetch(`/api/repositories/${formData.get("id")}`, { method: "PATCH", body: { isEnabled: formData.get("isEnabled") === "true" } }); revalidatePath("/dashboard/settings/github/repositories"); }
export async function removeGithubRepository(formData) { await backendFetch(`/api/repositories/${formData.get("id")}`, { method: "DELETE" }); revalidatePath("/dashboard/settings/github/repositories"); }
