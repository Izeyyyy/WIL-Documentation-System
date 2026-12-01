# Wildcats Innovation Labs Office — Document Management and Automated Reporting System

A web app that registers, codes, classifies, searches and reports on the files in the WIL Office's
Google Workspace Shared Drive, and generates standardized reports from Google Docs templates.
Google Drive stays the file store; Supabase holds the metadata only.

Status and requirement traceability: [`docs/progress.md`](docs/progress.md).
Design decisions and differences from the SDD: [`docs/decisions.md`](docs/decisions.md).

## Stack

- Next.js 16 (App Router, `src/proxy.ts`) and React 19; UI modules in `src/modules` styled with CSS modules
- Supabase: PostgreSQL with RLS, Auth (Google), Vault, pg_cron + pg_net, Edge Functions (Deno)
- Google Drive and Docs REST APIs through a small fetch-based client (`supabase/functions/_shared/google.ts`)

## Layout

| Path | What |
|---|---|
| `src/app/api/**/route.ts` | API routes; each calls `requireRole` / `requireActiveProfile` |
| `src/lib/services`, `src/lib/repositories` | Business logic and data access |
| `src/modules/**` | UI screens (client-side page switcher in `src/app/page.tsx`) |
| `supabase/migrations` | The whole schema: tables, RLS, triggers, RPCs, seed data |
| `supabase/functions/_shared` | Google client and sync engine shared by the Edge Function and the Next server |
| `supabase/functions/sync-drive` | Edge Function run by pg_cron and Sync Now |
| `supabase/tests` | pgTAP tests and the code-uniqueness concurrency test |
| `tests/*.test.ts` | Node test-runner unit tests (CI) |
| `e2e/` | Playwright smoke tests per role (local, real backend) |
| `scripts/` | Development helpers (sessions, sample template, Drive checks) |

## Environment variables

Copy `.env.example` to `.env.local` and fill in:

| Variable | Where it comes from |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → API Keys → publishable key |
| `SUPABASE_SECRET_KEY` | Supabase → API Keys → secret key (`sb_secret_…`). Server only |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | Google Cloud → APIs & Services → Credentials (Web OAuth client). Redirect URI: `<site>/api/google/callback`. Drive API and Docs API enabled |
| `NEXT_PUBLIC_SITE_URL` | Base URL of the app, e.g. `http://localhost:3000` |
| `ALLOWED_EMAIL_DOMAIN` | Email domain allowed to sign in (`gmail.com` in development, the university domain in production) |
| `BOOTSTRAP_ADMIN_EMAIL` | Becomes the first Administrator on first sign-in while no Administrator exists |

The Supabase Auth Google provider (Authentication → Providers → Google) must be enabled with the
app's URL in the redirect allow-list.

## First-time setup

```bash
npm ci
supabase link --project-ref <project-ref>
supabase db push                                   # apply supabase/migrations
supabase secrets set GOOGLE_OAUTH_CLIENT_ID=... GOOGLE_OAUTH_CLIENT_SECRET=...
supabase functions deploy sync-drive               # verify_jwt is off in supabase/config.jsonc
```

Then store the scheduler's invoke URL and key in Vault (once; the 5-minute pg_cron job reads them):

```bash
node --env-file=.env.local -e '
const {createClient}=require("@supabase/supabase-js");
createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SECRET_KEY)
  .rpc("set_sync_invoke_secrets",{p_url:process.env.NEXT_PUBLIC_SUPABASE_URL+"/functions/v1/sync-drive",p_key:process.env.SUPABASE_SECRET_KEY})
  .then(r=>console.log(r.error??"ok"))'
```

In the app: sign in as `BOOTSTRAP_ADMIN_EMAIL`, open **Drive Connection**, connect Google, enter the
Shared Drive (or, in development, a folder) and **Save and scan**. Add users under **Users and Roles**.

## Run

```bash
npm run dev            # http://localhost:3000
npm run build && npm start
```

## Test

```bash
npm run lint
npm test                               # unit tests (also run in CI)
supabase db start && supabase test db  # pgTAP: integrity rules and RLS per role (Docker)
supabase/tests/code-concurrency.sh     # 500 parallel codes must all be unique
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f supabase/perf/seed-and-measure.sql   # search at 5,000 docs
npm run build && npx next start -p 3001 & npm run test:e2e   # Playwright smoke tests per role
```

Development helpers (need `.env.local`; never point them at production):

- `node --env-file=.env.local scripts/dev-session.mjs <email> <admin|staff|viewer>` prints a session cookie for API checks.
- `node --env-file=.env.local --experimental-transform-types scripts/check-app-properties.mts` reads document codes back from Drive.
- `scripts/create-sample-template.mts`, `scripts/show-doc-text.mts`: sample report template and Doc text dump.

## Deploy

- App: Vercel (free tier). Set the environment variables above in the Vercel project, and add the
  production URL to the Supabase Auth redirect list and to the Google OAuth client's redirect URIs.
- Database and sync: `supabase db push` and `supabase functions deploy sync-drive` against the
  production project, then the Vault step above.
- Production needs a Google Workspace **Internal** OAuth app approved by the university Workspace
  administrator, and a connecting account that is a member of the office Shared Drive.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md). CI runs lint, unit tests and the build on every pull request.
