import { afterEach, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import {
    buildGithubAuthorizationUrl,
    createGithubOAuthState,
    getGithubOAuthStateCookieName,
    GithubApiError,
    hasGithubOAuthConfiguration,
    isGithubTokenExpired,
    verifyGithubOAuthState,
} from "@/services/githubService";

const originalEnvironment = {
    GITHUB_APP_CLIENT_ID: process.env.GITHUB_APP_CLIENT_ID,
    GITHUB_APP_CLIENT_SECRET: process.env.GITHUB_APP_CLIENT_SECRET,
    GITHUB_OAUTH_CALLBACK_URL: process.env.GITHUB_OAUTH_CALLBACK_URL,
    GITHUB_TOKEN_ENCRYPTION_KEY: process.env.GITHUB_TOKEN_ENCRYPTION_KEY,
    OAUTH_STATE_SECRET: process.env.OAUTH_STATE_SECRET,
};

function setValidConfiguration() {
    process.env.GITHUB_APP_CLIENT_ID = "Iv1.test-client-id";
    process.env.GITHUB_APP_CLIENT_SECRET = "test-client-secret";
    process.env.GITHUB_OAUTH_CALLBACK_URL = "http://localhost:5000/api/github/oauth/callback";
    process.env.GITHUB_TOKEN_ENCRYPTION_KEY = "a".repeat(64);
    process.env.OAUTH_STATE_SECRET = "test-oauth-state-secret";
}

describe("GitHub OAuth service", () => {
    beforeEach(setValidConfiguration);

    afterEach(() => {
        for (const [key, value] of Object.entries(originalEnvironment)) {
            if (value === undefined) {
                delete process.env[key];
            } else {
                process.env[key] = value;
            }
        }
    });

    test("creates and verifies a signed user-bound OAuth state", () => {
        const state = createGithubOAuthState({ _id: "507f1f77bcf86cd799439011" });
        assert.equal(verifyGithubOAuthState(state).userId, "507f1f77bcf86cd799439011");
    });

    test("builds the GitHub authorization URL with callback and state", () => {
        const state = createGithubOAuthState({ _id: "507f1f77bcf86cd799439011" });
        const url = new URL(buildGithubAuthorizationUrl(state));

        assert.equal(url.origin, "https://github.com");
        assert.equal(url.pathname, "/login/oauth/authorize");
        assert.equal(url.searchParams.get("client_id"), "Iv1.test-client-id");
        assert.equal(url.searchParams.get("redirect_uri"), process.env.GITHUB_OAUTH_CALLBACK_URL);
        assert.equal(url.searchParams.get("state"), state);
    });

    test("rejects an altered OAuth state", () => {
        const state = createGithubOAuthState({ _id: "507f1f77bcf86cd799439011" });
        assert.throws(() => verifyGithubOAuthState(`${state}x`));
    });

    test("reports an incomplete configuration without exposing a secret", () => {
        delete process.env.GITHUB_APP_CLIENT_SECRET;
        assert.equal(hasGithubOAuthConfiguration(), false);
    });

    test("uses a callback-only httpOnly state cookie name", () => {
        assert.equal(getGithubOAuthStateCookieName(), "github_oauth_state");
    });

    test("treats tokens at or near expiry as expired, with skew", () => {
        const now = Date.now();
        assert.equal(isGithubTokenExpired(null, now), false, "non-expiring tokens never expire");
        assert.equal(isGithubTokenExpired(new Date(now + 60 * 60 * 1000), now), false);
        assert.equal(isGithubTokenExpired(new Date(now - 1000), now), true);
        assert.equal(isGithubTokenExpired(new Date(now + 30 * 1000), now), true, "inside the 60s skew window");
    });

    test("classifies GitHub API rate limiting without leaking response details", () => {
        const limitedHeaders = new Headers({ "x-ratelimit-remaining": "0" });
        const rateLimited = new GithubApiError(403, { message: "API rate limit exceeded for installation." }, limitedHeaders);
        assert.equal(rateLimited.rateLimited, true);
        assert.match(rateLimited.message, /rate limit/i);

        const secondary = new GithubApiError(429, {}, new Headers());
        assert.equal(secondary.rateLimited, true);

        const forbidden = new GithubApiError(403, { message: "Resource not accessible" }, new Headers({ "x-ratelimit-remaining": "42" }));
        assert.equal(forbidden.rateLimited, false);

        const unauthorized = new GithubApiError(401, null, new Headers());
        assert.equal(unauthorized.unauthorized, true);
        assert.equal(unauthorized.rateLimited, false);
    });
});
