# Pratyaksh OS 2027 — Database Schema & Data Contracts

Version 1.0 | Proposed PostgreSQL + Dexie mirrored logical schema | Companion: ARCHITECTURE.md, API_DOCUMENTATION.md, SECURITY.md

## Phase 06 implementation

`supabase/migrations/202701020001_sync.sql` defines the deployed shape to use after approval. Private `lifeaxis.workspaces` stores the owner and sequence. A composite foreign key restricts `memberships` to that owner. `change_log` keeps each record version including tombstones. `operation_log` keys receipts by workspace and batch UUID. `upload_pages` holds incomplete uploads, pruned on subsequent pushes after 24 hours. RLS applies to all five tables. The remaining normalized cloud model below is a proposal.

Dexie v7 adds `sync_state` and an outbox index on device and order. Legacy outbox entries are retained without enrolling them. JSON archive format stays at v4.

## 1. Storage model and conventions

PostgreSQL is optional authenticated cloud source for committed server versions. IndexedDB/Dexie is local source for UI (including offline unacknowledged writes). All syncable entities use the same stable snake_case record fields in storage and wire. UI view models may use camelCase. Use Zod validators in src/domain/schemas; infer TypeScript types. Money integer minor units (paise); durations integer minutes, weight numeric kg, timestamps RFC3339 UTC, date-only YYYY-MM-DD in configured timezone; week starts Monday but configurable. IDs UUID generated on client. Empty vs unknown explicit null rather than false/0. Every field below required unless marked ?; default values applied by validator and schema migration. All title/name trim, nonempty <=200 chars; notes <=20k chars unless documented; bounded arrays, safe URL schemes. Unit strings length <=32; tags array max 30 normalized entries.

### Common columns for each syncable record (except workspaces)

| Column | Type | Rule |
|---|---|---|
| id | uuid PK | local-generated stable ID |
| workspace_id | uuid FK | tenant scope -> workspaces.id |
| version | bigint | server-owned positive increment, local unsynced record version 0; use safe integers on wire |
| created_at | timestamptz | set on create, server normalizes |
| updated_at | timestamptz | server on committed update; local pending UI separate |
| deleted_at | timestamptz nullable | soft deletion/tombstone; never resurrect implicitly |

Wire includes common columns; server derives workspace scope, rejects mismatches, controls version/audit times; never accepts client owner. Server constraints require UNIQUE(workspace_id,id) and composite FKs for linked records. Local metadata separate (_local_rev, dirty, pending op references); not sent to server. Private server-only records not mirrored.

### Enums

| Enum | Values |
|---|---|
| task_status | inbox, todo, in_progress, blocked, done, archived |
| task_priority | p0 (critical), p1 (high), p2 (normal), p3 (low) |
| block_kind | fixed, flexible, protected, actual |
| block_status | planned, completed, cancelled |
| energy | low, normal, high |
| planner_mode | normal, exam, placement, research |
| topic_status | not_started, learning, practising, mastered, revision |
| attempt_kind | gate_da, gate_cs, aptitude, dsa |
| attempt_result | unsolved, attempted, solved, reviewed |
| attendance_status | present, absent, excused |
| focus_status | running, paused, completed, abandoned |
| goal_status | active, paused, achieved, archived |
| goal_period | year, quarter, month, week, custom |
| project_status | planned, active, blocked, completed, archived |
| paper_stage | idea, literature_review, methodology, experiments, drafting, submitted, revision, accepted, published, archived |
| application_stage | shortlisted, applying, applied, assessment, interview, offer, rejected, closed |
| habit_log_state | tracked, skipped, rest |
| transaction_kind | income, expense, transfer_in, transfer_out |
| transport_mode | train, flight, car, bus, walk, other |

Use DB check constraints or PostgreSQL enums with explicit migrations. Reuse same enum sets on client/wire.

## 2. Core, planning and focus tables

Fields shown in addition to common columns. Type shorthand: text, bool, int, decimal, uuid, date, instant, json, enum. ? = nullable; arrays default empty. Links follow workspace composite FK; all custom constraints validated both local and server.

| Table | Fields | Integrity / usage |
|---|---|---|
| workspaces | id uuid PK, owner_id uuid? server-only (auth.users), name text, timezone text, locale text, currency text, week_start int, enabled_modules text[], settings json, version bigint, created_at instant, updated_at instant, deleted_at? instant | owner required in cloud; local owner null; settings typed below; name defaults Pratyaksh OS |
| domains | name text, slug text, color text, sort_order int, active bool | unique live workspace/slug; system default domains configurable |
| tasks | title text, description? text, domain_id? uuid, goal_id? uuid, project_id? uuid, parent_task_id? uuid, status enum, priority enum, estimated_min? int, earliest_at? instant, due_at? instant, due_date? date, completed_at? instant, energy_demand enum, splittable bool, tags text[], sort_order int, top_rank? int, top_date? date, checklist json | due_at xor due_date; top_rank 1–3 unique active per workspace/top_date; require top_date iff top_rank set; estimate positive <=1440; no parent cycle; completed_at required when done; checklist [{id,title,done}], max 100 |
| recurrence_rules | title text, timezone text, dtstart_local text, duration_min int, rule text, kind block_kind, domain_id? uuid, course_id? uuid, task_id? uuid, until_date? date | validated supported RFC5545 subset: FREQ daily/weekly/monthly, INTERVAL, BYDAY, BYMONTHDAY, COUNT or UNTIL; bounded by COUNT, UNTIL or until_date; <=3660; local datetime and IANA TZ; skip nonexistent local wall times |
| recurrence_exceptions | rule_id uuid, occurrence_key local date, action text (skip/replace), replacement_block_id? uuid | unique rule/occurrence; replace requires a matching rule/timezone override block; occurrence key is local date; ambiguous DTSTART is rejected and DST gaps are skipped |
| calendar_blocks | title text, kind enum, status enum, start_at? instant, end_at? instant, all_day bool, start_date? date, end_date? date, timezone text, domain_id? uuid, task_id? uuid, course_id? uuid, rule_id? uuid, occurrence_key? text, energy_demand enum, notes? text | timed start/end pair or all-day dates (exclusive), not both; end>start; recurrence pair unique if set; matching rule timezone; fixed/protected only user edits; actual blocks do not reserve planned time |
| availability_windows | weekdays int[], start_local text, end_local text, start_date? date, end_date? date, is_protected bool, label text | weekday 1–7 ISO, HH:mm, split cross-midnight, range inclusive; positive window |
| planner_checkins | local_date date, energy enum, mode enum, capacity_min? int, note? text | unique live workspace/local_date; capacity nonnegative, cap by real availability |
| focus_sessions | task_id? uuid, topic_id? uuid, domain_id? uuid, target_min int, status enum, intervals json, started_at instant, ended_at? instant | intervals [{start_at,end_at?}], sorted disjoint, at most one open when running; target positive; ended_at terminal; one active per workspace locally, cross-device conflict server |
| plan_changes | proposal_id uuid, applied_at instant, entries json, undone_at? instant | entries [{block_id,previous?,next?,result_version}], bounded audit/undo; no secrets |

Workspace.settings typed shape: theme dark/light/system, reduce_motion bool, daily_start/end HH:mm, buffer_min 0..120, min_chunk_min 5..120, scheduling_horizon_days 1..31, study_daily_budget_min 0..1440 (default 180), mode_weights map domain->positive coefficient, protected defaults, reminder quiet_start/end, notify_enabled, journal_search_enabled, dashboard_cards list, ai_enabled bool, sync_excluded_types allowlisted set, first_run_done bool. Local preferences may include sidebar/theme device override; distinguish settings synced vs device-only. No secrets.

Dexie v6 adds `settings.dashboard_layouts` to the local workspace. The optional archive field contains `desktop`, `tablet` and `mobile` arrays of `{id, size, hidden}`. Array position defines order. Each registered ID occurs once per array, at least one remains visible, and size is `standard` or `wide`. Mobile ignores widths. The legacy `dashboard_cards` field remains intact. The local workspace revision protects layout writes. No SQL migration.

Phase 05 uses the existing `operations` table for a single local `calendar-undo` entry containing the operation ID, expected calendar revision sum and inverse mutations. Regular operation identifiers remain UUIDs. The inverse and calendar view preferences are excluded from archives. Dexie stays at v6 and backup JSON stays at v4.

Phase 03 local archive schema v2 appends recurrence rules/exceptions, planner check-ins, plan changes, focus sessions and reserved roadmap/topic stores. v1 exports remain accepted and are normalized to empty Phase 03 collections before restore. Plan change snapshots retain only block fields, never operational revision rows.

## 3. Learning and university tables

| Table | Fields | Constraints |
|---|---|---|
| roadmaps | domain_id? uuid, title text, description? text, start_date? date, end_date? date, source_key? text | valid date range; source-key deduplication for imports |
| study_modules | roadmap_id uuid, title text, description? text, sort_order int, start_date? date, end_date? date, source_key? text | preserved source order |
| study_topics | module_id uuid, title text, description? text, sort_order int, source_key? text, status enum, difficulty? int (1–5), estimated_min? int, target_start? date, target_end? date, next_review? date, resources json, evidence? text, mastered_at? instant | date range; resources [{title,url}] restricted to HTTP(S); mastery requires 30+ character reflection and an independent solved/reviewed attempt with 30+ character notes, plus mastered prerequisites |
| topic_prerequisites | topic_id uuid, prerequisite_topic_id uuid | no self-edge, both topics must exist, directed acyclic graph |
| study_attempts | topic_id uuid, kind enum (gate_da/gate_cs/aptitude/dsa), source text, occurred_at instant, duration_min int, result enum, independent bool, questions_attempted? int, correct? int, marks? decimal, maximum_marks? decimal, complexity? text, notes? text | accuracy inputs are both null or both known; correct <= attempted; marks may be negative and cannot exceed maximum; DSA requires complexity |
| mock_tests | kind enum (gate_da/gate_cs/aptitude), title text, occurred_at instant, duration_min int, marks decimal, maximum_marks decimal, questions_attempted? int, correct? int, negative_marking bool, source text, notes? text | marks may be negative; marks <= maximum; accuracy inputs are both null or both known and accuracy is not displayed when attempted count is zero or unknown |
| semesters | title text, academic_year text, term text, start_date date, end_date date | valid inclusive range |
| courses | semester_id uuid, title text, code text, instructor? text, room? text, credits? decimal | semester reference required |
| attendance | course_id uuid, occurred_on date, status enum, scheduled_min int, notes? text | denominator is present + absent; excused excluded by default; no percentage until denominator is nonzero |
| assessments | course_id uuid, title text, kind enum, due_at? instant, due_date? date, task_id? uuid, status enum, marks? decimal, maximum_marks? decimal, notes? text | due fields exclusive; task link validated; negative marks permitted, marks cannot exceed maximum |

Use study_topic status distinct from task_status. Show learning coverage (started topics / all topics) separately from evidenced mastery (mastered topics / all topics), and show due revision separately. Task completion never implies mastery. DSA lessons and independent problem attempts remain separate evidence records.

Local schema v4 archives all Phase 05 entities. v1 task, v2 Phase 03 and v3 Phase 04 archives are accepted and normalized with empty later-phase collections. The IndexedDB v5 upgrade adds goal/check-in, project, research, opportunity and entity-link stores and indexes. Study imports accept passive HTML, CSV and strict version 1 JSON, require a preview, prepare a downloadable recovery snapshot, use SHA-256 plus source keys, skip duplicates, and never overwrite topic progress. No scripts or event handlers are executed. Goal hierarchy cycles, check-in uniqueness, entity link endpoints, DOI duplicates, deadlines and task references are checked at the local repository boundary.

## 4. Goals, research, career and projects

| Table | Fields | Constraints |
|---|---|---|
| goals | parent_goal_id? uuid, domain_id? uuid, title text, period enum, status enum, metric_unit? text, target_value? decimal, start_date? date, due_date? date, notes? text | no parent cycle, target>0 if numeric, date range |
| goal_checkins | goal_id uuid, local_date date, value? decimal, note? text | unique goal/date; values cumulative snapshots (not summed); latest <=date |
| projects | title text, description? text, status enum, domain_id? uuid, repo_url? text, doc_url? text, start_date? date, due_date? date, blockers? text | valid URLs/dates; project tasks use tasks.project_id |
| papers | title text, field? text, abstract_notes? text, stage enum, project_id? uuid, next_task_id? uuid, notes? text | project/task references |
| literature_items | paper_id uuid, title text, authors? text, year? int, doi? text, url? text, notes? text, read_at? instant | unique non-null DOI per paper; URL protocol allowlist |
| experiments | paper_id uuid, title text, status text (planned/running/completed/failed), parameters json, results json, run_at? instant, artifact_url? text, notes? text | JSON size capped, no invented result, allow repeated runs as separate rows |
| research_assets | paper_id uuid, experiment_id? uuid, kind text (figure/dataset/code/document/other), label text, url text, notes? text | link-only v1; no arbitrary file upload |
| conference_submissions | paper_id uuid, venue text, venue_url? text, deadline_at? instant, deadline_date? date, event_start? date, event_end? date, location? text, format? text, fee_minor? int, currency text, status text (shortlisted/preparing/submitted/revision/accepted/rejected/withdrawn), submission_ref? text, task_id? uuid, notes? text | amount nonnegative, explicit currency and deadline; no assumption of acceptance |
| research_feedback | paper_id uuid, received_at instant, author_label? text, note text, task_id? uuid | follow-up optional |
| opportunities | company text, role text, source_url? text, stage enum, deadline_at? instant, deadline_date? date, location? text, resume_url? text, requirements json, notes? text, next_task_id? uuid | deadline xor; requirements [{skill,status,note?}], status self-reported |
| application_events | opportunity_id uuid, kind text (apply/assessment/interview/followup/decision), scheduled_at? instant, local_date? date, outcome? text, task_id? uuid, notes? text | date/instant mutually exclusive |

Tasks link to other specialty records through their task references or entity_links below. Deleting a linked record must warn and soft-delete/detach only by explicit scope; no orphaned dependency or silent cascade of user content.

## 5. Personal life and support tables

| Table | Fields | Constraints |
|---|---|---|
| habits | title text, domain_id? uuid, weekdays int[], target decimal, unit text, start_date date, end_date? date, active bool | target>0; scheduled days denominator only |
| habit_logs | habit_id uuid, local_date date, value? decimal, state enum, notes? text | unique habit/date; tracked requires nonnegative value, rest/skipped separate |
| workout_plans | title text, weekdays int[], exercises json, active bool, notes? text | ordered exercise templates, units explicit kg/reps/min |
| workout_sessions | plan_id? uuid, title text, local_date date, started_at? instant, ended_at? instant, notes? text | end>start when both |
| workout_sets | session_id uuid, exercise text, set_number int, reps? int, weight_kg? decimal, duration_sec? int, notes? text | nonnegative values; unique session/exercise/set |
| journal_entries | local_date date, title? text, body text, mood? int (1–5), tags text[] | multiple entries/day allowed; no cloud upload excluded unless selected per consent policy (see SECURITY.md); journal disabled in search by default |
| finance_accounts | label text, opening_minor int, currency text, active bool | manual ledger labels only; no credentials; v1 INR accounts |
| finance_categories | name text, kind text (income/expense), color text | unique name/kind |
| trips | title text, destination text, start_date date, end_date date, transport enum, budget_minor? int, currency text, notes? text | valid range; v1 INR; costs derived from linked expense transactions |
| finance_transactions | account_id uuid, category_id? uuid, trip_id? uuid, kind enum, amount_minor int, currency text, local_date date, description text, transfer_pair_id? uuid | positive amount; INR v1; transfer pair must have one in/out, same currency/amount/different accounts; atomic, no category/trip on transfer; expense can link trip |
| budgets | category_id uuid, month_start date, limit_minor int, currency text | month_start first day, unique category/month/currency; positive |
| entity_links | from_type text, from_id uuid, to_type text, to_id uuid, relation text | allowlisted syncable entity types; validate endpoints live/same workspace, unique edge |
| import_runs | source_kind text, source_checksum text, started_at instant, completed_at? instant, summary json, status text (previewed/committed/failed/rolled_back) | provenance, caps; no raw file includes |
| import_keys | source_kind text, external_key text, entity_type text, entity_id uuid, import_run_id uuid | unique workspace/source_kind/external_key/entity_type; map to existing rows |
| reminders | task_id? uuid, calendar_block_id? uuid, title text, due_at instant, state text (pending/dismissed/snoozed), snoozed_until? instant | user or derived actionable reminder; no promise closed delivery |

## 6. Operational metadata (not normal user record types)

| Location | Table | Fields / purpose |
|---|---|---|
| Local Dexie | outbox | batch_id UUID PK, ops JSON typed, created_at, attempt_count, next_retry_at?, state pending/sending/conflict/failed, last_error? |
| Local Dexie | sync_state | workspace_id, account binding?, last_cursor?, device_id, status, last_success_at?, schema_version |
| Local Dexie | conflicts | id, batch_id, entity_type, record_id, local_payload, remote_payload?, reason, created_at, resolution? |
| Local Dexie | device_preferences | workspace_id, theme?, notification_permission_state, sidebar_collapsed, last_route |
| Cloud | change_log | workspace_id, seq bigint, entity_type, record_id, version, payload JSON, committed_at; PK workspace/seq; monotonic allocation inside workspace row-lock transaction so commit order/cursor cannot skip data |
| Cloud | mutation_receipts | workspace_id, batch_id UUID, request_hash, response json, created_at; unique workspace/batch_id; same hash replay returns same response; differing hash conflict |
| Cloud | integrations | workspace_id, provider, encrypted_token, scope, expiry, metadata, revoked_at?; privileged confidential server-only storage |
| Cloud | auth_rate_limits | server-only key hash/window/counter/expiry or managed equivalent; never store raw prompts |
| Cloud | oauth_states | hashed one-time state, workspace_id/user scope, provider, expiry, encrypted verifier; single-use |

If journal or other private-module cloud sync is declined, its rows and links remain local-only and excluded from outbox, snapshots, AI context. Other selected private modules may use same explicit opt-out; prevent syncing references to excluded entities. Syncable table registry must enumerate all above common record tables, exclude operational metadata and cloud secrets, authorization check every type. workspace settings updated via special workspace record mutation (workspace.id is workspace scope).

## 7. ER diagram (major relationships)

~~~mermaid
erDiagram
  WORKSPACES ||--o{ DOMAINS : owns
  WORKSPACES ||--o{ TASKS : contains
  DOMAINS ||--o{ ROADMAPS : categorizes
  ROADMAPS ||--o{ STUDY_MODULES : includes
  STUDY_MODULES ||--o{ STUDY_TOPICS : includes
  STUDY_TOPICS ||--o{ STUDY_ATTEMPTS : practised
  TASKS ||--o{ CALENDAR_BLOCKS : scheduled
  TASKS ||--o{ FOCUS_SESSIONS : worked
  STUDY_TOPICS ||--o{ FOCUS_SESSIONS : studied
  RECURRENCE_RULES ||--o{ RECURRENCE_EXCEPTIONS : has
  SEMESTERS ||--o{ COURSES : contains
  COURSES ||--o{ ATTENDANCE_RECORDS : records
  COURSES ||--o{ ASSESSMENTS : has
  GOALS ||--o{ GOAL_CHECKINS : measures
  PROJECTS ||--o{ TASKS : organizes
  PAPERS ||--o{ LITERATURE_ITEMS : cites
  PAPERS ||--o{ EXPERIMENTS : tests
  PAPERS ||--o{ RESEARCH_ASSETS : owns
  PAPERS ||--o{ CONFERENCE_SUBMISSIONS : targets
  OPPORTUNITIES ||--o{ APPLICATION_EVENTS : tracks
  HABITS ||--o{ HABIT_LOGS : records
  WORKOUT_SESSIONS ||--o{ WORKOUT_SETS : contains
  FINANCE_ACCOUNTS ||--o{ FINANCE_TRANSACTIONS : records
  FINANCE_CATEGORIES ||--o{ BUDGETS : limits
  TRIPS ||--o{ FINANCE_TRANSACTIONS : costs
~~~

Every depicted entity also belongs to one workspace; optional links may be nullable.

## 8. Physical constraints, indexes and migration plan

Postgres: use composite FKs; tenant key on every query; unique partial indexes for active natural keys (where deleted_at is null). Example task pattern below is illustrative subset, implement full fields and constraints in migration, not copy incomplete table verbatim.

~~~sql
create index tasks_workspace_status_due
  on public.tasks (workspace_id, status, due_date, due_at)
  where deleted_at is null;
create index blocks_workspace_start
  on public.calendar_blocks (workspace_id, start_at, end_at)
  where deleted_at is null;
create index topics_review
  on public.study_topics (workspace_id, next_review)
  where deleted_at is null;
~~~

Also index workspace/domain, created/updated, project/goal/task_id, foreign keys on all child tables, attendance date, focus started, habit local_date, finance month, submission deadline, opportunity stage, import_key, change_log cursor. Dexie indexes for id, workspace_id, compound workspace/status/due, workspace/start_at, roadmap/module/order, date/day key, FK lists, outbox retry/cursor. No full-table scan for Today on realistic 979-topic roadmap; use appropriate indexes and measure. Validate uniqueness and referential constraints in local tx. Scheduling overlaps validated at application/server transaction under workspace lock (allow preexisting imported fixed conflict flagged; reject new flexible collision). Do not impose unconditional DB exclusion that rejects historical/actual/all-day overlaps.

Migration sequence: 001 workspace/settings/domain/task/calendar/recurrence/availability/focus/import/outbox local; 002 study/university; 003 plan changes/goal/project/research/career; 004 personal logs/reminders; 005 cloud RLS/transaction change_log/receipts; 006 finance/travel; 007 OAuth/server-only provider state. Sequence may be split/additive; never modify applied migrations. RLS enabled before any production cloud table accessible. Local Dexie schema version increments on each relevant release; preserve dirty/outbox records and test from prior version. Schema compatibility in sync/export. Development seeds synthetic only. No private schedule hardcoded.

## 9. Derived analytics formulas

- Task completion = done eligible tasks / all non-archived tasks due in selected period (defined due-date vs scheduled filter explicitly); 0 denominator => no data.
- Study mastery = mastered / active topics; revision counted separately; do not claim topic mastery from focus hours.
- Planned minutes = clipped scheduled planned non-cancelled fixed/flexible blocks for selected domain, excluding protected rest unless audit category.
- Actual focus = union of closed intervals clipped to date boundary; per-domain sum display overlap warning, global union avoids double count. Time audit includes explicitly logged actual non-focus activities then union/untracked; never treat scheduled-only as actual.
- Attendance = present/(present+absent), excused excluded unless policy changed; show counts.
- Mock accuracy = correct/attempted if attempted>0; marks percentage = marks/total if known; negative marks allowed.
- Habit adherence = tracked days meeting target / scheduled eligible days, remove explicitly marked rest days; missing data distinguish from skipped.
- Goal progress = latest check-in / target (show over-target without clamping display; bar capped visually).
- Finance = sum expenses/income separately, exclude transfers across accounts from income/expense; per-account movement includes transfers; budget remaining = limit - expenses, allow negative, currency grouping.
