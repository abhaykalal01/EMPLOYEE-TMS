# Employee TMS — Backend (Node.js / Express, MVC)

Node.js + Express + Socket.IO + Mongoose backend, extracted from the original
Next.js monolith. The **models**, **services**, and server-side **lib** files
(db, mail, emailTemplates, emailTest, notifications, socket) are byte-for-byte
copies of the originals — the `@/*` import alias they use is resolved by
`register-alias.mjs` / `alias-loader.mjs` (the Node equivalent of the
monolith's `jsconfig.json` alias). `src/lib/socket.cjs` is the original
`src/lib/socket.js` with only the extension renamed (it is CommonJS).

## Structure (MVC)

```
backend/
├── server.js                 # entry: HTTP server + Express app + Socket.IO (mirrors old server.js)
├── register-alias.mjs        # registers the "@/..." alias resolver
├── alias-loader.mjs          # "@/*" -> "src/*" resolve hook
└── src/
    ├── app.js                # Express app: CORS, JSON, cookies, /api mounting
    ├── models/               # Mongoose models        (byte-identical copies)
    ├── services/             # data-access services   (byte-identical copies)
    ├── lib/                  # db, mail, templates, notifications, socket (byte-identical copies)
    ├── controllers/          # logic ported from Next.js server actions + API routes
    ├── routes/               # Express routers mapping the /api/* surface
    ├── middleware/auth.js    # JWT auth (⇔ old getCurrentUser/requireAuth/requireAdmin)
    └── scripts/              # createAdmin.js (copied; was empty in the monolith)
```

## Run

```bash
npm install
copy .env.example .env   # then fill in values (JWT_SECRET must match what the app used before)
npm run dev              # http://localhost:5000
```

## API surface

| Method | Path | Origin in monolith |
|---|---|---|
| POST | `/api/auth/login` | `actions/authActions.js` → `loginUser` (returns `{token, user}`; cookies are set by the frontend action) |
| GET | `/api/auth/me` | `lib/getCurrentUser.js` |
| POST | `/api/auth/admin` | `app/api/auth/admin/route.js` (unchanged behavior) |
| POST | `/api/auth/register` | `app/api/auth/login/route.js` (legacy admin-creation endpoint, relocated — see MIGRATION.md) |
| POST | `/api/auth/forgot-password` | `actions/passwordResetActions.js` → `requestPasswordReset` |
| POST | `/api/auth/reset-password` | `actions/passwordResetActions.js` → `resetPassword` |
| GET | `/api/tasks` | `services/taskService.getTasksPaginated` (admin) |
| GET | `/api/tasks/all` | `services/taskService.getTasks` (admin) |
| GET | `/api/tasks/mine` | `services/taskService.getTasksForUserPaginated` |
| GET | `/api/tasks/mine/all` | `services/taskService.getTasksForUser` |
| GET | `/api/tasks/stats` | `services/taskService.getTaskStatsForUser` |
| GET | `/api/tasks/:id` | `services/taskService.getTaskById` |
| POST | `/api/tasks` | `actions/taskActions.createTask` (admin; replaces the old **unauthenticated** `app/api/tasks/route.js` POST) |
| PUT | `/api/tasks/:id` | `actions/taskActions.updateTask` (admin) |
| PATCH | `/api/tasks/:id/status` | `actions/taskActions.updateTaskStatus` |
| DELETE | `/api/tasks/:id` | `actions/taskActions.deleteTask` (admin) |
| GET | `/api/employees` | `services/userService.getUsersPaginated` (admin) |
| GET | `/api/employees/all` | `services/userService.getEmployees` (admin) |
| GET | `/api/employees/count` | `services/userService.getEmployeeCount` (admin) |
| GET | `/api/employees/:id` | `services/userService.getEmployeeById` (admin) |
| POST | `/api/employees` | `actions/employeeActions.createEmployee` (admin) |
| PUT | `/api/employees/:id` | `actions/employeeActions.updateEmployee` (admin) |
| DELETE | `/api/employees/:id` | `actions/employeeActions.deleteEmployee` (admin) |
| GET | `/api/users` | `services/userService.getUsers` (admin) |
| GET/POST | `/api/notifications` | `app/api/notifications/route.js` (identical shapes) |
| GET/POST | `/api/task-comments` | `app/api/task-comments/route.js` (identical shapes) |
| POST | `/api/test-email` | `app/api/test-email/route.js` (identical shapes) |
| GET | `/api/socket` | `app/api/socket/route.js` |

Socket.IO is attached to this same server (port 5000). Auth accepts the JWT via
`Authorization: Bearer <token>` or the `token` cookie (cookies flow through the
frontend's `/api/*` rewrite proxy).

## GitHub App setup (Phases 2–4)

Create a **GitHub App** and enable **user authorization (OAuth)**. Its callback
URL must be `GITHUB_OAUTH_CALLBACK_URL` (locally,
`http://localhost:5000/api/github/oauth/callback`). Set the App client ID and
client secret, a separate high-entropy `OAUTH_STATE_SECRET`, and a generated
64-character `GITHUB_TOKEN_ENCRYPTION_KEY` in `backend/.env`.

The app currently uses GitHub's user-token flow only: each signed-in Employee
TMS user can connect or disconnect their own GitHub identity at
`/dashboard/settings/github`. User tokens are encrypted at rest and never sent
to the browser. Installation metadata is collected solely to establish the
connection. Repository registration is available to admins. Task/issue links,
commits, pull requests, and task activity timelines are still deferred.

### Webhooks (Phase 4)

Configure the GitHub App webhook URL as `https://<public-api-host>/api/github/webhooks`
and set its webhook secret to the same high-entropy value as
`GITHUB_WEBHOOK_SECRET`. Subscribe to **Installation**, **Installation
repositories**, **Issues**, **Push**, **Pull request**, and **Pull request review** events. The endpoint verifies the exact raw request bytes with
`X-Hub-Signature-256`, acknowledges valid deliveries with `202`, records the
`X-GitHub-Delivery` value for idempotency, and processes supported events
asynchronously. Delivery ledger records expire automatically after 30 days.

For local development, install and run [smee-client](https://github.com/probot/smee-client):

```bash
npx smee-client --url https://smee.io/<your-channel> --target http://localhost:5000/api/github/webhooks
```

Set the GitHub App webhook URL to the supplied `https://smee.io/<your-channel>`
URL. Keep the same secret configured in the App and `backend/.env`; smee only
forwards requests and does not replace signature verification. Do not use a
shared or production secret in a public development channel.
