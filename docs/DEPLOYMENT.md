# Employee TMS — Production Deployment Guide (Phase 8)

This guide covers deploying the split backend (Node.js/Express/Socket.IO) and
frontend (Next.js) with the GitHub integration (Phases 1–7) enabled in
production. Placeholders: `api.example.com` (backend), `tms.example.com`
(frontend).

## 1. Production GitHub App configuration

Create (or promote) a GitHub App at **GitHub → Settings → Developer settings →
GitHub Apps** with:

| Setting | Production value |
| --- | --- |
| Homepage URL | `https://tms.example.com` |
| Callback URL | `https://api.example.com/api/github/oauth/callback` |
| Request user authorization (OAuth) during installation | Enabled |
| Expire user authorization tokens | Enabled (the backend refreshes them automatically) |
| Webhook URL | `https://api.example.com/api/github/webhooks` |
| Webhook secret | A fresh 32+ byte random string (see checklist below) |
| Permissions | Repository: **Issues – Read & write**, **Contents – Read-only**, **Metadata – Read-only**, **Pull requests – Read-only** |
| Subscribed events | `installation`, `installation_repositories`, `issues`, `push`, `pull_request`, `pull_request_review` |

Notes:

- `github_app_authorization` (user revokes the App) is always delivered to
  GitHub Apps — no subscription needed. The backend handles it by deleting the
  user's stored connection immediately.
- Generate a **new private key** for production and base64-encode it for
  `GITHUB_APP_PRIVATE_KEY`:
  `node -e "console.log(require('fs').readFileSync('app.pem').toString('base64'))"`
- Use a **separate GitHub App** for production vs. development so webhook
  deliveries and OAuth callbacks never cross environments.

## 2. Backend environment

Copy `backend/.env.example` and set every value. Production-specific:

```
NODE_ENV=production
PORT=5000
FRONTEND_URL=https://tms.example.com
NEXT_PUBLIC_APP_URL=https://tms.example.com
CORS_ALLOWED_ORIGINS=https://tms.example.com
TRUST_PROXY=1
GITHUB_OAUTH_CALLBACK_URL=https://api.example.com/api/github/oauth/callback
```

- `CORS_ALLOWED_ORIGINS` feeds both the Express CORS middleware and the
  Socket.IO handshake check (`src/app.js` / `src/lib/socket.cjs`) — the two
  always accept the same origin list.
- `TRUST_PROXY=1` is required behind one reverse-proxy hop so rate limiting
  and audit logs see real client IPs. Do **not** set it when the backend is
  exposed directly (it would let clients spoof `X-Forwarded-For`).

Frontend environment:

```
BACKEND_URL=https://api.example.com    # server-side fetches (lib/backendApi.js)
```

## 3. Secrets checklist

All secrets live in the deployment platform's secret store (systemd
credentials, Docker/K8s secrets, or platform env vars) — never in git.

- [ ] `JWT_SECRET` — long random string, unique to production.
- [ ] `OAUTH_STATE_SECRET` — distinct from `JWT_SECRET`.
- [ ] `GITHUB_WEBHOOK_SECRET` — `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`; set the same value on the GitHub App.
- [ ] `GITHUB_TOKEN_ENCRYPTION_KEY` — 64 hex chars; **losing it makes every stored GitHub token undecryptable** (users must reconnect). Back it up in the secret store.
- [ ] `GITHUB_APP_PRIVATE_KEY` — base64 PEM; rotate from the GitHub App page if leaked.
- [ ] `GITHUB_APP_CLIENT_SECRET` — from the production App.
- [ ] `MONGODB_URI` — use a dedicated database user with `readWrite` on the app database only, TLS enabled (`mongodb+srv://` or `?tls=true`).
- [ ] SMTP credentials (if email is enabled).
- [ ] Confirm `.env` files are git-ignored (only `.env.example` is committed).

Rotation: webhook secret and client secret can be rotated with a brief
overlap (update GitHub first, then the backend). `GITHUB_TOKEN_ENCRYPTION_KEY`
cannot be rotated in place — the encrypted payloads are versioned (`v1.`),
so a future key rotation can be added without breaking stored records.

## 4. TLS / reverse proxy

TLS is mandatory: GitHub webhooks, OAuth callbacks, and the `secure` cookie
flag all assume HTTPS. Terminate TLS at nginx/Caddy/a load balancer and proxy
to the backend on localhost. Socket.IO needs WebSocket upgrade headers:

```nginx
server {
    listen 443 ssl http2;
    server_name api.example.com;

    # ssl_certificate / ssl_certificate_key ...

    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        # Socket.IO / WebSocket upgrade
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 75s;
    }

    # GitHub webhook payloads can be large; the app itself caps them at 1 MB.
    client_max_body_size 2m;
}
```

The backend adds `Strict-Transport-Security`, `X-Content-Type-Options`,
`X-Frame-Options`, and `Referrer-Policy` headers itself when
`NODE_ENV=production`.

## 5. Running the services

```sh
# backend
cd backend && npm ci && NODE_ENV=production npm start   # binds 0.0.0.0:$PORT

# frontend
cd frontend && npm ci && npm run build && npm start
```

Run both under a supervisor (systemd, PM2, or containers) with automatic
restart. MongoDB indexes are created by Mongoose on first use; for large
existing collections, pre-build the Phase 7 report indexes during a
maintenance window (`githubcommits`: `{repositoryId:1, committedAt:-1}`,
`{committedAt:-1}`; `githubpullrequests`: `{repositoryId:1, updatedAt:-1}`;
`webhookdeliveries`: `{status:1, receivedAt:-1}`).

## 6. GitHub webhook smoke testing

After deploying, verify the pipeline end to end:

1. **Signed round-trip** (from any machine that has the production webhook
   secret):

   ```sh
   WEBHOOK_SMOKE_URL=https://api.example.com/api/github/webhooks npm run smoke:webhook
   ```

   Expects: signed delivery → 202, replayed delivery id → 202 `duplicate`,
   tampered signature → 401.

2. **Real delivery**: on the GitHub App's **Advanced** tab, send a `ping` or
   redeliver a recent delivery; it must show a `202` response. In MongoDB,
   `db.webhookdeliveries.find().sort({receivedAt:-1}).limit(5)` should show
   the delivery as `ignored` (ping) or `processed`.

3. **Functional check**: push a commit whose message contains a real task key
   (e.g. `TMS-12`) to a registered repository and confirm it appears on the
   task's activity timeline and in **Dashboard → Reports → GitHub Activity**.

## 7. Monitoring and logging

- **Liveness/readiness**: `GET /api/health` returns `200 {status:"ok"}` when
  MongoDB is connected, `503 {status:"degraded"}` otherwise. Point the load
  balancer health check and uptime monitor here.
- **Audit log**: security-relevant events are single JSON lines with
  `"audit":true` (`github.webhook.rejected`, `github.webhook.failed`,
  `rate_limit.exceeded`, `github.connection.created/deleted`,
  `github.authorization.revoked`, `github.installation.deactivated`,
  `github.user_token.refreshed`). All values pass through redaction — tokens,
  secrets, and signatures never reach the logs. Ship stdout/stderr to your log
  platform and alert on:
  - `github.webhook.failed` (delivery exhausted its 3 attempts),
  - repeated `github.webhook.rejected` with `invalid_signature` (secret
    mismatch or probing),
  - sustained `rate_limit.exceeded`.
- **Webhook backlog**: deliveries are stored 30 days (TTL index). Failed ones:
  `db.webhookdeliveries.find({status:"failed"})`. Re-process by redelivering
  from the GitHub App UI — delivery-id dedup makes redelivery safe.

## 8. Deployment and rollback

Standard release:

1. `git tag` the release; deploy backend first, then frontend.
2. Backend: install deps, restart under the supervisor, confirm
   `/api/health` is `200`.
3. Frontend: `npm run build` must pass before switching traffic.
4. Run the webhook smoke test (section 6) and load the Reports page.

Rollback:

1. Redeploy the previous tag (both services — they version the API contract
   together).
2. Database: Phase 7/8 makes **additive** schema changes only (new indexes,
   new optional fields); rolling back code requires no data migration.
3. If a bad webhook secret/config was deployed, deliveries meanwhile were
   rejected with 401 — after fixing, redeliver the failed window from the
   GitHub App's **Advanced → Recent deliveries** page.
4. If GitHub credentials were compromised: revoke the App's private key and
   client secret on GitHub, rotate `GITHUB_WEBHOOK_SECRET`, and restart. Users'
   stored tokens can be invalidated by having them disconnect/reconnect, or by
   revoking the App authorization on GitHub (the `github_app_authorization`
   webhook cleans up server-side state automatically).

## 9. Final production verification checklist

- [ ] `GET https://api.example.com/api/health` → `200 {"status":"ok"}`
- [ ] `GET https://api.example.com/` over plain HTTP redirects to HTTPS (proxy)
- [ ] Login works; JWT cookie is `httpOnly` and `secure`
- [ ] CORS: requests from an unlisted origin are rejected (403), the frontend origin succeeds
- [ ] Socket.IO connects from the production frontend (notifications arrive live)
- [ ] GitHub connect flow completes (`Settings → GitHub → Connect`), status shows the account
- [ ] Repository registration lists installation repos (admin)
- [ ] Issue create/link from a task works; closing the issue on GitHub updates the task
- [ ] Webhook smoke test passes (section 6)
- [ ] Commit with a task key appears in the task timeline and Reports feed
- [ ] Reports → GitHub Activity filters (type, repository) and pagination work
- [ ] `npm test` (backend) and `npm run build` (frontend) pass on the release commit
- [ ] Audit log lines visible in the log platform; no secrets present in any log line
- [ ] Backups: MongoDB snapshot schedule enabled; secret store backed up (including `GITHUB_TOKEN_ENCRYPTION_KEY`)
