# LifeAxis One 2.0 — System and Software Architecture

**Status:** Proposed upgrade of the existing GitHub/Vercel project, not a new implementation. **Version:** 2.0.

## 1. Decisions and constraints

Retain Next.js App Router, strict TypeScript, React, Tailwind/shadcn, Lucide, Motion, FullCalendar/dnd-kit, IndexedDB/Dexie, pnpm, Vitest/Playwright and GitHub Actions. Supabase Auth/PostgreSQL is opt-in. Vercel is the app deployment platform. Inspect actual dependency versions and contracts first; pin compatible versions and use existing package scripts. Keep one modular monolith; no additional infrastructure unless measured need and owner approval. Do not add a parallel Python backend just for AI. Serverless jobs must be bounded; durable queue state lives in database, not in memory.

```mermaid
flowchart TB
    U[Browser / installed PWA] --> P[Next.js App Router UI]
    P --> A[Feature application services]
    A --> D[Pure domain rules and scheduler]
    A <--> L[(Dexie / IndexedDB)]
    L --> O[Optional local outbox]
    O <-->|Authenticated HTTPS| API[Next.js Route Handlers on Vercel]
    API --> AUTH[Supabase Auth]
    API --> PG[(Supabase Postgres with RLS)]
    API --> C[Connector service]
    C --> V[Server-only encrypted token vault]
    C <--> EXT[Google / Microsoft / GitHub / permitted APIs]
    PG --> J[Durable sync and AI jobs]
    J --> C
    J --> AI[Approved LLM provider]
    AI --> VAL[Schema and evidence validation]
    VAL --> PG
    P --> SW[Service worker: cache shell only]
```

### Layer contracts
Presentation → application/use cases → pure domain + ports. Adapters implement ports. Domain has no React, browser, database or LLM dependencies. Use injected clock, ID, timezone and provider interfaces. No cross-feature direct database writes; canonical task/event records referenced by typed IDs. Zustand or existing stores hold temporary UI state only. Dexie repository hooks derive actual record state. Existing local records remain authoritative until explicit cloud enrollment.

## 2. Local/cloud authority and data migration

- Local-only: IndexedDB and versioned backups. Service worker caches static shell, not private API responses. Explain device eviction/shared-profile risk. No cloud reads, auth or keys necessary.
- Cloud-enabled: server serializes accepted canonical mutations, local replica is optimistic/offline. First sync preview existing records and destination; explicit owner consent. Outbox uses operation UUID, expected record revision, workspace ID, mutation payload and timestamp. Per-record optimistic check; atomic local change + outbox. Server deduplicates operation IDs, validates tenant, stores change cursor and tombstone. Client pulls ordered pages; on conflict retain both versions and ask user; never last-write silently for events or journal.
- Migrate Dexie incrementally, preserve IDs and import old backup formats; test realistic synthetic pre-upgrade databases; export before migration. Backward-compatible server migration before clients; reversible feature flags and restore/export plan. Do not delete old stores until migration verified.
- Provider calendar events: provider remains authoritative for external event fields; local mapping overlays source metadata and links. Local-only events remain local unless explicitly published. Never copy external records into writable local records silently.

## 3. Proposed logical schema (adapt existing entities and migrations)

| Entity | Important fields / invariants |
|---|---|
| workspaces, memberships | owner_id, workspace_id, locale, timezone, week_start; owner-only initially |
| tasks, goals, events, focus_sessions | stable id, workspace_id, version, timestamps, domain/status, typed references; existing invariants |
| events | kind, start/end instant or exclusive date-only range, timezone, recurrence, parent/exception, source connection id nullable |
| external_connections | id, workspace_id, actor_id, provider, external_subject_id, display label, granted scopes, status, created_at, last_sync_at, revoked_at; unique actor/provider/subject |
| provider_secrets | connection_id, encrypted token envelope, key_version, expiry, rotation state; private server-only schema; no browser Select |
| provider_objects | workspace_id, connection_id, resource_type, external_id, external_version/etag, minimal metadata, fetched_at, deletion flag; unique connection/resource/id |
| sync_cursors | connection_id, resource scope, cursor, checkpoint, last success, error code; atomic page completion |
| sync_jobs | id, workspace, connection, action, dedupe_key, state, attempt, not_before, lease_until, result_ref; bounded retries; dead letter |
| event_links / task_source_links | canonical local id, external object id, relation; no orphan access, no duplicate links |
| mail_cache | connection_id, external thread/message ids, allowed metadata, optional fetched body with retention, classification; no attachments unless requested |
| dashboard_layouts | workspace_id, breakpoint, widget_type, configuration, order/size; validate allowed widgets |
| daily_targets / roadmap_items / habits | preserve existing typed references; progress derived from real user records |
| ai_proposals | id, workspace, context refs, action schema, model/version, created/expiry, approval status, expected revision, validation outcome |
| audit_events | actor, workspace, action type, target ref, outcome, time; redact private payloads/token contents |
| operation_log / change_log | unique operation UUID, monotonic workspace sequence, revision/tombstones; authorize all reads |
| subscriptions / preferences | notification opt-in, quiet hours, visibility, AI scopes, retention; no secrets |

Keep RLS on user-facing data. Use ownership membership checks with workspace_id derived from authenticated actor, no trusting client user IDs. Service-role access confined to reviewed server tasks; restrict direct PostgREST exposure of token storage. Encrypt token envelope using server-side authenticated encryption / managed key service with separation of ciphertext and key, key version and rotation. No encryption key in public env or DB row. Session cookies secure, HttpOnly when appropriate, SameSite, production HTTPS. Apply migration tests, foreign keys, uniqueness, indexing by tenant/time, and transaction tests. Journals do not sync unless separately opted in.

## 4. HTTP contracts (proposed, reconcile with existing API)

All /api/v1 routes have versioned input validation, response schema, authenticated actor where required, structured safe errors, request ID and appropriate rate limits. Do not expose provider credentials or raw backend errors.

| Endpoint | Purpose |
|---|---|
| GET /health | Minimal health; no secrets or personal data |
| POST /sync/push; GET /sync/pull?cursor=... | Dedupe batch changes, conflicts, cursor checkpoints |
| GET /connections | Safe card metadata/scopes/status |
| POST /connections/:provider/start | Bind state, PKCE where supported, redirect URI, workspace and desired scopes to session |
| GET /connections/:provider/callback | Verify one-time state/code and exchange server-side, protect replay and fixated accounts |
| POST /connections/:id/sync | Authorize, enqueue bounded sync; return status/job ID |
| DELETE /connections/:id | Revoke upstream where supported, delete token/cache per scope; isolate other accounts |
| GET /inbox; GET /inbox/:id | Paginated metadata and requested permitted detail |
| POST /calendar/proposals | Validate candidate move, conflict/protected rules and external write needs |
| POST /calendar/proposals/:id/confirm | Compare revision/etag, authorize scope, commit idempotently, return outcome/undo availability |
| GET /developer/activity | Source aware activity, rate limits and last fetched |
| POST /assistant/proposals | Explicit source selection, validated action-free LLM response |
| POST /assistant/proposals/:id/confirm | Re-validate authority/revision and user-confirmed action; never accept arbitrary AI tool name |
| GET /jobs/:id | Owner-scoped job state |
| POST /webhooks/:provider | Verify signatures/challenge, dedupe delivery IDs, enqueue minimal work |

## 5. Connector adapter and sync

Use typed registry or port: provider capabilities, authorization start/callback, list resources, incremental fetch, explicit write (if authorized), revoke, health. Capability flags are truthful per account. Every connection instance has a unique provider subject, scoped grants and independent cursor/state. Never ask users to upload session cookies or passwords. Login identity is separate from integration permission.

- Google Calendar: choose calendars, read first, separate write grant; use incremental syncToken where applicable, persist next token only after successfully processing all pages, handle invalidation with controlled full resync. Use event ID, ETag/revision and recurrence scope; respect online-only provider write; failure restores previous UI state or shows pending conflict.
- Gmail: read access only when approved; metadata first, fetch message content on demand; thread/source links, no automatic drafts/sending/deleting. Scope selection and verification may require restricted scope review/security assessment depending use and storage. User consent for AI processing is separate; comply with Workspace user data policy, no unauthorized model training. Apply per-mailbox cache TTL and delete as required on disconnect.
- Outlook: delegated Microsoft Graph permissions, separate account, calendar/mail delta where supported; verify provider/version and consent in implementation.
- GitHub: GitHub App or authorized supported API with narrow repo selection/read-only permissions; webhook verified and deduplicated, respect rate limits. Public activity is not evidence of private access.
- LeetCode: no verified general-purpose integration API from review. Implement transparent manual/permitted import, link profile, mark stale/last imported. No prohibited scraping, unofficial private endpoint bypass or copied session tokens.
- Drive/Tasks/optional connectors: selected files/resources only; verify provider official docs and scope policy. No access to whole account by inference.
- Job processing on Vercel: signed scheduler invocation or triggered bounded requests, durable database lease + retry with jitter; inspect Vercel plan/schedule and execution constraints before adopting. No long-running worker assumed. Rate limits respected; actual sync cadence disclosed. No polling when disconnected.

## 6. Axis AI architecture

Source permission manager → select minimum authorized context → redact unnecessary identifiers → prompt builder marking emails/documents as untrusted data → server LLM adapter → strict schema validation → evidence/reference integrity and deterministic policy checks → preview → user confirmation → application service. No model direct DB access. No tool operation executed by prompt text. Allowlist read and proposal tools; confirmations are signed/session-bound and expire. Reject invalid IDs, stale revision or missing scope. Separate system instructions from retrieved content. Limit tokens/time/budget and retry; deterministic fallback without key. Semantic indexing opt-in; ownership filters before retrieval; delete vectors on revocation. AI evaluation fixture suite includes malicious email, calendar conflicts, ambiguous dates, unsupported tasks, hallucinated references and stale proposals.

## 7. Security and failure modes

Threats: cross-account leakage, CSRF/OAuth mix-up, webhook spoofing, token disclosure, XSS from mail/HTML, injection from retrieved text, offline evictions, replay and double writes, provider quota, key compromise. Mitigations: account-bound state/grants, allowlisted redirect destinations, CSP/sanitization, no dangerous mail HTML/raw remote image loading by default, secret vault, RLS, idempotence, encrypted transit, audit metadata, recovery paths, no secrets in telemetry, synthetic preview. Disconnect cancels pending jobs, revokes provider grant when possible, deletes local/cloud cache per advertised policy and preserves intentionally created local tasks unless user chooses deletion. Test two users and two accounts in same workspace.

## 8. Vercel deployment and environments

GitHub main = reviewed source; PRs build Vercel Preview with synthetic data and staging provider callbacks only. Use separate Supabase projects/keys and OAuth clients for production and staging where practical. Production use fixed HTTPS callback origin, not arbitrary preview domains. Verify environment variable names against .env.example; proposed server-only secret names include GOOGLE_CLIENT_SECRET, MICROSOFT_CLIENT_SECRET, GITHUB_APP_PRIVATE_KEY, TOKEN_ENCRYPTION_KEY and OPENAI_API_KEY (rename to existing conventions as appropriate). Only public URL/publishable key under NEXT_PUBLIC_. Feature flags APP_SYNC_ENABLED / APP_INTEGRATIONS_ENABLED / APP_AI_ENABLED off until actual configuration. Vercel deployment is not a private-data backup. Use migration order, post-deployment smoke checks, rollback tested, release tags and accurate README. Do not configure external credentials or deploy without owner approval.

## 9. Verification gates

Run existing lint/typecheck/unit/contract/build/e2e commands; add targeted migration, planner, connector isolation, webhook, OAuth callback, outbox and RLS tests. Test no-config local mode. Mock provider failures deterministically; separately require owner-approved live smoke before claiming integration support. Measure performance with lab/device conditions and document actual results. Use official docs at build time: https://developers.google.com/workspace/calendar/api/guides/sync ; https://developers.google.com/workspace/gmail/api/auth/scopes ; https://developers.google.com/workspace/workspace-api-user-data-developer-policy ; https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/choosing-permissions-for-a-github-app ; https://learn.microsoft.com/graph/overview ; https://leetcode.com/terms/ ; https://vercel.com/docs .
