# Pratyaksh OS 2027 — Deployment, Operations & Release Runbook

Version 1.0 | Proposed runbook, not a live deployment | Related: ARCHITECTURE.md, SECURITY.md, TESTING.md

## 1. Deployment strategy

Support two choices, confirmed before release:
- Local-first private PWA: run production build or private hosted static/app shell; no cloud account, database or AI needed. Data stays in chosen browser profile; offline after first successful load, export backups. Browser install availability and storage persistence differ.
- Optional hosted authenticated version: Next.js on Vercel (or compatible approved host) with Supabase Auth/Postgres for optional sync and server routes; public code/app shell does not mean public data. Restrict preview/production access when possible and keep user records protected. User approves host account, domain, costs, sync scope and provider services. Do not publish real planner without approval.

Use compatible pinned Node/pnpm versions chosen during Phase 00. Verify actual provider docs, plan quotas, runtime, migration and PWA behavior at implementation. Do not promise free forever, unlimited storage, fixed hosting cost or uninterrupted availability. No AI/notification paid service required for P0. No separate Python backend until approved.

## 2. Environments

| Environment | Application | Database / auth | Data |
|---|---|---|---|
| Development | localhost, pnpm dev | Dexie; disposable local Supabase if cloud tested | synthetic fixtures |
| CI/test | temporary build + Playwright | isolated browser profiles and local disposable PG/auth | synthetic only |
| Staging/preview | access-protected preview | separate staging Supabase project/config | synthetic or explicitly authorized redacted data |
| Production | approved HTTPS domain/app | separate production Supabase if enabled | personal data only after approved import/scope |

Do not point preview branches at prod DB or share credentials. Use protected main and release tags. CI runs install, lint, typecheck, contract, tests, build, e2e; DB/RLS tests required when relevant. Preview deployment never auto-seeds actual user data; no production migration on ordinary PR.

## 3. Configuration inventory

Provide placeholder-only .env.example; actual secrets via local ignored .env.local or provider secret manager. Choose names below consistently with env schema/routes; validate at startup/feature use. Public variables never secrets.

| Variable | Scope | Required when |
|---|---|---|
| NEXT_PUBLIC_APP_URL | public origin | hosted deployment |
| NEXT_PUBLIC_SUPABASE_URL | public | cloud auth/sync enabled |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | public (RLS-protected) | cloud enabled |
| APP_ALLOWED_ORIGINS | server | hosted state-changing routes |
| APP_SYNC_ENABLED | server feature flag | optional cloud |
| APP_AI_ENABLED | server feature flag | optional AI |
| OPENAI_API_KEY | server secret | AI enabled after approval |
| OPENAI_MODEL | server config | AI enabled, selected available model |
| AI_MAX_REQUEST_TOKENS / AI_DAILY_REQUEST_LIMIT | server limits | AI enabled |
| APP_INTEGRATIONS_ENABLED | server feature flag | optional OAuth |
| GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET | server config/secret | Google Calendar enabled |
| GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET | server config/secret | GitHub enabled |
| TOKEN_ENCRYPTION_KEY | server secret, managed/rotated | OAuth token encryption enabled |
| DATABASE_URL / migration credentials | restricted CLI/CI secret | reviewed migrations only, never normal browser/client |

Use supported naming for current Supabase SDK (public anon/publishable key), no service-role token in ordinary CRUD. If privileged one-time administrative migration is necessary, isolate credentials to manual migration job; never include in web deployment environment. Local build with all optional vars unset must pass; disabled endpoints fail closed with clear feature-disabled message.

## 4. Local development and preview procedure

Commands assume Phase 00 scaffold and scripts exist. Do not run against unknown directory or production.

~~~bash
# Clone the authorized repository / place the 10 specs at root.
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
2. Configure Auth allowed site URL/redirects exactly; no wildcard production redirects; auth flow user-approved, RLS policies enabled before access. Confirm public/publishable key only in client.
3. Review migration diff, SQL, lock/size effects, backup and rollback. Prefer additive expand/backfill/contract with compatibility window. Run migrations against staging first, verify migration history, RLS and contract tests.
4. Before production migration, take and verify provider backup/export; user confirms any risk of destructive operation. Apply reviewed versioned migrations (e.g. provider CLI's supported migration push with explicit target, dry-run where available). Verify schema/version/indexes/policies and test with two synthetic accounts.
5. Seed only required generic defaults through onboarding, never real personal plan or default production sample data. Disable test access credentials.

## 6. Hosted Next.js release (optional)

Precondition Phase 11 passes, user approves release and account/domain. Link authorized private Git repo or upload approved project via provider workflow. Configure correct root, framework, pinned Node/pnpm, install/build scripts, separate preview/production config and HTTPS. Environment secrets only in provider secret settings; public origin and callbacks match exact domain. Set preview access gate and production private access appropriate to user; app may expose only generic unauthenticated shell, cloud content strictly RLS-protected. No personal static data baked build.

Deploy reviewed commit to staging first. Smoke check home/Today, auth optional, offline, core CRUD, sync (if enabled) with synthetic data; ensure no app fails if AI disabled. Verify HTTPS, security headers/CSP, API no-store, service worker private cache exclusion, asset loading; monitor errors/perf. Promote exact tested commit after backup and migration compatibility; record commit/deployment ID/URL from verified provider state, date/time in IST. If blocked by permissions, provide manual steps, no fabricated URL or status.

## 7. Release checklist

- [ ] Current docs and ADR consistent, phase gates passed; optional modules disabled or clearly documented if not configured.
- [ ] Fresh reproducible install, lint, typecheck, contracts, tests/e2e/build, DB tests for cloud.
- [ ] Manual desktop/mobile UI and a11y; screenshots using synthetic only.
- [ ] Security gate: RLS/RPC cross-account, no service secret in frontend, XSS/CSRF, rate/size, privacy consent, no cache leak, dependency/secret/license checks.
- [ ] Backup/restore drill; test Dexie version migration and cloud schema compatibility; preserve unsynced outbox.
- [ ] Production env separated; credentials scoped/rotated, origin/callback HTTPS exact; no test data, no default paid provider use.
- [ ] User approved hosting/access/cost and data upload scope; no public sharing of private planner.
- [ ] Rollback plan and known safe commit; staging smoke passes.
- [ ] Production-safe smoke tests executed and recorded; status verified; user given usage/export recovery instructions.

## 8. Post-release personal onboarding

1. Open approved app, choose local workspace/name, timezone, theme, week start, availability/protected rest; no inferred real data.
2. Supply current authorized study HTML/checklists and timetable (read actual files; safe parser). Preview source checksums, counts, date ranges, duplicate mappings and errors; approve selected records. Import tasks/roadmaps separately from time blocks and existing progress; preserve mastery evidence only when explicitly supplied. Verify dates, exam blackouts, recurring classes and workout preferences.
3. Review workload feasibility, adjust priority/domain mode and estimates. Make top three and propose week; protected commitments cannot move without direct edit.
4. Optional sync: sign in after approval, review scope/size and journal/finance exclusions, upload selected local records, verify account separation and backup/export. Connect AI/calendar/GitHub only individually approved; leave unconfigured features hidden.
5. Save local export to chosen protected location, test restore into separate workspace, configure regular review manually or automation only on explicit request.

## 9. Rollback and recovery

If issue after release, disable feature flag/network sync if harmful; preserve local pending records and don't wipe cache blindly. Roll back frontend/server to previous known-safe deployment only if compatible with current DB/Dexie schemas; additive migrations permit forward-compatible app rollback. If incompatible, prefer fix-forward with tested migration; irreversible DB restore may lose later changes, require explicit backup and user approval, restore into isolated verified environment first. Do not apply destructive down migration automatically. For service worker, version caches and update prompt; previous clients supported during compatibility window; prevent new app opening old schema untreated. Verify exact rollback state and smoke tests. Incident response per SECURITY.md.

## 10. Maintenance and monitoring

Daily/user: capture tasks, review schedule and energy, back up before large imports. Weekly: review planned vs actual/mastery, pending deadlines, unresolved sync conflicts; export JSON regularly to protected storage. Monthly: verify restore, inspect dependency/security updates and provider cost/quota, migration/retention, expired OAuth. Log only request_id, route/status, latency, aggregate counts; no journal/financial/AI prompts/tokens. Alert on error/timeout/queue backlog and failed backups (provider capability checked); private app no telemetry unless opted in. Review against actual device performance and user feedback, not artificial productivity scores. App upgrade: test prior schema + pending outbox, announce changes, repeat staging QA, deploy only approved. Keep release notes/ADR, test evidence, rollback reference and runbook current.

## 11. Incident/status report template

Release/commit: ___; environment/access scope: ___; verified URL (if applicable): ___; migration version: ___; optional enabled providers: ___; tests/backup evidence: ___; data import/consent state: ___; known issues and rollback steps: ___; operational cost/limits verified: ___.

This document is a proposed runbook; no hosting, account, migration, import, AI connection or production deployment has occurred from creating it.
