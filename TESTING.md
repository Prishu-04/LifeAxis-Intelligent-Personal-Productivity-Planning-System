# Pratyaksh OS 2027 — Testing & Quality Assurance

For Phase 06 use a clean build without hosted configuration. Run `corepack.cmd pnpm build` and then `corepack.cmd pnpm test:db` with Docker Desktop and Playwright Chromium available. The script uses disposable PostgreSQL 17, Supabase Auth, Mailpit and an nginx email template, loopback ports and a local Next server on 3298. It supplies a test `auth.uid()` and a local HTTP proxy in place of the hosted gateway. Synthetic captures go to `test-results/sync-db`. Run the unconfigured regression suite separately. See [Phase 06 evidence](docs/phase-reports/phase-06.md).

Version 1.0 | Proposed test plan, not executed | Related: requirements, design, DB, API, security and deployment specs.

## 1. Testing strategy

Test the pure domain separately from browser/infrastructure. Vitest unit tests with injected fixed clock and IDs; repository integration via Dexie test adapter/fake-indexeddb plus real browser tests (mock not proof of persistence). Playwright E2E across Chromium and supported browsers; include mobile touch/keyboard. Local disposable Supabase migration/RLS/contract tests with two synthetic authenticated users, never production. Mock OpenAI/OAuth/network; actual integration validation only with permission. Accessibility automated axe + manual keyboard/screen reader, contrast/reduced motion. CI pin lockfile, separate tests with and without cloud credentials. No real private data in fixture/log/screenshot.

Test pyramid: domain validators and pure functions > local DB/use cases/contract tests > selected user journey E2E > manual visual/security/deployment acceptance. All critical invariants deterministic; time-zone fixtures including Asia/Kolkata, UTC and DST-observing zone. Use synthetic 2027 dates and never depend on wall-clock date.

## 2. Commands and evidence

| Command (establish Phase 00) | Validates |
|---|---|
| pnpm install --frozen-lockfile | Reproducible install |
| pnpm lint | Static rules |
| pnpm typecheck | Strict TS |
| pnpm test | Vitest unit/integration |
| pnpm check:contracts | Schema/route/enum/migration drift |
| pnpm test:e2e | Playwright local browser flows |
| pnpm test:db | Disposable local Postgres RLS/transaction tests, after Phase 08 |
| pnpm build | Production compilation, no optional credentials required |
| pnpm format:check | If formatter is configured |

Report exact command, date/environment, commit, pass/fail/skip, failing test IDs, elapsed and artifacts (private sanitized). CI required checks lint/typecheck/test/contracts/build/e2e; test:db required for cloud migrations. A skip counts as unverified, explicitly explain. Never claim this test plan was run.

## 3. Requirements traceability and acceptance cases

| Test ID | Requirements | Case / expected |
|---|---|---|
| T01 | FR-01/02 | Fresh local onboarding offline-capable; skip account/import, theme/timezone persist, keyboard navigation and deep link |
| T02 | FR-03/04 | Create from quick add, ambiguous time preview, edit/checklist/priority/status/top-three, delete/undo, reload; Today reflects committed data only |
| T03 | FR-04 | Empty title, invalid UUID/date/priority/estimate, fourth top rank, cyclic parent rejected; no partial writes |
| T04 | FR-05 | Day/week/month/year, all-day end exclusive, fixed/flexible labels, drag+keyboard move; recurrence occurrence skip/replace and series edit |
| T05 | FR-06/15 | Adjacent blocks allowed; new overlap with fixed/protected/started disallowed; impossible workload unscheduled with reason, capacity/buffer respected |
| T06 | FR-06 | Deterministic stable order, due date/time and prerequisite, split allowed only eligible, past time excluded; energy/mode modifies optional work only |
| T07 | FR-06 | Proposal stale revision rejection, approve subset revalidates, apply all-or-none, undo conflict after intervening edit |
| T08 | FR-07 | Import topic/module order/status/resources, prerequisite DAG; status mastery requires evidence, revision counted separately; do not infer completion |
| T09 | FR-08 | PYQ/DSA watched vs solved, mock negative marks, missing/zero attempted accuracy no data, invalid counts rejected |
| T10 | FR-09 | Courses and recurring fixed labs, class conflict flag, attendance present/(present+absent), excused excluded, task linked assessment deadline |
| T11 | FR-10 | Start/pause/resume/end, background tab, hard reload/browser sleep and multi-tab guard; intervals disjoint, no duplicate session, clock reversal warning |
| T12 | FR-11 | Goal hierarchy no cycles, progress from latest value, zero target rejected, due milestone linked |
| T13 | FR-12 | Paper CRUD, stage, literature DOI dedupe, experiment data validation, conference deadlines/feedback linked task; no invented values |
| T14 | FR-13/14 | Career pipeline and project Kanban keyboard move, shared tasks updated across modules, URLs validated, deletion warns linked records |
| T15 | FR-15 | Low energy/exam mode preview protects sleep/classes/meal buffers; cancel changes leaves original schedule |
| T16 | FR-16 | Habit schedule/threshold, rest/grace excluded, tracked/skip/missing distinct; no denominator zero division |
| T17 | FR-17/18 | Workout sets/reps/weight/duration validation, journal autosave/error/retry, search hidden default; journal not on dashboard by default |
| T18 | FR-19 | Planned vs actual, interval clipping at midnight, union overlap dedup, day audit untracked, missing/empty distinction; chart accessible equivalent |
| T19 | FR-20/21 | Paise exact conversion, paired transfer all-or-none, overall spend excludes transfers, budget overspend negative, trip linked cost, delete pair atomic |
| T20 | FR-22 | JSON round trip, preview schema mismatch/corrupt checksum/unsafe HTML/CSV, duplicate provenance, restore as separate workspace, existing mastery preserved |
| T21 | FR-23 | App loads after first cached visit offline, CRUD/reload with network blocked, migration update, storage quota failure and export warning; first offline visit truthful |
| T22 | FR-24 | Local-only no external request; auth enroll with preview then upload selected scopes; signout/account switch isolated, preserve unsynced data |
| T23 | FR-24 | Two users direct DB/API cannot read/write other tenant or RPC, cross-workspace refs blocked, invalid JWT/CSRF, service role not in client bundles |
| T24 | FR-24 | Duplicate batch exact replay, hash mismatch, all-or-none multi-op, base version conflicts, cursor monotonic ordered pages, no push cursor shortcut |
| T25 | FR-24 | Two browser contexts offline concurrent update, tombstone delete vs edit, conflict resolution, 410 snapshot reconciliation retaining dirty outbox |
| T26 | FR-25 | Model disabled/timeout/invalid schema returns local fallback, request consent scoped, injection untrusted, assistant never writes without approval |
| T27 | FR-26 | OAuth mock state replay/PKCE mismatch/wrong provider/redirect, encrypted token access restricted, preview idempotent import, disconnect; no external write |
| T28 | FR-27/28 | Search scopes/tags, journal excluded, quiet hours, notifications opt-in denied fallback, no promise when browser closed |
| T29 | NFR-01/02 | Axe and manual keyboard/screen reader, focus restore, chart tables, contrast, reduced motion and 360/390/768/1024/1440 responsive |
| T30 | NFR-03/04/07 | Realistic load: 1000+ topics, tasks, long calendar, cache/storage errors, failed commit preserves form; measure warm/offline interaction |
| T31 | NFR-05/06/08 | Secret scan/build, dependency/license review, input sanitization, privacy check, synthetic dev seed off prod, no unauthorized telemetry |

## 4. Critical domain test matrix

| Domain | Edge cases |
|---|---|
| Dates | leap day, Jan→Feb/Dec→Jan, local midnight, time zone change, DST skipped/repeated hour, dates vs instants, invalid timezone, recurrence count/until and exceptions |
| Scheduling | no availability; fixed overlap imported; zero/negative estimate; required buffers; due in past; split chunks and rounding; stable tie; locked future; existing actual blocks don't reserve planned time; selected subset conflicts; 31-day bound |
| Focus | reload running and paused, timer background throttling, system clock moved backward, end twice, two tabs, cross-device active conflict, overnight clipping |
| Analytics | denominator zero, empty vs zero, task archive, topic revision, interval overlap and unknown actual, missing attendance/marks, goal over target, rest excluded |
| Money | decimal paise conversion, ₹0 rejected for ordinary tx, negative ambiguous refund rejected pending design, paired transfer mismatched amount, budget amount exact, trip costs, cross currency denied |
| Import | malformed JSON, unsupported version, CSV formula cells, long fields, oversized file, HTML script/event-handler URLs, duplicated IDs, cross-scope references, cyclic graph, partial invalid batch, checksum identity |
| Sync | retry network, 429 Retry-After, invalid token, duplicate batch, receipt hash conflict, cursor expired, read changes during pull, delete vs update, local pending chain, snapshot after crash, conflict resolver explicit |

## 5. E2E suites

1. Core local: onboarding -> quick add -> select task -> calendar schedule proposal -> approve -> start/pause/finish -> complete -> Today/analytics -> export -> restore new workspace -> compare records.
2. Study/college: synthetic module import -> study first topic -> attach independent evidence -> mastery -> revision -> log mock -> recurring class + attendance -> deadline -> replan with locked class.
3. Research/career: create paper, literature, experiment, conference deadline + task; opportunity pipeline, project board, goal check-in and linked task shows same status. No external publication.
4. Life: habit rest/log, workout, journal private, finance transfer/budget/trip (if enabled), search and module toggles. Compare expected exact amounts.
5. Offline/sync: browser offline after initial load, create/update/delete, close/reopen; reconnect optional cloud, two contexts concurrency, conflict compare/resolve, auth expiration, snapshot recovery, separate users.
6. AI/integrations: fake provider returns valid/invalid suggestions, accept/cancel, no direct write; mocked OAuth connect/preview/disconnect with scoped state, repeated import.
7. Accessibility: keyboard only main workflows (calendar move via form, focus timer actions, modal/error), tab order, Escape, screen reader announcements, no inaccessible icon-only controls.

## 6. Visual/performance QA

Verify layout at 360, 390, 768, 1024, 1280, 1440; dark/light, landscape, 200% zoom, soft keyboard, long names/notes, empty/error/offline/conflict/disabled/overflow, chart labels, no accidental horizontal scroll. Inspect screenshot sanitized synthetic data. Test actual interaction not just screenshot. Targets: representative warm Today under 2s, local interaction feedback within 200ms where feasible, smooth calendar; measure with device/network details, p50/p95 and data size. Cold load separately; lazy chart/calendar, list virtualized, no excessive bundle. Note conditions when targets unmet.

## 7. Security and recovery checks

Run dependency and secret scan (no real env values printed). Test XSS in note/task/import and markdown/link sanitization (javascript/data blocked except permitted content types), CSV export formula neutralization, rate limit/size, CSRF, user scope, RLS/RPC, token encryption boundary, private caching off, AI prompt injection/no raw logs. Backup/restore drill in disposable environment; migrate from prior Dexie/Postgres snapshot and compare counts, refs, outbox. Test rollback app version compatible with additive DB migration, not destructive production rollback. Confirm account deletion/trash/purge approval UX, data export and disconnect.

## 8. Release gates

P0: T01–T11, T20–T21 plus applicable NFR. P1: T12–T18, T22–T25, T28 plus quality. P2: T19, T26–T27 for enabled modules. Before release: all scoped gates and T29–T31 pass; zero known data-loss, auth bypass, fixed-schedule corruption, blocking a11y or core navigation failures. P2 unconfigured may be disabled and documented, not mislabeled implemented. Severity P0 blocking loss/security/irreversible error; P1 core broken; P2 minor/local visual, clearly report. Verify backups, migrations, env, rollback, HTTPS/access privacy; user approval required before deploy/import private data. 
