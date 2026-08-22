import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter } from "@/middleware/rateLimit";

function makeResponse() {
    const res = { headers: {}, statusCode: null, body: null };
    res.setHeader = (name, value) => { res.headers[name.toLowerCase()] = value; };
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (payload) => { res.body = payload; return res; };
    return res;
}

function run(limiter, req) {
    const res = makeResponse();
    let nextCalled = false;
    limiter(req, res, () => { nextCalled = true; });
    return { res, nextCalled };
}

describe("rate limit middleware", () => {
    test("allows up to max requests then rejects with 429 and Retry-After", () => {
        let clock = 1_000_000;
        const limiter = createRateLimiter({ name: "test", windowMs: 60_000, max: 2, now: () => clock });
        const req = { ip: "203.0.113.9" };
        assert.equal(run(limiter, req).nextCalled, true);
        assert.equal(run(limiter, req).nextCalled, true);
        const rejected = run(limiter, req);
        assert.equal(rejected.nextCalled, false);
        assert.equal(rejected.res.statusCode, 429);
        assert.ok(Number(rejected.res.headers["retry-after"]) >= 1);
        assert.equal(rejected.res.headers["ratelimit-remaining"], "0");
    });

    test("resets after the window elapses", () => {
        let clock = 1_000_000;
        const limiter = createRateLimiter({ name: "test-window", windowMs: 60_000, max: 1, now: () => clock });
        const req = { ip: "203.0.113.9" };
        assert.equal(run(limiter, req).nextCalled, true);
        assert.equal(run(limiter, req).nextCalled, false);
        clock += 60_001;
        assert.equal(run(limiter, req).nextCalled, true);
    });

    test("tracks keys independently (per user, not global)", () => {
        const limiter = createRateLimiter({ name: "test-keys", windowMs: 60_000, max: 1, keyGenerator: (req) => req.user?._id || req.ip, now: () => 5 });
        assert.equal(run(limiter, { user: { _id: "user-a" } }).nextCalled, true);
        assert.equal(run(limiter, { user: { _id: "user-b" } }).nextCalled, true);
        assert.equal(run(limiter, { user: { _id: "user-a" } }).nextCalled, false);
    });

    test("rejects invalid configuration", () => {
        assert.throws(() => createRateLimiter({ name: "", windowMs: 60_000, max: 5 }));
        assert.throws(() => createRateLimiter({ name: "x", windowMs: 0, max: 5 }));
        assert.throws(() => createRateLimiter({ name: "x", windowMs: 60_000, max: 0 }));
    });
});
