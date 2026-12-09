# Deployment

Three parts: database (Supabase), API (Render), web (Vercel). Deploy them in this order.

## 1. Database (Supabase)

1. Create the project (use a separate project for production, never reuse QA).
2. In the SQL editor run `database/migrations/` files `...000001` to `...000006` in order
   (or `database/snapshots/full_schema_and_seed.sql` for a fresh project).
3. Copy two values from Project Settings -> API: the project URL and the `service_role` secret key.
   The secret key goes only into Render, never into the web app or GitHub.

## 2. API (Render)

Create a Blueprint from the repository (`render.yaml`), or a Web Service with root directory `apps/api`.

| Setting | Value |
| ------- | ----- |
| Build command | `npm install --include=dev && npm run build` |
| Start command | `npm start` |
| Health check | `/health` |

Environment variables:

| Name | Value |
| ---- | ----- |
| `SUPABASE_URL` | project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role secret |
| `JWT_SECRET` | long random string (Render can generate it) |
| `CORS_ORIGINS` | the web app URL(s), comma separated, no trailing slash |

Check `https://<service>.onrender.com/health` returns `{"status":"ok"}`.
On the free plan the service sleeps when idle; the first request takes 30-50 seconds.

## 3. Web (Vercel)

| Setting | Value |
| ------- | ----- |
| Root directory | `apps/web` |
| Framework preset | Vite |
| Build command | `npm run build` |
| Output directory | `dist` |
| Environment variable | `VITE_API_URL` = the Render URL |

Set the production branch (for example `qa` for testing). Every push redeploys automatically.
After the first deploy, add the Vercel URL to `CORS_ORIGINS` on Render and redeploy the API.

## 4. Lock the database

Once login and a full flow work through the API, run
`database/migrations/20261023000007_lock_down_for_api_server.sql`.
From then on the browser has no database access at all. Rollback steps are inside that file.

## Day-to-day

- Code change: `git push` to the connected branch; Vercel and Render redeploy themselves.
- Database change: add a new numbered migration and run it in the Supabase SQL editor.
- Environment variable change: update it in Render / Vercel, then redeploy.

## Before real users

- Use a separate production Supabase project, with backups enabled.
- Replace the demo users with real ones (Admin can create users; passwords are bcrypt hashed).
- Use a paid Render instance so the API does not sleep.
