# GBM LIVE

Corporate broadcasting and digital signage platform for GBM Qatar: a control dashboard, scheduled
announcements with motion-graphic intros, breaking-news overrides, and a TV player for office screens.

## Status

| Part | State |
| --- | --- |
| `apps/prototype` | Approved design prototype (dashboard direction **B · Broadcast Dark**, broadcast look chosen **per screen**). Browser-only, demo data. |
| Sign-in and roles | Google sign-in (invited emails only, role set in Users & Roles, client ID set by a Super Admin), six passwordless demo accounts for trying roles, role permissions, first-run setup. Microsoft Entra ID can replace Google later. No local passwords. |
| `packages/engine` | Scheduling and priority engine in TypeScript, with tests. |
| `db/schema.prisma` | PostgreSQL schema for Phase 3. Not migrated against a database yet. |
| `apps/api`, `apps/web`, `apps/tv` | Next steps (NestJS API, Next.js dashboard, Android TV player). |

## Run

```bash
npm test             # engine tests (Node 22.18+)
npm run prototype    # serves the prototype on http://localhost:8080
```

## Rules carried from the brief

- New announcements are **internal** by default; nothing internal is exposed on a public link.
- Government information is never broadcast until a person verifies the source.
- No GBM statistics, awards, customers or partners are invented; demo content is labelled.
- Default timezone is Asia/Qatar.
- No credentials in the repo: copy `.env.example` to `.env` locally.
- Paid services and production infrastructure need GBM's approval before they are switched on.
