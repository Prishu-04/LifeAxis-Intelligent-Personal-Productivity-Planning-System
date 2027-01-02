# Pratyaksh OS 2027 — API Documentation

Version 1.0 (contract draft) | REST JSON /api/v1 | Canonical field names: DATABASE_SCHEMA.md | Server boundary: ARCHITECTURE.md | Privacy: SECURITY.md

## Phase 06 implemented routes

The following supersedes draft auth and sync examples below. All requests except health require `X-LifeAxis: 1`. POST requires the configured Origin. Send JSON with `Content-Type: application/json`. Responses carry `request_id` and either `data` or `error.code`. Sync disabled returns 503. A missing session returns 401. Account mismatch returns 403 and an inaccessible workspace returns 404.

- POST `/api/v1/auth/code` accepts email, `/auth/verify` accepts email and token, `/auth/refresh` and `/auth/logout` use HttpOnly cookies. No signup or external authorization.
- GET `/api/v1/session` returns `user_id`, `email`, `workspace_ids`. Include `X-LifeAxis-Account` matching the session for all workspace calls.
- POST `/api/v1/workspaces` accepts `id` and `consent=true`. The initial batch supplies settings and records.
- POST `/api/v1/workspaces/:id/sync/push` accepts `pushPage` in `src/domain/sync.ts`. Send zero-based pages in order, at most 100 operations each. Retry from page zero with unchanged batch UUID and content. Responses contain `staged` or a receipt. A 409 requires inspecting the error code before retrying.
- GET `/api/v1/workspaces/:id/sync/pull?after=&limit=100` returns `pullPage`. Treat cursors as opaque. Download all pages before applying. A 410 requires recovery from an intact copy. No automated reset.

## 1. API model

All normal personal CRUD works through a local repository: no unnecessary HTTP dependency. Optional cloud operations use versioned REST endpoints, authenticated same-origin session and user-scoped Postgres transactions/RLS. Do not implement separate inconsistent CRUD APIs for every page. The same schemas power local use cases and cloud sync entity validation. Endpoint tests in TESTING.md. Wire JSON snake_case, UUIDs, UTC RFC3339 for instants, YYYY-MM-DD for dates, integer minor currency units, integer minutes. Reject unknown fields for mutations; tolerate additive read fields only within compatible schema version. No API keys in client.

### Conventions

- Content-Type application/json; Accept application/json. Successful response envelope: {"data": ..., "request_id": "..."}; errors: {"error":{"code":"...","message":"...","details":{...}},"request_id":"..."}.
- All workspace endpoints require authenticated owner, verified server session, CSRF protection/origin check for state-changing cookie requests. User identity is derived from verified auth, never body. Workspaces are scoped by path and RLS; do not leak another owner's existence (404).
- Limits: initial request body 1 MiB for JSON mutations, 100 ops/batch; cap per-entity payloads; pull default 100/max 500; snapshot export bound set using representative dataset (starter cap 20 MiB/50k records); no file upload endpoint v1. Return 413 for excess, never silently truncate atomic operations. Allow compatible batching, import preview local, explicit recovery path if size exceeds snapshot.
- Server only generates request_id, version, timestamps and cursor; local writes validate semantic rules first. Retry transient failure with backoff; same batch ID/body retry only. Version mismatch and constraints require resolution.
- Errors/logging never include sensitive raw payloads or credentials. Use Cache-Control: no-store on private responses. CORS restricted to intended origin. Rate limit by authenticated owner and route; 429 + Retry-After.

## 2. Local application contract

Indicative TypeScript signatures; implement using shared typed entity registry so invalid field combinations fail at compile/runtime.

~~~ts
type RecordType = keyof EntityMap; // generated registry from DATABASE_SCHEMA.md
type Mutation = {
  entity_type: RecordType;
  record_id: string;
  action: 'create' | 'update' | 'delete';
  base_version: number;
  fields?: Record<string, unknown>; // narrowed by action/entity validators
};
interface Repository {
  get<T extends RecordType>(type:T, id:string): Promise<EntityMap[T] | null>;
  list<T extends RecordType>(type:T, query: ListQuery<T>): Promise<Page<EntityMap[T]>>;
  commit(batch: LocalCommandBatch): Promise<LocalCommitResult>;
}
~~~

EntityMap and ListQuery are implementation types, not loose string/unknown in final source. Batch command includes workspace_id, expected local revisions, logical operation id, typed fields; repository validates cross-entity references and constraints and writes records/outbox together. List filters typed per entity (status, domain, relationship IDs, search, local date range, sort and cursor) and defaults to excluding tombstones. Use local transactions for create/complete/edit/archive/trash/restore, goal check-ins, focus interval changes, attendance, study mastery, transfer pairs and import. No UI direct writes to Dexie/Supabase.

Pure use cases:
- parseQuickAdd(text, now, timezone, domains) -> draft + ambiguous[]; no write.
- proposePlan(input, now) -> proposal {proposal_id, generated_at, input_revisions, changes, unscheduled, warnings, capacity_min}; changes {record_id, action, previous?, next, expected_local_revision}; unscheduled {task_id, remaining_min, reason}; applyPlan(proposal, approved_ids) -> commit/revalidate; undoPlan(id) -> compensating batch or conflict.
- startFocus/pause/resume/end -> timestamp interval updates; one active guard; no tick persistence; no duplicate on retry.
- recordMastery(topic_id,evidence,review_date) -> validated state transition; no automatic mastery.
- calculateAnalytics(range, timezone, entities) -> derived metrics, denominator and warning metadata.
- previewImport(file,workspace) -> mapped drafts, errors, duplicates, checksum; commit selected valid rows with snapshot.
- previewRestore(archive) -> schema/references/counts/conflicts; restore new workspace by default.
- searchLocal(query, scopes, filters) -> ranked typed IDs/titles; private scopes off unless opted in.

## 3. HTTP endpoint catalog

All paths relative to /api/v1. OPTIONAL means disabled unless user enables feature/credentials. No core operation depends on them.

| Method | Route | Auth | Purpose / successful data |
|---|---|---|---|
| GET | /health | public | minimal {status:"ok",api_version:"v1"}; no env/secrets |
| GET | /session | required | {authenticated:true, user_id, workspace_ids}; 401 otherwise |
| GET | /workspaces | required | owner's active workspace summaries (paginated if needed) |
| POST | /workspaces | required | bind confirmed local workspace UUID, name, timezone, locale, currency, week_start, enabled_modules, settings; creates cloud workspace; 201 |
| POST | /workspaces/:id/sync/push | required | transactional idempotent mutation batch; receipts/new versions |
| GET | /workspaces/:id/sync/pull?after=CURSOR&limit=100 | required | committed ordered changes, next_cursor/has_more |
| GET | /workspaces/:id/sync/snapshot | required | consistent active records/tombstones required for reconcile, watermark cursor/schema version; no secrets |
| POST | /workspaces/:id/assistant/propose | required + opt-in | structured suggestion only; 200 |
| POST | /workspaces/:id/integrations/:provider/connect | required + opt-in | OAuth authorization URL with one-time state/PKCE; user navigates |
| GET | /integrations/:provider/callback | required | verify state, issuer/account, PKCE, store encrypted scoped tokens, redirect allowlisted internal settings URL |
| POST | /workspaces/:id/integrations/:provider/preview | required + connected | paginated read-only import drafts; no domain mutation |
| POST | /workspaces/:id/integrations/:provider/disconnect | required | revoke/delete credentials when possible; report result |

Cloud workspace deletion via authenticated owner-only push workspace soft-delete after explicit confirmation, disabling subsequent normal access; permanent deletion follows SECURITY.md verified purge procedure separately. Configure Auth through supported Supabase auth flow (no custom password endpoint); verify current official integration documentation when implementing. Local-only workspace creation requires no HTTP call.

## 4. Workspace bootstrap

POST /workspaces body:
~~~json
{"id":"9d55ef3b-0f33-4d21-a821-395a4be2f289","name":"My planner","timezone":"Asia/Kolkata","locale":"en-IN","currency":"INR","week_start":1,"enabled_modules":["tasks","calendar","study"],"settings":{"theme":"dark","buffer_min":10}}
~~~
Validate settings full schema/defaults, UUID and owned namespace. Return 201 with workspace summary and version=1; repeated identical enrollment from same owner returns existing summary (200), no overwrite; mismatching existing workspace or ID owned elsewhere -> conflict/generic not-found as appropriate. No upload of domain content here. User explicitly selects modules/data at sync enrollment; local-only excluded records not queued.

## 5. Push and pull contract

POST /workspaces/:id/sync/push:
~~~json
{
  "schema_version": 1,
  "device_id": "7f76bc40-524f-4ada-84f9-352073edd125",
  "batch_id": "439634cc-bbef-4cee-934b-dabbe053b33a",
  "operations": [
    {
      "entity_type": "tasks",
      "record_id": "4ce480fb-ae10-49a9-88d8-57c5321a8586",
      "action": "create",
      "base_version": 0,
      "fields": {
        "title": "Review probability",
        "status": "todo",
        "priority": "p1",
        "estimated_min": 60,
        "energy_demand": "normal",
        "splittable": true
      }
    }
  ]
}
~~~

Example omits optional/defaulted fields. For create validate full schema/defaults, base_version=0, new record ID. Update fields are typed partial patch with explicit null to clear; base_version must equal current server version. Delete soft sets tombstone, base_version required, no fields. Restore tombstone is explicit update with special authorized restore action flag in fields (validate allowlisted restore_deleted=true; do not accept arbitrary deleted_at); verify references, reject when purged. Workspace special record: entity_type workspaces, record_id equals path, update allowed settings only; soft delete confirmation flow. One operation per record per atomic batch; dependencies topologically ordered; server validates linked records and multi-record constraints. Entire batch applies or none, including multi-entity plan and transfer pair. Client never sends owner_id/version/created_at/updated_at/deleted_at as writable fields. Server uses workspace lock plus auth transaction; stores batch receipt and ordered change events with committed versions. Duplicate same batch/hash returns same result; hash mismatch returns 409. No partial transaction acceptance.

Success 200:
~~~json
{"data":{"batch_id":"439634cc-bbef-4cee-934b-dabbe053b33a","results":[{"entity_type":"tasks","record_id":"4ce480fb-ae10-49a9-88d8-57c5321a8586","version":1,"updated_at":"2027-01-01T04:00:00Z"}],"committed_cursor":"opaque-workspace-cursor"},"request_id":"req_example"}
~~~
Do not advance pull cursor to committed_cursor on push; client may have unseen remote changes. Acknowledge local causal ops, then pull from stored exclusive cursor.

Conflict 409:
~~~json
{"error":{"code":"VERSION_CONFLICT","message":"Record changed on another device.","details":{"batch_id":"439634cc-bbef-4cee-934b-dabbe053b33a","conflicts":[{"entity_type":"tasks","record_id":"4ce480fb-ae10-49a9-88d8-57c5321a8586","base_version":1,"server_version":2,"server_record":{"title":"Review statistics","version":2},"reason":"version_mismatch"}]}},"request_id":"req_example"}
~~~
Illustrative abbreviated server_record; actual returns complete authorized record or tombstone for resolution. Also reason missing/deleted, schedule_overlap, duplicate_active_focus, constraint_violation, idempotency_mismatch. Keep local changes and require explicit resolution; submit resolution with new batch ID and current base versions. Never auto-resurrect deleted row.

GET /workspaces/:id/sync/pull?after=CURSOR&limit=100:
~~~json
{"data":{"schema_version":1,"changes":[{"cursor":"opaque-1","entity_type":"tasks","record_id":"4ce480fb-ae10-49a9-88d8-57c5321a8586","version":2,"action":"upsert","record":{"id":"4ce480fb-ae10-49a9-88d8-57c5321a8586","title":"Review statistics","version":2}}],"next_cursor":"opaque-1","has_more":false},"request_id":"req_example"}
~~~
Abbreviated record example; production full validated record including workspace_id/common fields. Delete uses action delete and tombstone record. Cursor is opaque, scoped to workspace, monotonic committed sequence. Client applies ordered page and saves next_cursor in same local transaction; if dirty local record, persist conflict and remote payload while retaining local. First cursor is empty; expired cursor returns 410 CURSOR_EXPIRED -> snapshot reconcile. Never lose unpushed outbox. GET snapshot returns {"schema_version":1,"workspace":{...},"records":{"tasks":[...],...},"watermark_cursor":"..."} at consistent point; exclude local-only data and secrets, verify upper bounds, retry/resume supported recovery path if oversized. Snapshot not an implicit overwrite.

## 6. Optional assistant contract

POST /workspaces/:id/assistant/propose:
~~~json
{"intent":"parse_task","user_text":"Review GATE linear algebra for 45 minutes tomorrow","context":{"timezone":"Asia/Kolkata","local_date":"2027-01-01","selected_domain_labels":["GATE"]},"context_consent":true}
~~~
Supported intents parse_task, propose_schedule, weekly_review, research_summary (user-provided text only), prioritize. Allowlisted bounded context per intent: user text, chosen labels/IDs, relevant available windows, estimates, dates, aggregate metrics, user-selected excerpts. Never send full journal, finances, private feedback, credentials, or entire workspace by default. Explicit selected scope and server opt-in required; strict JSON schema output (kind, drafts, explanations, warnings, requires_confirmation=true, proposal_id). No arbitrary tool/SQL execution or writes. Validate date/IDs/invariants again locally before showing suggestions. Schedule results are advisory preferences fed into deterministic engine, not direct writes. Abort/time limit and response validation; if disabled/unavailable return clear error with local fallback. AI output must not invent learning, experiments, scores, appointments or dates.

## 7. Integration and reminder flows

Providers google-calendar and github (allowlist only). connect requires confirmed scopes and requested return route allowlisted, creates short-lived single-use OAuth state and PKCE; callback checks session and state, never accepts arbitrary redirect. preview request body date range <=90 days for calendar, selected repositories/page cap for GitHub; return source keys, draft blocks or repo metadata, warnings and pagination. UI maps external DTO into local entities and validates import; no outbound event creation or code posting. Disconnect removes local binding/server token, attempts upstream revoke if supported, reports limitations; existing imported entries remain until user deletes. Do not claim continuous background sync. In-app notifications derived locally, feature-detect browser permission, never request on page load; no push service in v1.

## 8. Error codes

| HTTP | Code | Client action |
|---|---|---|
| 400 | BAD_REQUEST | Correct malformed JSON/query |
| 401 | UNAUTHENTICATED | Pause sync, sign in without losing local changes |
| 403 | FORBIDDEN / FEATURE_DISABLED | Stop optional feature, review permissions |
| 404 | NOT_FOUND | Generic missing/unauthorized resource |
| 409 | VERSION_CONFLICT / CONSTRAINT_CONFLICT / IDEMPOTENCY_MISMATCH | Preserve and resolve; never blind retry |
| 410 | CURSOR_EXPIRED | Snapshot reconciliation |
| 413 | PAYLOAD_TOO_LARGE | Chunk compatible batches or local export |
| 422 | VALIDATION_FAILED / SCHEMA_UNSUPPORTED | Field details / migrate; no mutation |
| 429 | RATE_LIMITED | Respect Retry-After, jitter |
| 500 | INTERNAL_ERROR | Generic error + request ID; retry guarded |
| 502/503 | PROVIDER_UNAVAILABLE | Fallback to local; bounded retry |

## 9. API verification

Contract tests cover JSON shapes, unknown enum, cross-workspace ownership, base version, idempotency and hash mismatch, all-or-none mutations, create/update/delete/explicit restore, cursor ordering/pagination and expiry, corrupt/oversize body, auth/CSRF, assistant schema/consent/timeout, OAuth state replay/redirect restriction, no private cache. Generate OpenAPI 3.1 artifact from shared validated route schemas during build (not an eleventh delivered file now); check drift in CI.
