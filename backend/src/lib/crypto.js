// AES-256-GCM encryption for secrets at rest (e.g. GitHub OAuth tokens).
// Payload format: "v1.<iv b64>.<authTag b64>.<ciphertext b64>" — the version
// prefix allows key/algorithm rotation without breaking stored records.
import crypto from "node:crypto";

const KEY_ENV_VAR = "GITHUB_TOKEN_ENCRYPTION_KEY";
const PAYLOAD_VERSION = "v1";
const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const KEY_HEX_PATTERN = /^[0-9a-fA-F]{64}$/;

// Read lazily (not at module load) so the app can boot without the key and
// only fails when encryption is actually used.
function loadKey() {
    const hex = process.env[KEY_ENV_VAR];

    if (!hex) {
        throw new Error(`${KEY_ENV_VAR} is not set. Generate one with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`);
    }

    if (!KEY_HEX_PATTERN.test(hex)) {
        throw new Error(`${KEY_ENV_VAR} must be exactly 64 hex characters (32 bytes).`);
    }

    return Buffer.from(hex, "hex");
}

export function encryptSecret(plaintext) {
    if (typeof plaintext !== "string" || plaintext.length === 0) {
        throw new Error("encryptSecret requires a non-empty string.");
    }

    const key = loadKey();
    const iv = crypto.randomBytes(IV_BYTES);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

    const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return [
        PAYLOAD_VERSION,
        iv.toString("base64"),
        authTag.toString("base64"),
        ciphertext.toString("base64"),
    ].join(".");
}

export function decryptSecret(payload) {
    if (typeof payload !== "string" || payload.length === 0) {
        throw new Error("decryptSecret requires a non-empty string.");
    }

    const key = loadKey();
    const parts = payload.split(".");

    if (parts.length !== 4 || parts[0] !== PAYLOAD_VERSION) {
        throw new Error("Failed to decrypt secret.");
    }

    try {
        const iv = Buffer.from(parts[1], "base64");
        const authTag = Buffer.from(parts[2], "base64");
        const ciphertext = Buffer.from(parts[3], "base64");

        if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
            throw new Error("bad layout");
        }

        const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
        decipher.setAuthTag(authTag);

        return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    } catch {
        // Deliberately generic: never reveal whether the key, tag, or payload
        // was at fault.
        throw new Error("Failed to decrypt secret.");
    }
}

export function generateEncryptionKey() {
    return crypto.randomBytes(32).toString("hex");
}
