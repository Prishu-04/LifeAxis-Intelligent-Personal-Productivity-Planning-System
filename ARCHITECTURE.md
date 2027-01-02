# LifeAxis — System & Software Architecture

Version 1.1 | Phase 02 local workspace implemented, later modules proposed | Companion: PROJECT_REQUIREMENTS.md, DATABASE_SCHEMA.md, API_DOCUMENTATION.md, SECURITY.md

> LifeAxis (repository: `life-axis`) is the project name for the original 2027 personal planner specification. Diagram images are original static PNGs for Markdown-viewer compatibility; explanatory text remains authoritative. Keep `assets/lifeaxis-diagrams/` alongside this document.

## 1. Architecture decisions

| Decision | Chosen approach | Rationale / trade-off |
|---|---|---|
| Architecture | Modular monolith, feature boundaries, local-first | Small team/single user; one deployment; avoid premature microservices |
| Client | Next.js App Router + React + strict TypeScript | Responsive PWA, shared types, route-level loading; browser-only IDB must not run during SSR |
| UI | Tailwind CSS, shadcn/ui, Lucide, Motion | Semantic theme and accessibility; use original components/visuals |
| Calendar/board | FullCalendar and dnd-kit | Drag and accessible alternative; evaluate licenses for chosen calendar plugins; no required premium plugin |
| Local persistence | IndexedDB via Dexie | Structured durable data, migrations, transactions and outbox; browser storage may be evicted |
| State | Zustand for transient UI settings, repository hooks for persisted data | No second authoritative copy of domain records; reactive queries via Dexie |
| Cloud | Optional Supabase PostgreSQL + Auth | Cross-device backup/sync with RLS; must work completely offline without account |
| Backend | Next.js Route Handlers at /api/v1 for cloud/session/sync and integrations | User-scoped auth, schema validation; server-side secrets; pure shared scheduling engine client/server |
| AI | Optional OpenAI API server-side, structured proposals | No Claude dependency; no LLM for core algorithms; user confirmation |
| Visuals | Recharts + simple CSS charts | Lazy-load analytics, accessible alternative tables |
| Test and deploy | Vitest, Playwright, CI, Vercel + Supabase (optional for local use) | Environment-separated; confirm provider behavior and versions at build time |

Pin compatible stable versions in package.json/lockfile at Phase 0; verify official documentation, licenses and deployment capabilities. Do not introduce FastAPI unless a later approved Python workload warrants it. No microservices, queue broker or paid service necessary for P0.

## 2. System context diagram

![System context: local-first client and optional cloud services](assets/lifeaxis-diagrams/architecture-context.png)

**Figure 1 — System context.** The green area runs locally and does not require sign-in. The purple area is opt-in cloud infrastructure; arrows show dependencies and data movement.

- The installed PWA/browser reaches the Next.js presentation layer, then application services and the pure domain engine.
- The repository commits to IndexedDB and records a local outbox only when sync is enabled. Local import/export uses the application layer.
- The optional sync client pushes/pulls via authenticated API routes, which use user-scoped transactions and PostgreSQL's change log. Optional AI and read-only integrations are server-side providers.

Solid local feature paths do not depend on cloud. Service worker caches shell/static assets, not private API responses. API endpoints are invoked only for optional server-dependent features. Sensitive provider tokens and model keys never enter client storage.

## 3. Layering and dependencies

Presentation (routes, UI components, forms, accessibility) -> feature application services (use cases and orchestrators) -> domain (pure types, enums, invariants, scheduling and analytics) -> ports (repository/clock/AI/integration contracts). Infrastructure adapters implement ports: Dexie repository, optional synced repository, server transactions/RPC, provider adapters, PWA, notifications. Domain cannot import React, Next.js, Dexie, Supabase or browser APIs; inject clock, locale, timezone and ID generator for tests.

Feature boundaries: planner/tasks/calendar/focus; study/university; goals/projects; research; career; habits/fitness/journal; money/travel; analytics; import/export; settings/search/notifications; sync/auth; assistant/integrations. Shared references are IDs and validated typed links, not arbitrary cross-module mutable objects. One canonical task table powers Today, Kanban, deadlines; one calendar table powers all schedule views; focus sessions supply actual focused time. Analytics derived (cache invalidation by revision), never manually stored fake totals.

## 4. Project flow diagram — end-to-end user and data flow

![Project flow: onboarding, Today dashboard, task capture, planning, execution, review, backup and optional sync](assets/lifeaxis-diagrams/project-flow.png)

**Figure 2 — Project flow.** Each branch returns to committed local state; decisions are explicit and no proposed plan automatically changes the schedule.

1. Open the planner; create or import a workspace if necessary, then load local records and open Today.
2. Capture or edit a task, validate its draft, confirm, and commit the record plus any enabled outbox entry atomically. Cancel returns to the editor without saving.
3. Plan the day or week: read constraints, generate a proposal, preview changed blocks and unscheduled reasons, approve selected moves, and revalidate revisions before commit. Conflict returns to preview; rejection leaves the existing schedule unchanged.
4. Focus, log evidence and task progress; commit actual results. Weekly/monthly reviews can initiate another planning cycle.
5. Export a backup or preview a restore/import; only a confirmed, validated restore/import writes records.
6. If cloud sync is explicitly enabled, authenticate, confirm the upload scope, push/pull and resolve any conflicts. Reload committed records; local-only users skip this branch.

## 5. Scheduling engine

Inputs: date range (bounded <=31 days per preview), workspace timezone, availability/protected windows, existing blocks and recurrence exceptions, tasks with priority/earliest/due/estimate/energy/splittable, prerequisites, current time, mode and energy capacity. Avoid mutating input. Generate recurrence occurrences lazily (bounded, exceptions apply), convert local intervals with a timezone-aware library; fixed/all-day blackout/protected/started/finished blocks unavailable. Compute gaps and total capacity with buffers. Order eligible tasks deterministically by weighted urgency, priority, domain mode, readiness, fit and stable id tiebreaker. Assign contiguous duration or permitted minimum chunks; preserve hard due time; never schedule past/overlap. Unscheduled items have minutes and reason (blocked, no feasible gap, deadline, energy/capacity, missing estimate). Proposal includes base versions, new/old blocks, warnings, input revision/time and expires/recomputes if data changes. Approve selected changes, check revisions and recompute constraints in local tx; cloud validates equivalent constraints during sync transaction. Undo via compensating mutation and current version check; never rewind unrelated changes.

Energy normal/high/low adjusts discretionary minutes, max effort and domain weights, not protected intervals; user can edit preferences. Daily/weekly mode changes are explicit. Suggest rescheduling vs silent roll-forward; leave backlog in inbox.

## 6. Persistence, sync and conflict flow

Local-only mode: Dexie connection per workspace UUID; no auth network. On explicit sync enrollment bind local workspace UUID to authenticated owner's server workspace. Preview existing cloud data and local upload; choose import as new/local-to-cloud or start from cloud; never merge by accident. Account switch uses isolated DB namespace; sign-out clears auth state and removes cached cloud workspace only by explicit choice.

![Synchronization flow: atomic local write, optional batched push, conflict handling, pull and cursor reconciliation](assets/lifeaxis-diagrams/sync-flow.png)

**Figure 3 — Synchronization and recovery.** Local commits are independent of remote availability. Push/pull steps run only for a sync-enabled workspace.

| Step | Actor | Operation and outcome |
|---|---|---|
| 1 | UI → local repository → Dexie | Validate mutation; commit record and optional outbox entry in one transaction; update UI from committed local state. |
| 2 | Sync worker → API | Read pending ordered batches and send batch ID, base versions and mutations. |
| 3 | API → PostgreSQL | Authenticate, authorize scope with RLS, validate version and domain constraints, process idempotently in a scoped transaction. |
| 4a | PostgreSQL → API → sync worker → Dexie | On success, return committed versions and change cursor. Acknowledge matching outbox operations and reconcile local versions atomically. |
| 4b | API → sync worker → UI | On conflict or invalid data, preserve pending outbox and conflict details. Surface explicit comparison/resolution; only an approved mutation retries. |
| 5 | Sync worker → API → PostgreSQL | Pull ordered workspace changes after the exclusive cursor (snapshot reconciliation if cursor expires). |
| 6 | Sync worker → Dexie | Apply unaffected changes, preserve dirty conflicts and update the cursor atomically; UI reflects committed records. |

Use atomic batches for schedule apply, transfer pairs, dependencies and imports; retry network/429/5xx bounded exponential backoff+jitter, pause on 401/403, no retry loop on 409/422. Single sync leader per workspace via browser coordination where available; server idempotency is ultimate duplicate protection. Local temporary revision/dirty marker separate from server version; when an earlier mutation is acked rebase a later pending mutation only if same local causal chain and no remote divergence. Merge nonconflicting changes only if demonstrably safe; else manual local/server compare. Conflict on fixed overlap is not silently last-writer-wins. Tombstones prevent resurrection; server retains ordered changes for configured retention; cursor expiry triggers snapshot reconciliation, not data loss. Enforce quotas.

## 7. Data movement and integrity

- IDs UUID generated locally; workspace scoped; UTC timestamps for instants, ISO dates for calendar days, recurrence TZ IANA. Migrations additive first; rollback backups before irreversible changes.
- Import: file type/size/checksum -> plain text parser/CSV/JSON (no script execution) -> validation/mapping -> preview duplicate/errors -> explicit selected commit + import provenance -> local snapshot for rollback. Source external key uniqueness; existing mastery never overwritten without approval.
- Backup: versioned JSON with schemaVersion, exportId, exportedAt, workspace and records; checksum optional for corruption detection, not authentication; warn data is private; validate all references and enum ranges; restore as new workspace by default.
- Focus: intervals stored as start/end UTC; one active local session guarded transaction; elapsed derived from timestamps, completed once; sync conflict if two active across devices, user resolves; actual time summed union per account/day (report per domain with overlap warning).
- Analytics: clip intervals to date bounds in timezone; planned blocks exclude deleted/cancelled; actual completed focus segments, time audit includes completed calendar actual entries only when recorded; dedup linked calendar/focus; unknown/untracked remains visible.
- Notifications: in-app derived from due dates; optional browser notifications when available. No background guarantee or content leaks on lock screen by default.
- AI: collect selected minimum context -> server permission/limit -> structured suggestion -> schema/semantic validation -> UI draft; only local approved use case writes. Provider failure falls back to forms/local rule engine.
- Calendar/GitHub: scoped read-only pull, external IDs and import timestamps; preview before importing; duplicates resolved, no posting.

## 8. Proposed repository structure

```text
life-axis/
  README.md
  AGENTS.md
  PROJECT_REQUIREMENTS.md
  DESIGN_SYSTEM.md
  ARCHITECTURE.md
  DATABASE_SCHEMA.md
  API_DOCUMENTATION.md
  PHASE_BY_PHASE_PROMPTS.md
  TESTING.md
  SECURITY.md
  DEPLOYMENT.md
  assets/
    lifeaxis-diagrams/  # documentation PNGs; keep relative paths intact
  package.json
  pnpm-lock.yaml
  tsconfig.json
  next.config.ts
  eslint.config.mjs
  vitest.config.ts
  playwright.config.ts
  .env.example
  .gitignore
  .github/workflows/ci.yml
  public/
    manifest.webmanifest
    icons/
    offline.html
  src/
    app/
      layout.tsx
      globals.css
      page.tsx
      onboarding/page.tsx
      (workspace)/
        layout.tsx
        today/page.tsx
        tasks/page.tsx
        calendar/page.tsx
        focus/page.tsx
        study/page.tsx
        study/[roadmapId]/page.tsx
        university/page.tsx
        research/page.tsx
        research/[paperId]/page.tsx
        career/page.tsx
        projects/page.tsx
        goals/page.tsx
        habits/page.tsx
        fitness/page.tsx
        journal/page.tsx
        money/page.tsx
        travel/page.tsx
        analytics/page.tsx
        settings/page.tsx
      api/v1/
        health/route.ts
        session/route.ts
        workspaces/route.ts
        workspaces/[id]/sync/push/route.ts
        workspaces/[id]/sync/pull/route.ts
        workspaces/[id]/sync/snapshot/route.ts
        workspaces/[id]/assistant/propose/route.ts
        workspaces/[id]/integrations/[provider]/connect/route.ts
        workspaces/[id]/integrations/[provider]/preview/route.ts
        workspaces/[id]/integrations/[provider]/disconnect/route.ts
        integrations/[provider]/callback/route.ts
    components/
      ui/ shell/ calendar/ charts/ forms/ feedback/
    features/
      tasks/ planner/ calendar/ focus/ study/ university/
      goals/ research/ career/ projects/ habits/ fitness/
      journal/ money/ travel/ analytics/ settings/ search/
      notifications/ backup/ sync/ assistant/ integrations/
      # Each feature: domain/, application/, ui/, tests/ as needed
    domain/
      entities.ts
      enums.ts
      schemas/
      ports.ts
      time.ts
      ids.ts
    lib/
      db/         # Dexie schema, migrations, repositories, transactions
      sync/       # outbox, client leader, reconciliation, conflicts
      server/     # auth, env validation, route middleware, RPC, providers
      pwa/        # service worker registration, cache versioning
      utils/
    stores/       # transient UI; not canonical domain data
    hooks/
    workers/      # optional scheduler/analytics web worker
    fixtures/     # dev/test-only synthetic data
  supabase/
    migrations/
    seed.sql      # synthetic test data only
    tests/        # RLS and transaction tests
  tests/
    unit/
    integration/
    e2e/
    fixtures/
  scripts/
    validate-import.ts
    check-contracts.ts
    smoke-test.ts
```

Use an installable service worker build method compatible with selected Next version; generated worker path derived at build not a copied obsolete snippet. Keep root docs alongside AGENTS.md for coding agents. No actual private study plan committed to Git. Collocate feature tests or central tests consistently.

## 9. Quality attributes and ADRs

Decision log to maintain in this file: date, decision, alternatives, evidence, impact, follow-up. Revisit local-first sync if user needs multiple devices immediately; prioritize deterministic engine and recoverable local persistence. Performance: lazy-load routes/calendar/charts, virtualize long topic lists, query indexes, small bundles; measure against TESTING.md. Reliability: outbox limits, backoff, explicit conflicts, backups; service worker update prompt if migration risk. Privacy: no default telemetry, sensitive data isolated, user-scoped server operations. Production rollout stages separate from development; deployment spec is authoritative.

### ADR 001 — Phase 00 runtime and tooling, 2026-12-29

Use LifeAxis for the application name and retain the original specification titles. Pin Node 24.21.0 for local development and CI, with `24.x` in engines because [Vercel selects a major version](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions). Use Corepack with pnpm 12.31.0, [Next.js App Router](https://nextjs.org/docs/app/getting-started/installation), React 19 and [Tailwind via PostCSS](https://tailwindcss.com/docs/installation/framework-guides/nextjs). Review pins and hosting support again before release.

Use [the standalone Next.js ESLint plugin](https://nextjs.org/docs/app/api-reference/config/eslint) with ESLint 10 and typescript-eslint 8.77.0. The bundled preset includes plugins requiring ESLint 9, which is deprecated. TypeScript 6.0.3 fits the parser peer range below 6.1. The selected lint setup omits the preset's React and JSX accessibility plugins. Recheck compatible hooks and accessibility rules during Phase 01 alongside browser QA.

### ADR 002 — Phase 00 contract boundaries, 2026-12-29

Start with all documented enums, strict common columns and `domains` as the first complete row shape. Extend the typed registry alongside each feature and its validators. Avoid permissive placeholders for future entities. Inject clocks, calendar context and UUID generation into domain consumers. Keep the repository workspace-scoped. Phase 02 adds adapters, transaction checks and persistence.

Only `/` and `GET /api/v1/health` are exposed. Test the compiled shell using Playwright after `pnpm build`. CI checks the enum table, implemented route inventory and absence of premature SQL migrations using tracked files. Expand contract coverage and generate OpenAPI from route schemas as the API grows. Keep optional providers unconfigured.

### ADR 003 — Phase 01 workspace preview, 2026-12-29

The root redirects to `/today`. A validated catch-all resolves the design map and returns a 404 for unknown pages. Dedicated routes can replace each preview when its feature is built. The shared layout holds temporary synthetic tasks in React state across navigation. Reload resets them. Only `lifeaxis.theme` uses device storage. A fixed bootstrap script applies the saved light preference before paint. Include it in the CSP hash or nonce strategy before enforcing production CSP.

Use self-hosted Inter, Lucide, semantic CSS tokens and native modal dialogs with keyboard containment and focus restoration. The light primary uses `#067166` to improve text contrast on tinted surfaces. Run axe against the rendered dashboard in both themes alongside keyboard and viewport checks. Automated checks leave manual screen reader and physical device testing for the release gate. No database, wire or migration changes.

### ADR 004 — Phase 02 local workspace, 2026-12-29

Use a small Dexie catalog for workspace selection and a separate UUID-named IndexedDB database per workspace. Version 1 reserves core stores and version 2 adds provenance. The catalog is updated after workspace initialization because IndexedDB transactions cannot span databases. The workspace is authoritative if a catalog label becomes stale. Device theme stays separate. React holds forms and renders committed snapshots from Dexie live queries. No sync worker, auth calls or queued uploads exist.

Local batches check expected revisions, write rows and revision records, then validate the resulting graph in the same transaction. Undo uses a compensating edit with a revision check. An undated inbox task is valid. Timed and date-only deadlines are mutually exclusive. Temporal resolves workspace dates and rejects locally ambiguous times. Today subtracts busy and protected intervals from availability. Scheduling and recurrence expansion remain Phase 03 work. Current queries materialize the core snapshot. Measure and narrow them before adding large roadmap datasets.

### ADR 005 — Local recovery and offline shell, 2026-12-29

Restore only into a new workspace. The original database is the recovery copy. Validate the strict v1 envelope, record shapes, checksum, workspace references, cycles and ranks before preview and again on confirmation. Keep child UUIDs within separate databases, replace workspace scope, initialize revisions and record import provenance. Use SHA-256 over the serialized validated payload without its checksum. This detects corruption and provides no proof of authorship. Export omits operational tables. Merge, external study adapters and CSV export follow later phases.

The production build enumerates public static pages and versioned Next assets for a same-origin service worker. It caches only the install allowlist, uses the network first for navigation and leaves API, RSC and other requests uncached. Development skips registration. Service worker update coordination and storage pressure testing continue in Phase 07.

### ADR 006 — Deterministic calendar and focus, 2026-12-29

Calendar occurrences expand in local wall time through Temporal and a bounded RFC5545 subset. COUNT counts valid emitted occurrences; nonexistent wall times are omitted, ambiguous DTSTART values are rejected, and an occurrence exception keys the local date. Calendar block all-day ranges stay end-exclusive. FullCalendar provides day/week/month/year navigation and pointer moves; the event form is the keyboard equivalent. Named timezone rendering uses the Luxon 3 adapter.

Planning previews use a stable task order and pure gap subtraction against recurrence-aware busy ranges, protected availability and a buffer on both sides. The preview recomputes inside the write transaction. Only selected tasks are applied. Audit entries support revision-checked compensating undo and do not rewind unrelated data. Conflicting fixed inputs remain visible and reserved.

Focus records timestamp intervals, not tick counts. A running session is recoverable after reload, pauses close the active interval, resumes append a new one, and end records measured time without changing task completion. Dexie validates the one-active-session constraint in the same transaction as each mutation. Cross-device arbitration requires the later sync phase.

### ADR 007 — Evidence-based study and local university records, 2026-12-29

Phase 04 extends IndexedDB to v4 and the local archive to v3. Study mastery is a domain invariant: a topic needs completed prerequisites, a reflection of at least 30 characters, and an independent solved/reviewed attempt with at least 30 characters of notes. Task completion is not evidence. Study imports require preview and a downloaded recovery snapshot; source keys and SHA-256 checksums support deduplication, and repeated imports never update existing progress. Passive HTML is reduced to supported text structure before schema validation, with no scripts or handlers executed. Course imports, classes, attendance and assessments remain locally scoped. Excused attendance is excluded from the displayed denominator; fixed class conflicts are reported and never resolved by moving commitments. The editable daily study budget defaults to 180 minutes; estimated topic effort is spread over its target range and overload is called out.

Phase 05 extends IndexedDB to v5 and the local archive to v4. Goal ancestry is acyclic and check-ins are dated measured snapshots; the UI reports latest values and a short chronological trend without summing snapshots. Projects, research records, opportunities and tasks stay local. Research assets and resume/repository references are validated HTTP(S) URLs and do not upload files. Entity links validate live endpoints in the same workspace. Existing task IDs are used for project boards and next actions so deadlines do not manufacture duplicate tasks. Delete actions confirm and detach linked task/entity references in one repository transaction. Application stages and research stages are user reported; no publication outcome is inferred.

### ADR 008 — Local materials and daily scheduling, 2027-01-01

Study and Calendar share a preview and recovery flow. The folder adapter reads selected DOCX paragraphs, Markdown, passive HTML and literal data in supported dashboards. It never executes source code. Checklists, interview answers, project ideas, directories and timetable options are searchable roadmap entries. Users select work explicitly. A `topic:<uuid>` task tag records a reference to the originating entry. Removing that tag removes the shortcut. The student lookup and PNG files remain session-only references.

Version 1 schedule JSON uses `kind` set to `schedule` and a `schedule` array. CSV uses `title,date,category,duration_min,start_time,end_time,description,source_key`. Only title and ISO date are required. Use both times or neither, with 24-hour HH:mm values on the same day. A dated task appears on the daily grid without reserving availability. Imported dates set earliest readiness to local midnight. A timed row creates a linked flexible block in the same transaction as its task. Import identity belongs to the task so deleting a block does not resurrect it on repeat import. No database migration is required.

### ADR 009 — Week start at the calendar boundary, 2027-01-02

Keep Monday through Sunday as 1 through 7 in workspaces and archives. FullCalendar uses 0 for Sunday, so pass `week_start % 7` to its `firstDay` option. This affects display only. Availability weekdays, recurrence expansion and the rolling seven days starting at the selected Daily Targets date retain their existing meaning. See [v2 Phase 01](docs/phase-reports/phase-01.md) for reproduction and recovery evidence.

### ADR 010 — Browser appearance before workspace load, 2027-01-02

Keep `lifeaxis.theme` compatible with existing light and dark overrides. Missing or unrecognized values follow the operating system. `lifeaxis.motion` can request less motion and cannot override a system request to reduce it. A static head script sets root attributes before rendering. The shell observes system theme changes and stores device choices locally. This also covers onboarding, loading and workspace recovery before IndexedDB opens. No changes to archived workspace settings or synchronization. Use native CSS motion variants because the current dependency set has no Motion package. No runtime font or asset requests to third parties.

### ADR 011 — Section navigation and local Inbox, 2027-01-02

Keep existing URLs canonical. `features/preview/routes.ts` supplies the destination names for navigation, search and static generation. Only `/inbox` adds a page. It uses the existing task list restricted to `inbox` status, with no additional storage. Include it in the public shell precache. Local workspace switching uses the same catalog activation and full reload as Settings. Planner and Workspaces expose links through sheets. Insights points to real local reports and Connect explains availability until later phases add providers. A native link fallback preserves offline navigation. Search opens the selected task editor by record identity and limits displayed matches to 25.

### ADR 013 — Calendar commands and view state

Keep FullCalendar's installed day, time and multi-month grids. Render the seven-day Agenda from the same local occurrences. Store only date, view and filter preferences in device storage keyed by workspace. Explicit date links take precedence. Expand replacement blocks by their destination interval and suppress their original occurrence. Use exclusive civil dates for all-day blocks and UTC instants for timed blocks. Moves preserve elapsed duration. Reject ambiguous wall times in forms and bulk shifts.

The calendar editor, drop, resize and bulk actions share a revision-checked Dexie transaction. Validate the resulting schedule against the full workspace, including hidden events. Record one inverse in the existing operations store and discard it after successful undo. The calendar revision sum includes workspace, availability, blocks, series and exceptions. Their revisions increase monotonically, including soft deletion. A later change invalidates undo. The scheduler retains its separate plan log and explicit approval flow. Calendar writes stay local.

### ADR 014 — Optional manual sync

Keep IndexedDB canonical. A transaction writes one immutable UUID batch with projected base versions alongside each enrolled mutation. Explicit sync pushes oldest first, retries the same UUID after interruption, then pulls through the latest cursor. Stage pages until a full batch can be checked against the workspace graph. Apply downloaded changes together, retaining dirty records and both versions on conflicts. Server revisions live separately from the local edit counter. An export omits account binding, conflicts and transport metadata. Restore creates an independent local workspace.

Use verified Supabase email codes and a dedicated restricted PostgreSQL role in a private schema. Store versioned validated JSON records in an append-only log to reuse the current strict entity registry. This differs from the proposed normalized tables and per-module enrollment. Linked records form a single consent scope. The registry has no journal, finance or workout tables. Review privacy scope before adding entity types. No background uploads or external service grants.

### ADR 012 — Workspace dashboard preferences

Store three validated layouts in workspace settings. Use a dedicated revision-checked transaction to avoid modifying availability windows or domains. Dexie v6 adds defaults only to a workspace missing layouts. Preserve the legacy JSON shape during checksum verification and supply defaults at initialization. New v4 exports carry layouts. Older strict readers may reject the optional field, so retain pre-upgrade backups and recover with a compatible reader. No derived metric is stored. The dashboard uses the scheduler’s capacity calculation, current local snapshot and workspace timezone. Provider widgets are absent from the registry until available.
