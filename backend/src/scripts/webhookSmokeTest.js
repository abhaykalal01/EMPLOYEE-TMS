// Production webhook smoke test (Phase 8).
//
// Sends signed and unsigned test deliveries to a running Employee TMS backend
// and verifies the full HMAC + validation + idempotency pipeline:
//   1. correctly signed payload  -> 202 accepted
//   2. replayed delivery id      -> 202 with duplicate: true
//   3. tampered signature        -> 401 rejected
//
// Usage (never prints the secret):
//   WEBHOOK_SMOKE_URL=https://api.example.com/api/github/webhooks npm run smoke:webhook
// Defaults to http://localhost:5000/api/github/webhooks and reads
// GITHUB_WEBHOOK_SECRET from the environment / .env.
import "dotenv/config";
import crypto from "node:crypto";

const url = process.env.WEBHOOK_SMOKE_URL || "http://localhost:5000/api/github/webhooks";
const secret = process.env.GITHUB_WEBHOOK_SECRET;

if (!secret) {
    console.error("GITHUB_WEBHOOK_SECRET is not set; cannot sign a smoke-test delivery.");
    process.exit(1);
}

// A "ping"-style unsupported event: it exercises signature verification,
// header validation, and delivery registration, then is marked ignored —
// no task, repository, or notification data is touched.
const deliveryId = `smoke-${crypto.randomUUID()}`;
const body = Buffer.from(JSON.stringify({ zen: "Employee TMS webhook smoke test", hook_id: 0 }));
const signature = `sha256=${crypto.createHmac("sha256", secret).update(body).digest("hex")}`;

async function send({ label, sign, replay }) {
    const response = await fetch(url, {
        method: "POST",
        headers: {
            "content-type": "application/json",
            "x-github-event": "ping",
            "x-github-delivery": replay ? deliveryId : sign ? deliveryId : `smoke-unsigned-${crypto.randomUUID()}`,
            "x-hub-signature-256": sign ? signature : "sha256=" + "0".repeat(64),
        },
        body,
    });
    const payload = await response.json().catch(() => null);
    return { label, status: response.status, payload };
}

function check(name, condition, result) {
    const outcome = condition ? "PASS" : "FAIL";
    console.log(`${outcome}  ${name} (HTTP ${result.status})`);
    return condition;
}

const results = [];
const signed = await send({ label: "signed", sign: true });
results.push(check("signed delivery accepted (202)", signed.status === 202 && signed.payload?.received === true, signed));

const replayed = await send({ label: "replay", sign: true, replay: true });
results.push(check("replayed delivery deduplicated (202 duplicate)", replayed.status === 202 && replayed.payload?.duplicate === true, replayed));

const tampered = await send({ label: "tampered", sign: false });
results.push(check("tampered signature rejected (401)", tampered.status === 401, tampered));

if (results.every(Boolean)) {
    console.log(`\nWebhook smoke test passed against ${url}`);
    process.exit(0);
}
console.error(`\nWebhook smoke test FAILED against ${url}`);
process.exit(1);
