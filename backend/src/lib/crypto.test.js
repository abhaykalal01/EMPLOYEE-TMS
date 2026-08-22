import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { encryptSecret, decryptSecret, generateEncryptionKey } from "@/lib/crypto";

const VALID_KEY = crypto.randomBytes(32).toString("hex");

describe("crypto secret utility", () => {
    beforeEach(() => {
        process.env.GITHUB_TOKEN_ENCRYPTION_KEY = VALID_KEY;
    });

    test("round-trips a secret", () => {
        const secret = "gho_exampleUserAccessToken1234567890";
        const payload = encryptSecret(secret);

        assert.notEqual(payload, secret);
        assert.equal(decryptSecret(payload), secret);
    });

    test("round-trips unicode and long values", () => {
        const secret = "🔐-refresh-token-".repeat(200);
        assert.equal(decryptSecret(encryptSecret(secret)), secret);
    });

    test("produces a versioned four-part payload", () => {
        const parts = encryptSecret("abc").split(".");
        assert.equal(parts.length, 4);
        assert.equal(parts[0], "v1");
    });

    test("uses a fresh IV per call (identical plaintexts differ)", () => {
        assert.notEqual(encryptSecret("same"), encryptSecret("same"));
    });

    test("rejects tampered ciphertext", () => {
        const parts = encryptSecret("secret").split(".");
        const cipherBytes = Buffer.from(parts[3], "base64");
        cipherBytes[0] ^= 0xff;
        parts[3] = cipherBytes.toString("base64");

        assert.throws(() => decryptSecret(parts.join(".")), /Failed to decrypt secret/);
    });

    test("rejects a tampered auth tag", () => {
        const parts = encryptSecret("secret").split(".");
        const tagBytes = Buffer.from(parts[2], "base64");
        tagBytes[0] ^= 0xff;
        parts[2] = tagBytes.toString("base64");

        assert.throws(() => decryptSecret(parts.join(".")), /Failed to decrypt secret/);
    });

    test("rejects decryption with a different key", () => {
        const payload = encryptSecret("secret");
        process.env.GITHUB_TOKEN_ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");

        assert.throws(() => decryptSecret(payload), /Failed to decrypt secret/);
    });

    test("rejects malformed payloads", () => {
        assert.throws(() => decryptSecret("not-a-payload"), /Failed to decrypt secret/);
        assert.throws(() => decryptSecret("v2.a.b.c"), /Failed to decrypt secret/);
        assert.throws(() => decryptSecret(""), /decryptSecret requires/);
        assert.throws(() => decryptSecret(null), /decryptSecret requires/);
    });

    test("rejects empty or non-string plaintext", () => {
        assert.throws(() => encryptSecret(""), /encryptSecret requires/);
        assert.throws(() => encryptSecret(12345), /encryptSecret requires/);
    });

    test("fails clearly when the key is missing", () => {
        delete process.env.GITHUB_TOKEN_ENCRYPTION_KEY;
        assert.throws(() => encryptSecret("secret"), /GITHUB_TOKEN_ENCRYPTION_KEY is not set/);
    });

    test("fails clearly when the key has the wrong length", () => {
        process.env.GITHUB_TOKEN_ENCRYPTION_KEY = "abc123";
        assert.throws(() => encryptSecret("secret"), /64 hex characters/);
    });

    test("generateEncryptionKey returns a usable 32-byte hex key", () => {
        const key = generateEncryptionKey();
        assert.match(key, /^[0-9a-f]{64}$/);

        process.env.GITHUB_TOKEN_ENCRYPTION_KEY = key;
        assert.equal(decryptSecret(encryptSecret("ok")), "ok");
    });
});
