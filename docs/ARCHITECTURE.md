# Architecture

```
Browser (apps/web, hosted on Vercel)
        |  HTTPS, JWT in the Authorization header
        v
API server (apps/api, hosted on Render)      holds the only database key
        |  service_role key
        v
Supabase PostgreSQL (database/)              stock rules run inside database functions
```

## Repository layout

```
apps/
  web/              React 19 + TypeScript + Vite + Tailwind
    src/features/     one folder per module (batches, dispatch, customers, ...)
    src/components/   shared UI (ui/, layout/, auth/)
    src/context/      app state and business rules (ErpContext, AuthContext, ToastContext)
    src/services/api/ one data-access file per entity
    src/lib/          domain formulas, permissions, storage, database + API clients
    src/types/        shared TypeScript types
    src/__tests__/    BRD flow, rules, database wiring and UI smoke tests (vitest)
  api/              Node.js + Express + TypeScript
    src/routes/       auth, users, db (query + rpc gateway)
    src/permissions.ts  role tables: who may write which table / call which function
    src/queryRules.ts   pure access decisions (unit tested)
    src/__tests__/    node:test unit tests
database/           SQL migrations and full-schema snapshots
docs/               this folder
.github/workflows/  CI
render.yaml         Render blueprint for apps/api
```

## How a request flows

1. The user signs in: `POST /auth/login` returns a JWT (12 h) carrying id, name, role.
2. The web app keeps using its normal data calls (`src/services/api/*`). `src/lib/apiClient.ts` sends each
   one to `POST /db/query` or `POST /db/rpc`.
3. The server verifies the token, checks the role against `permissions.ts`, then runs the query with
   the secret key. The name and role stored in audit logs always come from the token.
4. Stock-affecting actions (receipt approval, issue, production, dispatch, waste, cancellation) run as
   single database functions so they either fully happen or not at all.

## Modes

| `.env` of apps/web | Behaviour |
| ------------------ | --------- |
| `VITE_API_URL` set | Browser talks only to the API server (production way) |
| Supabase keys set  | Direct mode: browser talks to Supabase with the public key (local demos only) |
| nothing set        | Local mode: browser storage with demo data |

## Where business rules live

- Formulas (scaling, wastage, grade stock, pending qty): `apps/web/src/lib/domainServices.ts`
- Workflow rules and validations: `apps/web/src/context/ErpContext.tsx`
- Role matrix in the UI: `apps/web/src/lib/permissions.ts` (mirrored on the server in `apps/api/src/permissions.ts`)
- Atomic stock changes: `database/migrations/*` functions

Known limitation: workflow validations still run in the browser; the server enforces who may write what.
