> **Stale reference (written Jul 2026).** Parts of this file no longer match the code. Read `SYSTEM.md` and `AGENTS.md` at the repo root first; where they disagree, the code wins, then `SYSTEM.md`.

# Admin Portal — Environment Variables

## Backend (`backend/.env`)

| Variable | Purpose | Required | Default | Production recommendation |
|---|---|---|---|---|
| `PORT` | API port | No | `4100` | Set explicitly / behind proxy |
| `NODE_ENV` | Environment | No | `development` | `production` |
| `FRONTEND_ORIGIN` | CORS allowlist (Admin Next.js) | No | `http://localhost:3100` | Exact SPA origin |
| `MONGODB_URI` | Shared Atlas connection string | **Yes** (to connect) | *(empty)* | Least-privilege user, TLS |
| `MONGODB_DB_NAME` | Database name | No | `parul_internship_system` | Keep shared name |
| `JWT_ACCESS_SECRET` | Access token secret | **Yes — won't boot without it** | *(none — no fallback)* | Long random |
| `JWT_REFRESH_SECRET` | Refresh token secret | **Yes — won't boot without it** | *(none — no fallback)* | Long random, distinct |
| `ACCESS_TOKEN_TTL` / `REFRESH_TOKEN_TTL` | Token lifetimes | No | `15m` / `7d` | keep |
| `BCRYPT_ROUNDS` | Hash cost | No | `12` | `12`+ |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` / `SEED_ADMIN_NAME` | Super-admin seed (`npm run seed:mongo`) | No | `admin@icmp.local` / `ChangeMe@123` | Change immediately |
| `SMTP_HOST/PORT/USER/PASS`, `EMAIL_FROM` | Email provider | No | Ethereal test inbox | Real SMTP |

> As of this phase the JWT secrets are **required with no dev fallback** (parity
> with the other three portals) — the server fails fast if they are missing.

## Frontend (`frontend/.env`)

Next.js is same-origin (rewrites `/api/*` to the backend), so no cross-origin API
base is needed; configure the rewrite target/port via Next config/env as deployed.
