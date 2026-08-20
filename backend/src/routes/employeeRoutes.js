import { Router } from "express";
import {
    listUsersPaginated,
    listEmployees,
    employeeCount,
    employeeById,
    createEmployee,
    updateEmployee,
    deleteEmployee,
} from "@/controllers/employeeController";
import { requireAdmin } from "@/middleware/auth";

const router = Router();

// Static paths must be declared before "/:id"
router.get("/", requireAdmin, listUsersPaginated);
router.get("/all", requireAdmin, listEmployees);
router.get("/count", requireAdmin, employeeCount);
router.get("/:id", requireAdmin, employeeById);

router.post("/", requireAdmin, createEmployee);
router.put("/:id", requireAdmin, updateEmployee);
router.delete("/:id", requireAdmin, deleteEmployee);

export default router;
