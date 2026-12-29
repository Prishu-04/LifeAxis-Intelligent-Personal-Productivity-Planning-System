# Pratyaksh OS 2027 — System & Software Architecture

Version 1.0 | Proposed, not implemented | Companion: PROJECT_REQUIREMENTS.md, DATABASE_SCHEMA.md, API_DOCUMENTATION.md, SECURITY.md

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

~~~mermaid
flowchart LR
  U[Pratyaksh - browser / installed PWA] --> UI[Next.js UI]
  UI --> APP[Feature application services]
  APP --> ENG[Pure scheduling / analytics / validation]
  APP --> REP[Repository + transaction boundary]
  REP --> IDB[(IndexedDB / Dexie)]
  REP --> OUT[(Local outbox)]
  SW[Service worker - static app shell] --> UI
  OUT --> SYNC[Optional sync client]
  SYNC --> API[Next.js /api/v1]
  API --> AUTH[Supabase Auth session]
  API --> RPC[User-scoped transactions / RLS]
  RPC --> PG[(PostgreSQL + change log)]
  API --> AI[Optional OpenAI API]
  API --> INT[Optional Google Calendar / GitHub read-only]
  APP --> FILE[Local versioned import / export]
~~~

Solid local feature paths do not depend on cloud. Service worker caches shell/static assets, not private API responses. API endpoints are invoked only for optional server-dependent features. Sensitive provider tokens and model keys never enter client storage.

## 3. Layering and dependencies

Presentation (routes, UI components, forms, accessibility) -> feature application services (use cases and orchestrators) -> domain (pure types, enums, invariants, scheduling and analytics) -> ports (repository/clock/AI/integration contracts). Infrastructure adapters implement ports: Dexie repository, optional synced repository, server transactions/RPC, provider adapters, PWA, notifications. Domain cannot import React, Next.js, Dexie, Supabase or browser APIs; inject clock, locale, timezone and ID generator for tests.

Feature boundaries: planner/tasks/calendar/focus; study/university; goals/projects; research; career; habits/fitness/journal; money/travel; analytics; import/export; settings/search/notifications; sync/auth; assistant/integrations. Shared references are IDs and validated typed links, not arbitrary cross-module mutable objects. One canonical task table powers Today, Kanban, deadlines; one calendar table powers all schedule views; focus sessions supply actual focused time. Analytics derived (cache invalidation by revision), never manually stored fake totals.

## 4. Project flow diagram — end-to-end user and data flow

~~~mermaid
flowchart TD
  START[Open planner] --> INIT{Workspace exists?}
  INIT -- No --> ON[Local onboarding / optional import preview]
  INIT -- Yes --> LOAD[Load local database]
  ON --> LOAD
  LOAD --> HOME[Today dashboard]
  HOME --> CAPTURE[Quick add / task form]
  CAPTURE --> DRAFT[Parse draft and validate]
  DRAFT --> APPROVE{Confirm details?}
  APPROVE -- No --> CAPTURE
  APPROVE -- Yes --> TX[Commit entity and optional outbox atomically]
  TX --> HOME
  HOME --> PLAN[Inspect free time, deadlines, energy and modes]
  PLAN --> ENGINE[Compute constraint-aware proposal]
  ENGINE --> PREVIEW[Preview changed blocks and unscheduled reasons]
  PREVIEW --> ACCEPT{Approve selected moves?}
  ACCEPT -- No --> HOME
  ACCEPT -- Yes --> VERIFY[Re-read revisions and validate constraints]
  VERIFY -- Conflict --> PREVIEW
  VERIFY -- Valid --> TX
  HOME --> EXEC[Focus / task progress / mastery evidence]
  EXEC --> TX
  HOME --> REVIEW[Weekly and monthly analytics]
  REVIEW --> PLAN
  HOME --> BACKUP[Export / preview import / restore]
  BACKUP --> TX
  HOME --> CLOUD{Enable cloud?}
  CLOUD -- No --> HOME
  CLOUD -- Yes --> CONSENT[Authenticate and confirm upload scope]
  CONSENT --> SYNC[Push outbox then pull changes]
  SYNC --> CONFLICT{Version or constraint conflict?}
  CONFLICT -- Yes --> RESOLVE[Compare and resolve explicitly]
  RESOLVE --> TX
  CONFLICT -- No --> LOAD
~~~

## 5. Scheduling engine

Inputs: date range (bounded <=31 days per preview), workspace timezone, availability/protected windows, existing blocks and recurrence exceptions, tasks with priority/earliest/due/estimate/energy/splittable, prerequisites, current time, mode and energy capacity. Avoid mutating input. Generate recurrence occurrences lazily (bounded, exceptions apply), convert local intervals with a timezone-aware library; fixed/all-day blackout/protected/started/finished blocks unavailable. Compute gaps and total capacity with buffers. Order eligible tasks deterministically by weighted urgency, priority, domain mode, readiness, fit and stable id tiebreaker. Assign contiguous duration or permitted minimum chunks; preserve hard due time; never schedule past/overlap. Unscheduled items have minutes and reason (blocked, no feasible gap, deadline, energy/capacity, missing estimate). Proposal includes base versions, new/old blocks, warnings, input revision/time and expires/recomputes if data changes. Approve selected changes, check revisions and recompute constraints in local tx; cloud validates equivalent constraints during sync transaction. Undo via compensating mutation and current version check; never rewind unrelated changes.

Energy normal/high/low adjusts discretionary minutes, max effort and domain weights, not protected intervals; user can edit preferences. Daily/weekly mode changes are explicit. Suggest rescheduling vs silent roll-forward; leave backlog in inbox.

## 6. Persistence, sync and conflict flow

Local-only mode: Dexie connection per workspace UUID; no auth network. On explicit sync enrollment bind local workspace UUID to authenticated owner's server workspace. Preview existing cloud data and local upload; choose import as new/local-to-cloud or start from cloud; never merge by accident. Account switch uses isolated DB namespace; sign-out clears auth state and removes cached cloud workspace only by explicit choice.

~~~mermaid
sequenceDiagram
  participant UI
  participant Repo as Local repository
  participant DB as Dexie
  participant S as Sync worker
  participant API as /api/v1
  participant PG as PostgreSQL
  UI->>Repo: Validated create/update/delete
  Repo->>DB: Transaction record + outbox if sync-enabled
  DB-->>UI: Committed local state
  S->>DB: Read pending ordered batches
  S->>API: Push batch id, base versions, mutations
  API->>PG: Auth + RLS + idempotent scoped transaction
  alt Valid
    PG-->>API: Committed new versions and change cursor
    API-->>S: Acknowledged versions
    S->>DB: Mark ack and reconcile local versions atomically
  else Conflict or invalid
    API-->>S: Conflict snapshot / validation failure
    S->>DB: Preserve outbox and conflict record
    S-->>UI: User-visible resolution required
  end
  S->>API: Pull after exclusive cursor
  API->>PG: Read ordered workspace change log
  PG-->>S: Committed changes / next cursor
  S->>DB: Apply unaffected changes; preserve dirty conflicts; update cursor atomically
~~~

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

~~~text
pratyaksh-os/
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
~~~

Use an installable service worker build method compatible with selected Next version; generated worker path derived at build not a copied obsolete snippet. Keep root docs alongside AGENTS.md for coding agents. No actual private study plan committed to Git. Collocate feature tests or central tests consistently.

## 9. Quality attributes and ADRs

Decision log to maintain in this file: date, decision, alternatives, evidence, impact, follow-up. Revisit local-first sync if user needs multiple devices immediately; prioritize deterministic engine and recoverable local persistence. Performance: lazy-load routes/calendar/charts, virtualize long topic lists, query indexes, small bundles; measure against TESTING.md. Reliability: outbox limits, backoff, explicit conflicts, backups; service worker update prompt if migration risk. Privacy: no default telemetry, sensitive data isolated, user-scoped server operations. Production rollout stages separate from development; deployment spec is authoritative.
