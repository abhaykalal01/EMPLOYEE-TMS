import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { auditLog, redactSensitive } from "@/lib/auditLog";

describe("audit logging redaction", () => {
    test("redacts sensitive key names at any depth", () => {
        const redacted = redactSensitive({
            reason: "invalid_signature",
            accessToken: "ghu_abcdef123456",
            nested: { clientSecret: "top-secret", authorization: "Bearer abc", safe: "ok" },
            list: [{ apiKey: "k" }, "plain"],
        });
        assert.equal(redacted.reason, "invalid_signature");
        assert.equal(redacted.accessToken, "[REDACTED]");
        assert.equal(redacted.nested.clientSecret, "[REDACTED]");
        assert.equal(redacted.nested.authorization, "[REDACTED]");
        assert.equal(redacted.nested.safe, "ok");
        assert.equal(redacted.list[0].apiKey, "[REDACTED]");
        assert.equal(redacted.list[1], "plain");
    });

    test("redacts GitHub credential patterns inside free-form strings", () => {
        const redacted = redactSensitive({
            message: "failed with ghp_ABCdef123456 and github_pat_11AAAA and Bearer eyJhbGciOi.something",
            signatureText: "sha256=deadbeefcafe rejected",
        });
        assert.ok(!redacted.message.includes("ghp_ABCdef123456"));
        assert.ok(!redacted.message.includes("github_pat_11AAAA"));
        assert.ok(!/Bearer eyJ/.test(redacted.message));
        assert.equal(redacted.signatureText, "[REDACTED]");
    });

    test("emits one parseable JSON line with event and timestamp", () => {
        const lines = [];
        const entry = auditLog("github.webhook.rejected", { reason: "invalid_signature", token: "ghs_x12345" }, { write: (line) => lines.push(line) });
        assert.equal(lines.length, 1);
        const parsed = JSON.parse(lines[0]);
        assert.equal(parsed.audit, true);
        assert.equal(parsed.event, "github.webhook.rejected");
        assert.equal(parsed.reason, "invalid_signature");
        assert.equal(parsed.token, "[REDACTED]");
        assert.ok(!Number.isNaN(Date.parse(parsed.timestamp)));
        assert.equal(entry.token, "[REDACTED]");
    });
});
