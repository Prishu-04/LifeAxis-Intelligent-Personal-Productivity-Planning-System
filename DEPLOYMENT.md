# LifeAxis — Deployment, Operations & Release Runbook

## Phase 06 operator gate

Leave `APP_SYNC_ENABLED=false` for local-only, production and untrusted previews. Use separate approved staging and production projects, credentials and origins. Never copy production data into tests. After approval, back up staging, apply `supabase/migrations/202701020001_sync.sql` as a migration administrator, and create a dedicated `lifeaxis_app` LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS with membership only in `lifeaxis_sync`. Keep `lifeaxis` outside PostgREST exposed schemas. Set server-only `SYNC_DATABASE_URL` with this login and verified TLS. Never use a privileged database login or service role for the app.

Set `NEXT_PUBLIC_APP_URL` to the exact HTTPS origin without a trailing slash, `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to that environment’s public settings. Configure the Supabase magic-link email template to include `{{ .Token }}` for existing verified users. Enable the flag only in the approved environment. Confirm email delivery, rate limits, cookie refresh, RLS and recovery with synthetic users before requesting production approval. Disable the flag to halt transfers. Retain database history and browser storage through rollback. Older builds cannot open Dexie v7 directly, so keep a compatible recovery build and private JSON backups.

Version 1.1 | [Existing Vercel production site](https://life-axis-intelligent-personal-prod.vercel.app/) | Related: ARCHITECTURE.md, SECURITY.md, TESTING.md

The [v2 baseline report](docs/phase-reports/phase-01.md) records the verified production revision. This runbook also describes future cloud and release procedures. Hosting alone provides no backup or sync of local workspaces.

## 1. Deployment strategy — Vercel

**Decision:** LifeAxis (repository: life-axis) will use Vercel for the production Next.js application, including its responsive PWA, static assets and App Router Route Handlers. GitHub is the source of truth; Vercel owns application builds and HTTPS deployments. No separate frontend or backend hosting provider is required.

Hosting is independent from data synchronization:

- **Default release:** Vercel-hosted, local-first PWA. Dexie/IndexedDB on the user's device remains the source of truth; no Supabase account, database, AI or OAuth required. Offline shell is available after a successful first load and service-worker installation; test actual devices. Hosting is not a backup of personal records.
- **Optional cloud-enabled release:** Same Vercel application, with Supabase Auth/PostgreSQL for explicitly enabled sync. Next.js Route Handlers provide the authenticated API, optional AI/integrations and user-scoped RPC calls. Do not provision Supabase or upload personal data merely because Vercel is selected.
- **Local development/recovery:** Run the same Next.js application on localhost for development, testing and recovery. Local-only use remains possible without a hosted account.

| Responsibility | Service / implementation |
|---|---|
| Source code and review | GitHub repository life-axis, reviewed PRs and release tags |
| Continuous integration | GitHub Actions, checks before merging |
| Hosting and builds | Vercel, native Next.js framework preset |
| API/server logic | Next.js route handlers deployed as Vercel Functions |
| Local data | Browser IndexedDB / Dexie; same-origin storage |
| Optional remote data/auth | Separate staging and production Supabase projects |
| Optional AI / integrations | Server-side provider calls from approved Vercel Functions |
| Backup and restore | Versioned JSON exports; optional approved remote backup |

### 1.1 Deployment flow

~~~text
Developer / local tests
        |
        v
GitHub feature branch + pull request
        |
        +------> GitHub Actions: test, security, build gates
        |
        +------> Vercel Preview: synthetic data + smoke tests
                       |
              Owner review and release approval
                       |
          Merge to protected main / approved commit
                       |
                       v
            Vercel Production (HTTPS)
                |                 |
           Browser PWA     Optional API functions
           IndexedDB             |
                           Optional Supabase /
                           approved AI providers
~~~

Recommend evaluating Vercel Hobby for personal, non-commercial use before upgrading; check plan terms and quotas at implementation. Do not enable paid features, domains, provider plans or usage charges without approval. Verify compatible stable Node/pnpm/Next.js versions in Phase 00, runtime and deployment limits in Phase 11, and accounts, costs, domain and data scope in Phase 12. No deployment or personal-data publication is authorized merely by this document.

## 2. Environments and branch strategy

| Environment | Application | Database / auth | Data and access |
|---|---|---|---|
| Development | Localhost / pnpm dev | Dexie; disposable local Supabase if testing sync | Synthetic fixtures |
| CI/test | GitHub Actions temporary build + Playwright | Isolated browser profiles and disposable local DB/auth | Synthetic only |
| Preview (staging) | Vercel Preview deployments for feature branches/PRs; reviewed staging alias if needed | Separate staging Supabase only if enabled | Synthetic data; access-protected |
| Production | Vercel Production from protected main; stable HTTPS origin | Separate production Supabase only if enabled | Personal data only after approved import/scope |

Use Vercel's standard Preview environment for staging without requiring a paid custom environment; if a stable testing hostname is needed, configure an approved staging branch alias or separate staging project and verify protection. The first Vercel deployment can use production settings even if triggered from another branch: initial provisioning is an approved operation, with optional integrations disabled and no personal data. Never treat an unverified first deploy as private.

- Protect main with required GitHub Actions checks where supported by the account/repository plan; use explicit manual merge gates if not supported. No unreviewed pushes to the production branch.
- PRs get preview deployments after initial setup; preview tests and CI must pass before merging. Automatic deployments on main mean merging is the production release action: do not merge until the owner approves.
- Keep the production workspace origin stable. Preview URLs are separate browser origins, not shared production workspaces. Retain only synthetic preview/test data.
- Do not point preview branches at production DB, use production OAuth secrets in preview, or run production migrations in the build command or ordinary PR workflow.
- Prefer the same reviewed source commit/tree. A merge may generate a different SHA; the production build uses production-scoped env and must pass post-deploy checks. Record actual commit and deployment ID rather than claiming an identical artifact.

## 3. Configuration inventory

Provide placeholder-only .env.example; actual secrets in ignored .env.local (development) or **Vercel Project Settings → Environment Variables**. Select Development, Preview or Production independently. Use different optional Supabase projects, credentials and OAuth callbacks across environments. Public variables never contain secrets. Variables prefixed with NEXT_PUBLIC_ may be embedded into the browser build; changes require a new deployment. Verify server feature flags on relevant routes; do not expose secrets via health checks.

| Variable | Scope | Required when |
|---|---|---|
| NEXT_PUBLIC_APP_URL | public canonical HTTPS origin | hosted deployment |
| NEXT_PUBLIC_SUPABASE_URL | public | cloud auth/sync enabled |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | public (RLS-protected) | cloud enabled |
| APP_ALLOWED_ORIGINS | server | hosted state-changing routes |
| APP_SYNC_ENABLED | server flag; false by default | optional cloud |
| APP_AI_ENABLED | server flag; false by default | optional AI |
| OPENAI_API_KEY | server secret | AI enabled after approval |
| OPENAI_MODEL | server config | AI enabled, selected available model |
| AI_MAX_REQUEST_TOKENS / AI_DAILY_REQUEST_LIMIT | server limits | AI enabled |
| APP_INTEGRATIONS_ENABLED | server flag; false by default | optional OAuth |
| GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET | server config/secret | Google Calendar enabled |
| GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET | server config/secret | GitHub enabled |
| TOKEN_ENCRYPTION_KEY | server secret, managed/rotated | OAuth token encryption enabled |
| DATABASE_URL / migration credentials | restricted CLI/CI secret | reviewed migrations only, never normal browser/client |

### 3.1 Vercel environment configuration

For the first local-first release, configure only the approved app origin and allowed origin(s); leave optional credentials unset and explicitly set APP_SYNC_ENABLED=false, APP_AI_ENABLED=false and APP_INTEGRATIONS_ENABLED=false. Parse string flags explicitly (the string "false" must not be treated as true).

Set production origin to the verified canonical Vercel or custom domain. For protected preview branches, use a known staging origin or validate the request against explicitly approved Vercel preview origins; never use an unrestricted wildcard or trust arbitrary forwarded Host values. Prefer same-origin relative API URLs. Keep OAuth off on ephemeral review previews if an exact callback cannot be maintained. For staging auth tests use a stable approved origin and exact callback URIs. Redeploy affected environment after changing variables or flags; verify new deployment and ensure old deployments cannot use revoked privileges.

Use supported naming for current Supabase SDK (public anon/publishable key), no service-role token in ordinary CRUD. If privileged one-time administrative migration is necessary, isolate credentials to manual migration job; never include in web deployment environment. Local build with all optional vars unset must pass; disabled endpoints fail closed with clear feature-disabled message.

## 4. Local development and pre-deployment tests

Commands assume Phase 00 scaffold and scripts exist. Do not run against unknown directory or production.

~~~bash
# Clone the authorized life-axis repository / place the project docs at root.
# Use pinned Node and pnpm versions from package.json.
pnpm install --frozen-lockfile
cp .env.example .env.local
# Leave optional cloud / AI / integrations unset and disabled.
pnpm dev
~~~

Open documented localhost URL. For production-like local test:
~~~bash
pnpm lint
pnpm typecheck
pnpm test
pnpm check:contracts
pnpm test:e2e
pnpm build
pnpm start
~~~
Perform installability check on secure localhost/HTTPS as supported: manifest name/short name/icons (original), start URL and scope, theme/background colors, registered service worker, offline shell after first load, refresh and update behavior. Cache versioned static assets only; no credential responses. Browser storage not guaranteed permanent; make JSON export. If CLI commands unavailable, install approved stable tooling per official guides; report missing steps.

## 5. Optional database and authentication setup

Only after Phase 08 and permission. Use disposable local Supabase for testing; verify current CLI commands before running. Typical local flow: supabase init (only if not already configured), supabase start, apply/test migrations on disposable local DB using documented CLI, pnpm test:db. Never reset shared/staging/prod database. Inspect schema constraints, RLS for all user tables, auth policy, restricted RPC grants and tenant negative tests. Production data never used in CI.

For staging then production:
1. User confirms authorized provider accounts/projects and cost/region. Create distinct projects only with consent; choose region based on latency/data preference and current availability.
2. Configure Auth allowed site URL/redirects for the exact approved Vercel staging and production HTTPS origins; no wildcard production redirects; auth flow user-approved, RLS policies enabled before access. Confirm public/publishable key only in client.
3. Review migration diff, SQL, lock/size effects, backup and rollback. Prefer additive expand/backfill/contract with compatibility window. Run migrations against staging first, verify migration history, RLS and contract tests.
4. Before production migration, take and verify provider backup/export; user confirms any risk of destructive operation. Apply reviewed versioned migrations (e.g. provider CLI's supported migration push with explicit target, dry-run where available). Verify schema/version/indexes/policies and test with two synthetic accounts.
5. Seed only required generic defaults through onboarding, never real personal plan or default production sample data. Disable test access credentials.

## 6. Vercel deployment procedure (Phase 12)

**Preconditions:** Phase 11 passed; user approved Vercel account/project, GitHub access, hosting plan, domain and release. Ensure .gitignore excludes .env.local, real env files, .vercel/, private exports, database dumps and real personal fixtures. Allow placeholder-only .env.example. No actual planner schedule should be committed or baked into the build.

### 6.1 GitHub → Vercel dashboard (recommended)

1. Push only reviewed project code and documentation to the authorized GitHub repository life-axis. Configure CI checks and confirm production branch main.
2. In the authorized Vercel dashboard, choose **Add New → Project**, import the GitHub repository, grant access only to the selected repository and confirm the intended account/team. Choose the personal/non-commercial Hobby plan only if eligible. Confirm limits and costs before using paid features.
3. Configure the project using the table below. Review protection, environment variables and first-deploy behavior before initiating a build.
4. Initial deployment is a local-first shell with optional providers off and no personal records. If it creates a production deployment, verify actual access and URL; do not assume an initial feature-branch deployment is a preview.
5. Continue feature work on PR branches. After the project is linked, Vercel creates preview deployments; check the preview URL, build logs and synthetic smoke tests. Require CI and preview QA approval before merging to main.
6. After owner approval, merge the approved PR, triggering the production build. For optional cloud releases, finish reviewed staging and production migration steps in Section 5 first and confirm schema compatibility with current and new app versions. Review the exact production deployment and run safe smoke tests before importing personal data.
7. Copy the actual verified production URL from the dashboard. Use it as the canonical app origin for PWA installation, auth redirects and allowed origins. If a custom domain is desired, connect it only after owner approval, verify DNS/HTTPS, update env/callbacks and redeploy, and plan local export/import before changing origins. Do not claim an unverified domain exists.

### 6.2 Recommended project settings

| Vercel setting | Value |
|---|---|
| Project name | life-axis (subject to availability) |
| Framework preset | Next.js |
| Root directory | . (current repository root) |
| Node.js version | Compatible stable version pinned in package.json; choose supported matching Vercel version in Phase 00/11 |
| Package manager | pnpm pinned with packageManager and committed pnpm-lock.yaml |
| Install command | Auto-detect pnpm lockfile, or explicitly pnpm install --frozen-lockfile |
| Build command | pnpm build (scaffold script runs next build) |
| Output directory | Next.js framework default; leave override unset |
| Production branch | main |
| Preview environment | Non-production branches / PRs, separate env and protected access |
| Production environment | Canonical Vercel-assigned HTTPS URL or approved custom domain |
| Optional API runtime | Node.js for server features needing Node-compatible libraries; verify each route/runtime |
| Function region | Select supported region close to optional Supabase database; verify latency, availability and data requirements |
| Deployment Protection | Verify Standard Protection for previews; assess production-specific protection and plan eligibility separately |

Keep Next.js native configuration; do not set output: export or override output to dist/out because Vercel must support optional server routes. A vercel.json file is not mandatory; add minimal checked-in configuration only if an actual documented requirement warrants it. Keep deployment builds and database migrations separate.

### 6.3 Optional CLI workflow

Dashboard + GitHub remains the default release path. For an already provisioned project, use an approved pinned Vercel CLI from the repository root. Commands below are future operational instructions, not executed:

~~~bash
# Install/login with approved Vercel CLI version.
vercel login
vercel link
# Confirm exact team/project; keep .vercel/ ignored.
# Pull DEVELOPMENT variables only; do not overwrite unbacked local env.
vercel env pull .env.local
pnpm build
vercel deploy
# After first-deploy setup, this is a Preview deployment.
# Inspect URL, CI/QA results, access and logs; obtain release approval.
# Preferred production release: reviewed merge to main.
# Manual fallback only if explicitly approved and checkout is clean/tested:
# vercel deploy --prod
~~~

Never use CLI production deployment to bypass branch/CI approval. Do not use temporary anonymous deploys or copy sensitive env into CI logs. Pin CLI version if automated.

### 6.4 Runtime, privacy and cost controls

- Next.js UI and static assets are served by Vercel; route handlers execute on demand. Keep functions stateless, bounded by current plan/time/memory/payload limits; no durable local files, background daemon, in-memory job queue or assumptions of long-lived execution. Durable state belongs in IndexedDB or optional Supabase. Sync uses bounded idempotent batches and retries; core scheduling/analytics run locally. Avoid unnecessary cron/paid add-ons.
- Verify preview access is restricted with Deployment Protection. Standard Protection excludes production domains; a private GitHub repository or a protected preview is **not** an app-authentication mechanism. The production shell may be public only if the owner permits it; contain no personal data, and enforce authorization/RLS on every cloud operation. If the owner needs the entire production experience private, first verify a supported access gate on every serving origin or implement a reviewed app-level gate; do not launch until verified.
- Avoid blocking PWA installation/update or same-origin API calls with incorrect protection or cross-origin configuration. Test protected staging as an authorized user. Cache only offline shell/static assets, never private API responses or auth pages. Place CSP/security headers in Next.js config/middleware as designed; verify Cache-Control: no-store on sensitive responses.
- Optional cloud features must fail closed when not configured; no default network sync or AI calls. Never expose encryption keys, OAuth secrets, OpenAI keys, migration credentials or Supabase service-role keys to the bundle.
- Observe plan limits, function invocations, build usage, bandwidth, errors and optional provider quotas. Start with approved personal plan, not a paid plan by default. Do not promise unlimited usage or zero cost. No telemetry/analytics capturing personal behavior without opt-in; inspect sanitized platform logs.

### 6.5 Preview and production smoke checks

| Check | Required evidence |
|---|---|
| Deployment identity | Verified project/account, environment, commit SHA, deployment ID and canonical URL |
| Core shell | Today, navigation, mobile responsive UI, static assets, HTTPS |
| Data and offline | Synthetic task create/update/delete, refresh persistence, offline reload after setup, export/restore, service worker update |
| Security | CSP/headers, no sensitive build data or cached private responses, exact origin enforcement; preview access test |
| Optional cloud | Auth/RLS and isolated synthetic accounts, push/pull/conflict handling if sync enabled; otherwise fail closed |
| Optional providers | Disabled paths behave clearly; authorized bounded server-only routes if enabled |
| Quality and cost | Build logs, sanitized function errors, tested rollback target, checked quota/plan and approved release |

Record results and limitations in IST; never publish personal-data screenshots or invent an active URL. If access/approval is unavailable, stop and provide manual actions.

## 7. Release checklist

- [ ] Current docs and ADR consistent, phase gates passed; optional modules disabled or clearly documented if not configured.
- [ ] Fresh reproducible install, lint, typecheck, contracts, tests/e2e/build, DB tests for cloud.
- [ ] Manual desktop/mobile UI and a11y; screenshots using synthetic only.
- [ ] Security gate: RLS/RPC cross-account, no service secret in frontend, XSS/CSRF, rate/size, privacy consent, no cache leak, dependency/secret/license checks.
- [ ] Backup/restore drill; test Dexie version migration and cloud schema compatibility; preserve unsynced outbox.
- [ ] Vercel Preview/Production variables separated; credentials scoped/rotated, exact HTTPS origins/callbacks; no private seed or default paid provider use.
- [ ] Vercel project, Next.js preset, root, lockfile, runtime and main branch reviewed; preview protection verified and production access approved.
- [ ] First-deployment behavior checked; GitHub required/manual gates and Vercel automatic production deployment understood before merging.
- [ ] User approved hosting/access/cost and data upload scope; no public sharing of private planner.
- [ ] Rollback plan and known safe commit; staging smoke passes.
- [ ] Production-safe smoke tests executed and recorded; status verified; user given usage/export recovery instructions.

## 8. Post-release personal onboarding

1. Open approved app, choose local workspace/name, timezone, theme, week start, availability/protected rest; no inferred real data.
2. Supply current authorized study HTML/checklists and timetable (read actual files; safe parser). Preview source checksums, counts, date ranges, duplicate mappings and errors; approve selected records. Import tasks/roadmaps separately from time blocks and existing progress; preserve mastery evidence only when explicitly supplied. Verify dates, exam blackouts, recurring classes and workout preferences.
3. Review workload feasibility, adjust priority/domain mode and estimates. Make top three and propose week; protected commitments cannot move without direct edit.
4. Optional sync: sign in after approval, review scope/size and journal/finance exclusions, upload selected local records, verify account separation and backup/export. Connect AI/calendar/GitHub only individually approved; leave unconfigured features hidden.
5. Save local export to chosen protected location, test restore into separate workspace, configure regular review manually or automation only on explicit request.

## 9. Vercel rollback and recovery

1. Stop further releases. If sync or a provider is causing harm, disable its server feature flag and deploy the change in the affected Vercel environment; revoke compromised credentials and verify older deployments cannot use them. Preserve pending records; never clear browser storage or cache blindly.
2. Identify last known-safe **production** deployment ID, source commit and configuration from Vercel and release notes. Check current Supabase/Dexie schema compatibility, service worker versions and deployment retention; app rollback does not restore the database, browser data or newer env settings.
3. If compatible, use Vercel Deployments dashboard Instant Rollback on an eligible previous production deployment, or redeploy the known-safe reviewed commit with correct environment settings. CLI vercel rollback may be used only with approval and an eligible target; plan limitations apply. Record actual target deployment and URL. Revert/fix the GitHub production branch through approved workflow so later builds do not reintroduce regression.
4. If schema/data incompatible, prefer tested fix-forward migration. Irreversible DB restore may lose later changes: require verified backup, explicit approval and rehearsal in a separate environment. Never apply destructive down migrations automatically. Vercel rollback does not restore Supabase or IndexedDB.
5. Account for service-worker versioned caches, update prompt and previous client compatibility. Do not open newer saved data with unsupported older schema; offer recovery/export instead. Reconcile outbox safely.
6. Repeat production-safe smoke tests, confirm access/headers/HTTPS, record incident timeline and follow SECURITY.md. If no eligible deployment is retained, rebuild reviewed safe source with verified current config or fix forward.

## 10. Maintenance and monitoring

Daily/user: capture tasks, review schedule and energy, back up before large imports. Weekly: review planned vs actual/mastery, pending deadlines, unresolved sync conflicts; export JSON regularly to protected storage. Monthly: verify restore, inspect dependency/security updates, Vercel build/function and bandwidth usage, deployment retention/rollback eligibility, optional provider costs/quotas, migration/retention, expired OAuth. Log only request_id, route/status, latency, aggregate counts; no journal/financial/AI prompts/tokens. Alert on error/timeout/queue backlog and failed backups (provider capability checked); private app no telemetry unless opted in. Review against actual device performance and user feedback, not artificial productivity scores. App upgrade: test prior schema + pending outbox, announce changes, repeat staging QA, deploy only approved. Keep release notes/ADR, test evidence, rollback reference and runbook current.

## 11. Incident/status report template

Release/commit: ___; Vercel project and deployment ID: ___; environment/access scope: ___; verified URL (if applicable): ___; prior safe production deployment: ___; migration version: ___; optional enabled providers: ___; tests/backup evidence: ___; data import/consent state: ___; known issues and rollback steps: ___; operational cost/limits verified: ___.

## 12. Official Vercel references

Reviewed on 29 December 2026; re-check documentation and plan capabilities before Phase 11/12 rather than treating limits or menu labels as frozen.

- [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs)
- [Vercel for GitHub](https://vercel.com/docs/git/vercel-for-github) and [Git deployment/production branch](https://vercel.com/docs/git)
- [Deployments (including first deployment)](https://vercel.com/docs/deployments) and [Environments](https://vercel.com/docs/deployments/environments)
- [Environment variables](https://vercel.com/docs/environment-variables)
- [Project settings](https://vercel.com/docs/project-configuration/project-settings)
- [Deployment Protection](https://vercel.com/docs/deployment-protection)
- [Vercel Functions limits](https://vercel.com/docs/functions/limitations) and [regions](https://vercel.com/docs/functions/configuring-functions/region)
- [Hobby plan](https://vercel.com/docs/plans/hobby) and [Terms of Service](https://vercel.com/legal/terms)
- [CLI deploy workflow](https://vercel.com/docs/projects/deploy-from-cli)
- [Instant Rollback](https://vercel.com/docs/instant-rollback) and [CLI rollback](https://vercel.com/docs/cli/rollback)

This is the Vercel-specific proposed runbook. No Vercel project, GitHub connection, live deployment, domain, cloud database, personal import or AI/OAuth connection has been created or configured by this documentation update.
