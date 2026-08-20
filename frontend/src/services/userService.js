// Same exports and return shapes as the monolith's userService, now backed by
// the Node.js backend API instead of direct Mongoose queries.
import { backendFetch } from "@/lib/backendApi";

export async function getUsers() {
    const data = await backendFetch("/api/users");
    return data.users;
}

export async function getEmployeeById(id) {
    try {
        const data = await backendFetch(`/api/employees/${encodeURIComponent(id)}`);
        return data.employee;
    } catch {
        // Original returned null for invalid/missing ids
        return null;
    }
}

export async function getEmployees() {
    const data = await backendFetch("/api/employees/all");
    return data.employees;
}

export async function getEmployeeCount() {
    const data = await backendFetch("/api/employees/count");
    return data.count;
}

export async function getUsersPaginated({ page = 1, limit = 10, search = "" } = {}) {
    const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        search: search.toString(),
    });
    return backendFetch(`/api/employees?${params}`);
}

export async function getUserPaginated(args) {
    return getUsersPaginated(args);
}
