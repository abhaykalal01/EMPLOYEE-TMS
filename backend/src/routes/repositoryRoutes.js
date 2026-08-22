import { Router } from "express";
import { requireAdmin } from "@/middleware/auth";
import { githubApiRateLimiter } from "@/middleware/rateLimit";
import { authorizedInstallations, availableRepositories, createRepository, deleteRepository, registeredRepositories, updateRepository } from "@/controllers/repositoryController";
const router = Router();
router.use(requireAdmin);
router.get("/installations", authorizedInstallations);
// These two call the GitHub REST API with installation tokens.
router.get("/available", githubApiRateLimiter, availableRepositories);
router.get("/", registeredRepositories);
router.post("/", githubApiRateLimiter, createRepository);
router.patch("/:id", updateRepository);
router.delete("/:id", deleteRepository);
export default router;
