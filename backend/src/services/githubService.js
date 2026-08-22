import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { connectDB } from "@/lib/db";
import { auditLog } from "@/lib/auditLog";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import GithubConnection from "@/models/GithubConnection";
import GitHubInstallation from "@/models/GitHubInstallation";

const GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token";
const GITHUB_API_URL = "https://api.github.com";
const STATE_AUDIENCE = "employee-tms-github-oauth";
const STATE_ISSUER = "employee-tms";
const STATE_COOKIE = "github_oauth_state";
const STATE_TTL_SECONDS = 10 * 60;

function requiredEnv(name) {
    const value = process.env[name]?.trim();
    if (!value) {
        throw new Error(`GitHub integration is not configured: ${name} is missing.`);
    }
    return value;
}

function getConfig() {
    const tokenEncryptionKey = requiredEnv("GITHUB_TOKEN_ENCRYPTION_KEY");
    if (!/^[0-9a-fA-F]{64}$/.test(tokenEncryptionKey)) {
        throw new Error("GitHub integration is not configured: GITHUB_TOKEN_ENCRYPTION_KEY must be 64 hex characters.");
    }

    return {
        clientId: requiredEnv("GITHUB_APP_CLIENT_ID"),
        clientSecret: requiredEnv("GITHUB_APP_CLIENT_SECRET"),
        callbackUrl: requiredEnv("GITHUB_OAUTH_CALLBACK_URL"),
        stateSecret: requiredEnv("OAUTH_STATE_SECRET"),
    };
}

function githubHeaders(token) {
    return {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "user-agent": "employee-tms",
        "x-github-api-version": "2022-11-28",
    };
}

function getGithubAppPrivateKey() {
    const encodedKey = requiredEnv("GITHUB_APP_PRIVATE_KEY");
    let privateKey;
    try {
        privateKey = Buffer.from(encodedKey, "base64").toString("utf8");
    } catch {
        throw new Error("GitHub integration is not configured: GITHUB_APP_PRIVATE_KEY is invalid.");
    }

    if (!privateKey.includes("-----BEGIN") || !privateKey.includes("PRIVATE KEY-----")) {
        throw new Error("GitHub integration is not configured: GITHUB_APP_PRIVATE_KEY must be a base64-encoded PEM key.");
    }
    return privateKey;
}

function dateFromSeconds(seconds) {
    return Number.isFinite(Number(seconds)) ? new Date(Date.now() + Number(seconds) * 1000) : null;
}

// A token within this many ms of expiry is treated as expired so a request
// never leaves with a token that dies in flight.
const TOKEN_EXPIRY_SKEW_MS = 60 * 1000;

export function isGithubTokenExpired(expiresAt, now = Date.now()) {
    return Boolean(expiresAt) && new Date(expiresAt).getTime() <= now + TOKEN_EXPIRY_SKEW_MS;
}

function serializeConnection(connection) {
    if (!connection) {
        return null;
    }

    return {
        login: connection.login,
        avatarUrl: connection.avatarUrl || null,
        githubUserId: connection.githubUserId,
        expiresAt: connection.expiresAt || null,
        // Surfaced so the UI can prompt for reconnection before a request
        // fails. A refreshable token (refreshTokenExpiresAt in the future) is
        // not reported as expired; refreshTokenEncrypted is select:false so
        // the expiry date is the reliable signal here.
        tokenExpired:
            isGithubTokenExpired(connection.expiresAt) &&
            (!connection.refreshTokenExpiresAt || isGithubTokenExpired(connection.refreshTokenExpiresAt)),
        connectedAt: connection.createdAt,
        updatedAt: connection.updatedAt,
    };
}

function serializeInstallation(installation) {
    return {
        installationId: installation.installationId,
        accountLogin: installation.accountLogin,
        accountType: installation.accountType || null,
        accountAvatarUrl: installation.accountAvatarUrl || null,
        repositorySelection: installation.repositorySelection || null,
        suspendedAt: installation.suspendedAt || null,
    };
}

export function getGithubOAuthStateCookieName() {
    return STATE_COOKIE;
}

export function createGithubOAuthState(user) {
    const { stateSecret } = getConfig();
    return jwt.sign(
        {
            userId: user._id.toString(),
            nonce: crypto.randomBytes(16).toString("hex"),
        },
        stateSecret,
        {
            expiresIn: STATE_TTL_SECONDS,
            issuer: STATE_ISSUER,
            audience: STATE_AUDIENCE,
        }
    );
}

export function verifyGithubOAuthState(state) {
    const { stateSecret } = getConfig();
    const decoded = jwt.verify(state, stateSecret, {
        issuer: STATE_ISSUER,
        audience: STATE_AUDIENCE,
    });

    if (!decoded?.userId || !decoded?.nonce) {
        throw new Error("Invalid GitHub authorization state.");
    }

    return { userId: decoded.userId.toString() };
}

export function buildGithubAuthorizationUrl(state) {
    const { clientId, callbackUrl } = getConfig();
    const url = new URL(GITHUB_AUTHORIZE_URL);
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", callbackUrl);
    url.searchParams.set("state", state);
    url.searchParams.set("prompt", "select_account");
    return url.toString();
}

// Typed error for GitHub REST failures so callers can distinguish rate
// limiting and revoked/expired credentials from generic failures without
// parsing message strings.
export class GithubApiError extends Error {
    constructor(status, payload, headers) {
        const rateLimited =
            status === 429 ||
            (status === 403 &&
                (headers?.get?.("x-ratelimit-remaining") === "0" ||
                    /rate limit/i.test(payload?.message || "")));
        const detail = payload?.message ? `: ${payload.message}` : "";
        super(
            rateLimited
                ? "GitHub API rate limit exceeded. Please try again in a few minutes."
                : `GitHub request failed (${status})${detail}`
        );
        this.name = "GithubApiError";
        this.status = status;
        this.rateLimited = rateLimited;
        this.unauthorized = status === 401;
    }
}

// Thrown when a stored user token is expired/revoked and cannot be refreshed;
// controllers translate this into a "reconnect GitHub" response.
export class GithubReauthorizationRequiredError extends Error {
    constructor() {
        super("Your GitHub authorization has expired. Please reconnect GitHub.");
        this.name = "GithubReauthorizationRequiredError";
    }
}

async function githubJson(url, options) {
    const response = await fetch(url, options);
    const payload = await response.json().catch(() => null);

    if (!response.ok) {
        throw new GithubApiError(response.status, payload, response.headers);
    }

    return payload;
}

async function exchangeCodeForToken(code) {
    const { clientId, clientSecret, callbackUrl } = getConfig();
    const tokenPayload = await githubJson(GITHUB_TOKEN_URL, {
        method: "POST",
        headers: { accept: "application/json", "content-type": "application/json" },
        body: JSON.stringify({
            client_id: clientId,
            client_secret: clientSecret,
            code,
            redirect_uri: callbackUrl,
        }),
    });

    if (!tokenPayload?.access_token) {
        throw new Error("GitHub did not return an access token.");
    }

    return tokenPayload;
}

async function fetchGithubIdentity(accessToken) {
    return githubJson(`${GITHUB_API_URL}/user`, { headers: githubHeaders(accessToken) });
}

async function fetchAccessibleInstallations(accessToken) {
    const payload = await githubJson(`${GITHUB_API_URL}/user/installations?per_page=100`, {
        headers: githubHeaders(accessToken),
    });
    return Array.isArray(payload?.installations) ? payload.installations : [];
}

async function saveInstallations(installations, userId) {
    const now = new Date();
    await Promise.all(
        installations.map((installation) =>
            GitHubInstallation.findOneAndUpdate(
                { installationId: installation.id },
                {
                    $set: {
                        appId: installation.app_id ?? null,
                        accountId: installation.account?.id ?? null,
                        accountLogin: installation.account?.login || "unknown",
                        accountType: installation.account?.type ?? null,
                        accountAvatarUrl: installation.account?.avatar_url ?? null,
                        repositorySelection: installation.repository_selection ?? null,
                        permissions: installation.permissions || {},
                        suspendedAt: installation.suspended_at ? new Date(installation.suspended_at) : null,
                        lastSeenAt: now,
                    },
                    $addToSet: { authorizedUsers: userId },
                },
                { new: true, upsert: true, setDefaultsOnInsert: true }
            )
        )
    );
}

export async function completeGithubOAuth({ code, userId }) {
    if (!code || typeof code !== "string") {
        throw new Error("GitHub did not provide an authorization code.");
    }

    // Validate configuration before exchanging a single-use authorization code.
    getConfig();
    const tokenPayload = await exchangeCodeForToken(code);
    const identity = await fetchGithubIdentity(tokenPayload.access_token);

    if (!identity?.id || !identity?.login) {
        throw new Error("GitHub did not return a valid user identity.");
    }

    const installations = await fetchAccessibleInstallations(tokenPayload.access_token);
    await connectDB();

    const connection = await GithubConnection.findOneAndUpdate(
        { userId },
        {
            $set: {
                githubUserId: identity.id,
                login: identity.login,
                avatarUrl: identity.avatar_url || null,
                accessTokenEncrypted: encryptSecret(tokenPayload.access_token),
                refreshTokenEncrypted: tokenPayload.refresh_token ? encryptSecret(tokenPayload.refresh_token) : null,
                expiresAt: dateFromSeconds(tokenPayload.expires_in),
                refreshTokenExpiresAt: dateFromSeconds(tokenPayload.refresh_token_expires_in),
            },
        },
        { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    await saveInstallations(installations, userId);
    return serializeConnection(connection);
}

export async function getGithubConnectionStatus(userId) {
    await connectDB();

    const [connection, installations] = await Promise.all([
        GithubConnection.findOne({ userId }).lean(),
        GitHubInstallation.find({ authorizedUsers: userId }).sort({ accountLogin: 1 }).lean(),
    ]);

    return {
        configured: hasGithubOAuthConfiguration(),
        connection: serializeConnection(connection),
        installations: installations.map(serializeInstallation),
    };
}

export async function disconnectGithubConnection(userId) {
    await connectDB();
    await Promise.all([
        GithubConnection.deleteOne({ userId }),
        GitHubInstallation.updateMany({ authorizedUsers: userId }, { $pull: { authorizedUsers: userId } }),
    ]);
}

// Exchanges the stored refresh token for a fresh user access token and
// persists the rotated pair. GitHub returns errors from this endpoint with
// HTTP 200 and an `error` field, so both shapes are handled.
async function refreshGithubUserToken(connection) {
    const { clientId, clientSecret } = getConfig();
    let payload;
    try {
        payload = await githubJson(GITHUB_TOKEN_URL, {
            method: "POST",
            headers: { accept: "application/json", "content-type": "application/json" },
            body: JSON.stringify({
                client_id: clientId,
                client_secret: clientSecret,
                grant_type: "refresh_token",
                refresh_token: decryptSecret(connection.refreshTokenEncrypted),
            }),
        });
    } catch (error) {
        if (error instanceof GithubApiError && (error.unauthorized || error.status === 400)) {
            throw new GithubReauthorizationRequiredError();
        }
        throw error;
    }

    if (!payload?.access_token) {
        // e.g. { error: "bad_refresh_token" } — the grant was revoked.
        throw new GithubReauthorizationRequiredError();
    }

    await GithubConnection.updateOne(
        { _id: connection._id },
        {
            $set: {
                accessTokenEncrypted: encryptSecret(payload.access_token),
                refreshTokenEncrypted: payload.refresh_token ? encryptSecret(payload.refresh_token) : connection.refreshTokenEncrypted,
                expiresAt: dateFromSeconds(payload.expires_in),
                refreshTokenExpiresAt: payload.refresh_token ? dateFromSeconds(payload.refresh_token_expires_in) : connection.refreshTokenExpiresAt,
            },
        }
    );
    auditLog("github.user_token.refreshed", { userId: connection.userId?.toString?.() || null });
    return payload.access_token;
}

// Used by GitHub API services. The caller never receives a token via HTTP.
// Expired tokens are transparently refreshed; when refresh is impossible the
// caller gets a typed reauthorization error instead of a doomed token.
export async function getDecryptedGithubAccessToken(userId) {
    await connectDB();
    const connection = await GithubConnection.findOne({ userId }).select("+accessTokenEncrypted +refreshTokenEncrypted");
    if (!connection) {
        return null;
    }

    if (!isGithubTokenExpired(connection.expiresAt)) {
        return decryptSecret(connection.accessTokenEncrypted);
    }

    if (!connection.refreshTokenEncrypted || isGithubTokenExpired(connection.refreshTokenExpiresAt)) {
        throw new GithubReauthorizationRequiredError();
    }

    return refreshGithubUserToken(connection);
}

// GitHub sends `github_app_authorization` (action: revoked) when a user
// revokes the App's user authorization from GitHub's side. Stored tokens are
// dead at that point, so the connection and installation authorizations for
// the affected TMS users are removed immediately.
export async function revokeGithubConnectionsByGithubUserId(githubUserId) {
    await connectDB();
    const connections = await GithubConnection.find({ githubUserId }).select("userId").lean();
    if (!connections.length) {
        return { removed: 0 };
    }

    const userIds = connections.map((connection) => connection.userId);
    await Promise.all([
        GithubConnection.deleteMany({ githubUserId }),
        GitHubInstallation.updateMany(
            { authorizedUsers: { $in: userIds } },
            { $pull: { authorizedUsers: { $in: userIds } } }
        ),
    ]);
    auditLog("github.authorization.revoked", { githubUserId, affectedUsers: userIds.length });
    return { removed: connections.length };
}

// GitHub App JWTs last at most ten minutes. Installation access tokens are
// fetched only in memory and are intentionally never stored in MongoDB.
export async function createGitHubInstallationAccessToken(installationId) {
    const appId = requiredEnv("GITHUB_APP_ID");
    const privateKey = getGithubAppPrivateKey();
    const now = Math.floor(Date.now() / 1000);
    const appToken = jwt.sign(
        { iat: now - 60, exp: now + 9 * 60, iss: appId },
        privateKey,
        { algorithm: "RS256" }
    );

    const payload = await githubJson(`${GITHUB_API_URL}/app/installations/${installationId}/access_tokens`, {
        method: "POST",
        headers: githubHeaders(appToken),
    });

    if (!payload?.token) {
        throw new Error("GitHub did not return an installation access token.");
    }
    return payload.token;
}

export function hasGithubOAuthConfiguration() {
    try {
        getConfig();
        return true;
    } catch {
        return false;
    }
}
