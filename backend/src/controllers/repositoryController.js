import { listAuthorizedInstallations, listAvailableRepositories, listRegisteredRepositories, registerRepository, removeRepository, setRepositoryEnabled } from "@/services/repositoryService";

function statusFor(e) { return e.message.includes("authorized") ? 403 : e.rateLimited ? 429 : 400; }

export async function authorizedInstallations(req, res) { try { return res.json({ installations: await listAuthorizedInstallations(req.user._id) }); } catch (e) { return res.status(500).json({ error: e.message || "Failed to load installations." }); } }
export async function availableRepositories(req, res) { try { return res.json({ repositories: await listAvailableRepositories({ userId: req.user._id, installationId: req.query.installationId }) }); } catch (e) { return res.status(statusFor(e)).json({ error: e.message || "Failed to load repositories." }); } }
export async function createRepository(req, res) { try { return res.status(201).json({ repository: await registerRepository({ userId: req.user._id, installationId: req.body?.installationId, githubRepositoryId: req.body?.githubRepositoryId }) }); } catch (e) { return res.status(statusFor(e)).json({ error: e.message || "Failed to register repository." }); } }
export async function registeredRepositories(req, res) { try { return res.json({ repositories: await listRegisteredRepositories() }); } catch (e) { return res.status(500).json({ error: "Failed to load registered repositories." }); } }
export async function updateRepository(req, res) { try { return res.json({ repository: await setRepositoryEnabled({ repositoryId: req.params.id, isEnabled: req.body?.isEnabled }) }); } catch (e) { return res.status(400).json({ error: e.message || "Failed to update repository." }); } }
export async function deleteRepository(req, res) { try { await removeRepository(req.params.id); return res.json({ success: true }); } catch (e) { return res.status(400).json({ error: e.message || "Failed to remove repository." }); } }
