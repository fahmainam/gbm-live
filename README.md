# GBM LIVE

Corporate broadcasting and digital signage platform for GBM Qatar: a control dashboard, scheduled
announcements with motion-graphic intros, breaking-news overrides, and a TV player for office screens.

## Status

| Part | State |
| --- | --- |
| `apps/prototype` | Approved design prototype (dashboard direction **B · Broadcast Dark**, broadcast look chosen **per screen**). Browser-only, demo data. |
| `worker/index.js` | Cloudflare Worker + one Durable Object (free plan). Accounts with salted PBKDF2 password hashes, HttpOnly session cookies, 15-minute lockout after 5 wrong passwords, role checks on every change, publishing, signed-in TVs, uploaded media (login required). |
| Sign-in and roles | Username and password. The first Super Admin is created with the `ADMIN_SETUP_CODE` secret; Super Admins create every other account with a one-time password. Roles: Super Admin, Broadcast Admin, HR Admin (New Joiner and Birthday only), Viewer; permissions can be widened per role. Without the server (plain files or a preview) the prototype falls back to passwordless demo accounts. |
| Publishing | TVs play the **published** copy of their timeline. Publish per timeline (Broadcast Admin, Super Admin) or Publish all (Super Admin). Breaking news goes to TVs at once. |
| TVs | A TV opens `/player`, signs in with a TV account (Viewer role with assigned timelines), and appears in Screen Management by name and location. |
| `packages/engine` | Scheduling and priority engine in TypeScript, with tests. |
| `db/schema.prisma` | PostgreSQL schema for Phase 3. Not migrated against a database yet. |
| `apps/api`, `apps/web`, `apps/tv` | Next steps (NestJS API, Next.js dashboard, Android TV player). |

## Run

```bash
npm test             # engine tests (Node 22.18+)
npm run prototype    # serves the prototype on http://localhost:8080
```

With the server (accounts, publishing, TV sign-in), run the Worker locally:

```bash
echo "ADMIN_SETUP_CODE=pick-a-long-code" > .dev.vars   # never commit this file
npx wrangler dev                                       # http://localhost:8787
```

On Cloudflare, add `ADMIN_SETUP_CODE` under the Worker's Settings → Variables and Secrets (type Secret).

## Rules carried from the brief

- New announcements are **internal** by default; nothing internal is exposed on a public link.
- Government information is never broadcast until a person verifies the source.
- No GBM statistics, awards, customers or partners are invented; demo content is labelled.
- Default timezone is Asia/Qatar.
- No credentials in the repo: copy `.env.example` to `.env` locally.
- Paid services and production infrastructure need GBM's approval before they are switched on.
