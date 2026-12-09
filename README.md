# Jay Polymers ERP

ERP for Jay Polymers, built to the Vernoxy business flow documents VM-036
(Raw Material, Grade & Recipe; Customer, Enquiry, Sales Order, Batch, Grade Stock, Waste and Dispatch).

The Supplier Management module (BRD Doc 2, Chapter 2) is intentionally out of scope: supplier is a
free-text field on receipts and `defaultSupplier` on raw materials.

## Repository layout

```
apps/
  web/        React 19 + TypeScript + Vite + Tailwind (the ERP screens)
  api/        Node.js + Express + TypeScript (login, role checks, database gateway)
database/     SQL migrations and full-schema snapshots
docs/         architecture, deployment, roles and permissions
.github/      CI (lint, test, build for both apps)
render.yaml   Render blueprint for apps/api
```

```
Browser (Vercel)  ->  API server (Render)  ->  Supabase database
   no database key       holds the secret key     not reachable from the browser
```

## Quick start

Requires Node.js 20 or newer.

```bash
npm run install:all                 # installs apps/web and apps/api

# API server
cp apps/api/.env.example apps/api/.env      # fill SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, JWT_SECRET, CORS_ORIGINS
npm run dev:api                     # http://localhost:4000

# Web app
cp apps/web/.env.example apps/web/.env      # set VITE_API_URL=http://localhost:4000
npm run dev:web                     # http://localhost:5173
```

| Command | What it does |
| ------- | ------------ |
| `npm run dev:web` / `dev:api` | Start a dev server |
| `npm run build` | Build both apps |
| `npm run lint` | Lint the web app |
| `npm test` | Run web (36) and API (13) tests |

The web app can also run without the API server: with Supabase keys it talks to Supabase directly
(local demos only, no real access control), and with nothing set it uses browser storage and demo data.
Details in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Documentation

- [Architecture](docs/ARCHITECTURE.md): layers, request flow, where business rules live
- [Deployment](docs/DEPLOYMENT.md): Supabase, Render and Vercel steps, environment variables
- [Roles and permissions](docs/ROLES.md): who can write what, from the BRD role tables
- [Database](database/README.md): migrations and rules for changing the schema

## Known limitations

- Reads are open to every signed-in user (screens are hidden per role in the UI); writes and database
  functions are role-checked on the server.
- Login tokens last 12 hours and carry the role; a role change takes effect at the next login.
- Workflow validations still run in the browser (`apps/web/src/context/ErpContext.tsx`); stock-affecting
  rules run inside database functions.
