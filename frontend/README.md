# Employee TMS — Frontend (Next.js)

The UI half of the split monolith. **Every page, layout, component, style, and
public asset is a byte-for-byte copy of the original** — nothing under
`src/app` (pages), `src/components`, or `public` was edited. Only the thin
integration layer changed: server actions and services now call the Node.js
backend over HTTP instead of touching MongoDB directly.

## What stayed identical

- `src/app/**` (all pages, layouts, loading/error boundaries, globals.css) —
  the old `src/app/api/*` routes moved to the backend
- `src/components/**`, `public/**`, `src/data/tasks.js`
- `src/proxy.js` (route protection), `src/lib/jwt.js`, `src/lib/auth.js`,
  `src/lib/getSidebarItems.js`
- `jsconfig.json`, `postcss.config.mjs`, `eslint.config.mjs`

## What was adapted (same exports, same behavior, new transport)

- `src/actions/*` — server actions still set cookies / redirect /
  revalidatePath exactly as before, but delegate DB work to the backend
- `src/services/taskService.js`, `src/services/userService.js` — same function
  names and return shapes, now HTTP clients
- `src/lib/getCurrentUser.js` — resolves the user via `GET /api/auth/me`
- `src/lib/backendApi.js` (new) — forwards the caller's JWT to the backend
- `next.config.mjs` — adds a `/api/:path*` rewrite to the backend so client
  components keep using relative `/api` URLs (cookies flow through)

## Run

```bash
npm install
copy .env.local.example .env.local
npm run dev              # http://localhost:3000  (start the backend first)
```

Requires the backend running on `BACKEND_URL` (default `http://localhost:5000`).
