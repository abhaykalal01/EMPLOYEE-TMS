import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { createGitHubInstallationAccessToken, GithubApiError } from "@/services/githubService";
import GitHubInstallation from "@/models/GitHubInstallation";
import Repository from "@/models/Repository";

const GITHUB_API_URL = "https://api.github.com";

function githubHeaders(token) {
    return {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "user-agent": "employee-tms",
        "x-github-api-version": "2022-11-28",
    };
}

function validInstallationId(value) {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function serializeRepository(repository) {
    return {
        _id: repository._id.toString(),
        githubRepositoryId: repository.githubRepositoryId,
        installationId: repository.installationId,
        ownerLogin: repository.ownerLogin,
        name: repository.name,
        fullName: repository.fullName,
        htmlUrl: repository.htmlUrl,
        isPrivate: repository.isPrivate,
        defaultBranch: repository.defaultBranch || null,
        isEnabled: repository.isEnabled,
        isAvailable: repository.isAvailable,
        registeredBy: repository.registeredBy?.toString?.() || null,
        updatedAt: repository.updatedAt,
    };
}

function serializeAvailableRepository(repository) {
    return {
        githubRepositoryId: repository.id,
        ownerLogin: repository.owner?.login || "unknown",
        name: repository.name,
        fullName: repository.full_name,
        htmlUrl: repository.html_url,
        isPrivate: Boolean(repository.private),
        defaultBranch: repository.default_branch || null,
    };
}

async function requireAuthorizedInstallation(userId, installationId) {
    const normalizedId = validInstallationId(installationId);
    if (!normalizedId) {
        throw new Error("Invalid GitHub installation id.");
    }

    const installation = await GitHubInstallation.findOne({
        installationId: normalizedId,
        authorizedUsers: userId,
        isActive: true,
    }).lean();

    if (!installation) {
        throw new Error("You are not authorized to manage this GitHub installation.");
    }
    return installation;
}

async function getInstallationRepositories(installationId) {
    const token = await createGitHubInstallationAccessToken(installationId);
    const response = await fetch(`${GITHUB_API_URL}/installation/repositories?per_page=100`, {
        headers: githubHeaders(token),
    });
    const payload = await response.json().catch(() => null);

    if (!response.ok) {
        throw new GithubApiError(response.status, payload, response.headers);
    }
    return Array.isArray(payload?.repositories) ? payload.repositories : [];
}

export async function listAuthorizedInstallations(userId) {
    await connectDB();
    const installations = await GitHubInstallation.find({ authorizedUsers: userId, isActive: true })
        .select("installationId accountLogin accountType accountAvatarUrl repositorySelection suspendedAt")
        .sort({ accountLogin: 1 })
        .lean();

    return installations.map((installation) => ({
        installationId: installation.installationId,
        accountLogin: installation.accountLogin,
        accountType: installation.accountType || null,
        accountAvatarUrl: installation.accountAvatarUrl || null,
        repositorySelection: installation.repositorySelection || null,
        suspendedAt: installation.suspendedAt || null,
    }));
}

export async function listAvailableRepositories({ userId, installationId }) {
    await connectDB();
    await requireAuthorizedInstallation(userId, installationId);
    const repositories = await getInstallationRepositories(Number(installationId));
    return repositories.map(serializeAvailableRepository).sort((a, b) => a.fullName.localeCompare(b.fullName));
}

export async function registerRepository({ userId, installationId, githubRepositoryId }) {
    await connectDB();
    const installation = await requireAuthorizedInstallation(userId, installationId);
    const repositoryId = validInstallationId(githubRepositoryId);
    if (!repositoryId) {
        throw new Error("Invalid GitHub repository id.");
    }

    const availableRepositories = await getInstallationRepositories(installation.installationId);
    const githubRepository = availableRepositories.find((repository) => repository.id === repositoryId);
    if (!githubRepository) {
        throw new Error("This repository is not available through the selected GitHub installation.");
    }

    const repository = await Repository.findOneAndUpdate(
        { githubRepositoryId: repositoryId },
        {
            $set: {
                installationId: installation.installationId,
                ownerLogin: githubRepository.owner?.login || "unknown",
                name: githubRepository.name,
                fullName: githubRepository.full_name,
                htmlUrl: githubRepository.html_url,
                isPrivate: Boolean(githubRepository.private),
                defaultBranch: githubRepository.default_branch || null,
                isAvailable: true,
                lastSyncedAt: new Date(),
            },
            $setOnInsert: {
                registeredBy: userId,
                isEnabled: true,
            },
        },
        { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    return serializeRepository(repository);
}

export async function listRegisteredRepositories() {
    await connectDB();
    const repositories = await Repository.find().sort({ fullName: 1 }).lean();
    return repositories.map(serializeRepository);
}

export async function setRepositoryEnabled({ repositoryId, isEnabled }) {
    await connectDB();
    if (!mongoose.isValidObjectId(repositoryId) || typeof isEnabled !== "boolean") {
        throw new Error("Invalid repository update.");
    }

    const repository = await Repository.findByIdAndUpdate(
        repositoryId,
        { isEnabled },
        { new: true }
    ).lean();
    if (!repository) {
        throw new Error("Repository not found.");
    }
    return serializeRepository(repository);
}

export async function removeRepository(repositoryId) {
    await connectDB();
    if (!mongoose.isValidObjectId(repositoryId)) {
        throw new Error("Invalid repository id.");
    }
    const result = await Repository.deleteOne({ _id: repositoryId });
    if (!result.deletedCount) {
        throw new Error("Repository not found.");
    }
}
