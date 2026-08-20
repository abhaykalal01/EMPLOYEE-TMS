// Ported from src/actions/employeeActions.js (create/update/delete — identical
// validation rules and error messages; revalidatePath/redirect stay in the
// frontend actions) plus read endpoints backed by the unchanged userService.
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import User from "@/models/User";
import { connectDB } from "@/lib/db";
import { queueEmail } from "@/lib/mail";
import { welcomeEmailTemplate, roleChangedEmailTemplate } from "@/lib/emailTemplates";
import {
    getUsers,
    getEmployeeById,
    getEmployees,
    getEmployeeCount,
    getUsersPaginated,
} from "@/services/userService";

export async function listUsersPaginated(req, res) {
    try {
        const { page, limit, search } = req.query;
        const result = await getUsersPaginated({
            page: page || 1,
            limit: limit || 10,
            search: search || "",
        });
        return res.json(result);
    } catch (error) {
        console.error("GET /api/employees error:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch employees" });
    }
}

export async function listAllUsers(req, res) {
    try {
        const users = await getUsers();
        return res.json({ users });
    } catch (error) {
        console.error("GET /api/users error:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch users" });
    }
}

export async function listEmployees(req, res) {
    try {
        const employees = await getEmployees();
        return res.json({ employees });
    } catch (error) {
        console.error("GET /api/employees/all error:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch employees" });
    }
}

export async function employeeCount(req, res) {
    try {
        const count = await getEmployeeCount();
        return res.json({ count });
    } catch (error) {
        console.error("GET /api/employees/count error:", error);
        return res.status(500).json({ error: error.message || "Failed to count employees" });
    }
}

export async function employeeById(req, res) {
    try {
        const employee = await getEmployeeById(req.params.id);

        if (!employee) {
            return res.status(404).json({ error: "Employee not found." });
        }

        return res.json({ employee });
    } catch (error) {
        console.error("GET /api/employees/:id error:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch employee" });
    }
}

export async function createEmployee(req, res) {
    try {
        await connectDB();

        const name = (req.body?.name || "").toString().trim();
        const email = (req.body?.email || "").toString().trim().toLowerCase();
        const password = (req.body?.password || "").toString();
        const role = (req.body?.role || "employee").toString();

        if (!name || !email || !password) {
            return res.status(400).json({ error: "Name, email, and password are required." });
        }

        if (password.length < 8) {
            return res.status(400).json({ error: "Password must be at least 8 characters." });
        }

        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(400).json({ error: "An account with this email already exists." });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await User.create({
            name,
            email,
            password: hashedPassword,
            role,
        });

        queueEmail({
            to: email,
            ...welcomeEmailTemplate({
                name,
                email,
                tempPassword: password,
            }),
        });

        return res.status(201).json({
            success: true,
            user: { _id: user._id.toString(), name: user.name, email: user.email, role: user.role },
        });
    } catch (error) {
        console.error("Create employee error:", error);
        return res.status(500).json({ error: error.message || "Failed to create employee" });
    }
}

export async function updateEmployee(req, res) {
    try {
        await connectDB();

        const id = (req.params.id || "").toString().trim();
        const name = (req.body?.name || "").toString().trim();
        const email = (req.body?.email || "").toString().trim().toLowerCase();
        const role = (req.body?.role || "employee").toString().trim().toLowerCase();

        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ error: "Invalid employee id." });
        }

        if (!name || !email) {
            return res.status(400).json({ error: "Name and email are required." });
        }

        if (!["admin", "employee"].includes(role)) {
            return res.status(400).json({ error: "Invalid role selected." });
        }

        const objectId = new mongoose.Types.ObjectId(id);

        const existingUser = await User.findOne({
            email,
            _id: { $ne: objectId },
        });

        if (existingUser) {
            return res.status(400).json({ error: "An account with this email already exists." });
        }

        const previousUser = await User.findById(objectId);
        if (!previousUser) {
            return res.status(404).json({ error: "Employee not found." });
        }

        const updatedUser = await User.findByIdAndUpdate(
            objectId,
            { name, email, role },
            { new: true }
        );

        if (!updatedUser) {
            return res.status(404).json({ error: "Employee not found." });
        }

        if (previousUser.role !== updatedUser.role) {
            queueEmail({
                to: updatedUser.email,
                ...roleChangedEmailTemplate({
                    name: updatedUser.name,
                    oldRole: previousUser.role,
                    newRole: updatedUser.role,
                    actorName: "Admin",
                }),
            });
        }

        return res.json({
            success: true,
            user: {
                _id: updatedUser._id.toString(),
                name: updatedUser.name,
                email: updatedUser.email,
                role: updatedUser.role,
            },
        });
    } catch (error) {
        console.error("Update employee error:", error);
        return res.status(500).json({ error: error.message || "Failed to update employee" });
    }
}

export async function deleteEmployee(req, res) {
    try {
        await connectDB();

        const id = (req.params.id || "").toString();

        if (!id) {
            return res.status(400).json({ error: "Employee id is required." });
        }

        await User.findByIdAndDelete(id);

        return res.json({ success: true });
    } catch (error) {
        console.error("Delete employee error:", error);
        return res.status(500).json({ error: error.message || "Failed to delete employee" });
    }
}
