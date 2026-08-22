// Structured security audit logging. Every entry is a single JSON line so a
// log shipper (CloudWatch, Loki, journald, ...) can parse it, and every value
// passes through redaction so tokens, secrets, and signatures can never leak
// into log storage even if a caller passes them by mistake.

const SENSITIVE_KEY_PATTERN = /(token|secret|password|authorization|signature|cookie|credential|private[-_]?key|api[-_]?key)/i;

// GitHub credential prefixes (ghp_, gho_, ghu_, ghs_, ghr_, github_pat_) and
// bearer values inside free-form strings.
const SENSITIVE_VALUE_PATTERN = /\b(gh[pousr]_[A-Za-z0-9_]{4,}|github_pat_[A-Za-z0-9_]{4,}|bearer\s+[A-Za-z0-9._~+/=-]+|sha256=[0-9a-f]{6,})\b/gi;

const REDACTED = "[REDACTED]";
const MAX_DEPTH = 6;

function redactString(value) {
    return value.replace(SENSITIVE_VALUE_PATTERN, REDACTED);
}

export function redactSensitive(value, depth = 0) {
    if (depth > MAX_DEPTH) return REDACTED;
    if (typeof value === "string") return redactString(value);
    if (value === null || typeof value !== "object") return value;
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) return value.map((item) => redactSensitive(item, depth + 1));
    const result = {};
    for (const [key, entry] of Object.entries(value)) {
        result[key] = SENSITIVE_KEY_PATTERN.test(key) ? REDACTED : redactSensitive(entry, depth + 1);
    }
    return result;
}

// auditLog("github.webhook.rejected", { reason: "invalid_signature", ip })
// The audit event name always wins over a same-named context key.
export function auditLog(event, context = {}, { level = "info", write } = {}) {
    const entry = { audit: true, timestamp: new Date().toISOString(), ...redactSensitive(context), event };
    const line = JSON.stringify(entry);
    (write || console[level] || console.info)(line);
    return entry;
}
