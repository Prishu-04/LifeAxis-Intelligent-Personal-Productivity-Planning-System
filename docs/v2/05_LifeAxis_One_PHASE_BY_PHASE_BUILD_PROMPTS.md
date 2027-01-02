# LifeAxis One 2.0 — Phase-by-Phase Implementation Prompts

**Project:** Upgrade the existing live LifeAxis repository, not a greenfield rewrite.  
**Target:** 95+/100 verified product quality using the accompanying rubric.  
**Deployment:** Existing GitHub → Vercel; optional Supabase.  
**15 phases:** Run sequentially, review evidence, fix regressions before proceeding.

## How to use

1. Download all five Markdown documents. Place them together in the existing repository, e.g. docs/v2/ (or attach all five to your coding agent). Keep existing root docs and AGENTS.md; reconcile with them rather than overwrite blindly.
2. In Codex/Cursor/another repository-aware agent, open the existing repository. Provide the Master Prompt below once and request Phase 01 only. The agent can read phase instructions directly from this Markdown; no need to paste each manually.
3. After the agent reports verified changes and outstanding limitations, review them, run the test gate, and commit approved changes on a feature branch. Then instruct it to execute the next phase. A provider-dependent gate stays pending until real owner-approved credentials and verification exist; local work may continue behind disabled flags.
4. Do not grant arbitrary account access, commit personal data or credentials, deploy production changes, or execute destructive migrations without explicit owner approval.
5. The phase text is a coding-agent instruction, not a shell script. Do not paste prose into CMD.

## Master prompt (provide once)

```text
You are the senior full-stack engineer, UI/UX designer and AI engineer upgrading
my existing LifeAxis One repository to v2.0, with a target of >=95/100 verified
product quality. Work inside the existing repo; do not regenerate it from scratch.
Read AGENTS.md, README.md and all existing requirements/architecture/schema/API/
security/testing/deployment docs first. Then read all five v2 Markdown documents
including this prompt file. Treat the four v2 reference docs as an upgrade
specification; reconcile with actual implementation and document conflicts.

Retain Next.js App Router, React, TypeScript, Tailwind, shadcn/ui, Motion,
FullCalendar, dnd-kit, Dexie/IndexedDB, pnpm, existing tests and Vercel.
Use compatible pinned versions, not unapproved rewrites or dependencies.
Preserve all local data, imports, exports, routes, recurrence, scheduling
constraints and existing core behavior. Local-only mode must keep working with
no environment secrets; cloud and connectors are independently opted in.

Create an original, premium Aurora UI with expressive color, controlled
glassmorphism, bento composition, smooth interactions and accessible
reduced-motion alternatives. Do not copy Instagram or any proprietary UI.
Make all controls functional, connected to real state; familiar but distinctive.
Use synthetic fixtures only in demo/test; no personal information in repo.

Follow only the requested phase. Before editing, inspect git status and actual
files, identify baseline tests and dependencies, then plan minimal coherent
changes. Do not overwrite unrelated user work, run destructive migrations, force
push, or publish/deploy without explicit approval. Use existing scripts.
Do not expose secrets to browser or logs. Each provider connection is distinct,
least privilege, server-only encrypted credentials, permission and revocation.
Do not invent integrations, API metrics, test results or demo functionality.
LeetCode manual/permitted import only unless authorized documented API exists.
Gmail scopes and data handling subject to Google verification/policy; read-first.
AI uses explicitly authorized minimal context and structured validated proposals;
it cannot execute external side effects without user-confirmed action.
Any stale/conflicting record is handled explicitly, not silently overwritten.

After each phase: run targeted tests and existing lint/typecheck/unit/contract/
build/e2e gates as applicable, capture exact commands and observed outcomes,
inspect desktop/mobile screenshots, record migrations, changed files, tests,
unverified gates/risks and next phase in docs/phase-reports. If a prerequisite
is blocked, explain what owner must provide and leave feature flags off; don't
claim complete. Update docs and README truthfully. No test skipping merely to
pass. Stop at the end of the active phase. Do not jump to the next automatically.
```

## Phase 01 — Existing project audit and foundation

```text
Execute Phase 01 only. Establish a factual upgrade baseline and protect existing
LifeAxis data. Read repository instructions and the four v2 reference docs.
Inspect branch/status, package/lockfile, source tree, routes, feature boundaries,
Dexie versions, migrations, existing backups, schema/API contracts and test scripts.
Inventory implemented, partial, planned and broken features; specifically inspect
Today, calendar, focus, planning, study, university, research, projects and career.
Check week-start setting propagation from onboarding/settings into FullCalendar;
reproduce and fix if confirmed. Correct README deployment statement to reflect
the existing Vercel URL. Record actual live and local verification separately.
Create upgrade branch if safe; no destructive reset. Establish fixtures and
pre-upgrade backup/migration test strategy; keep personal records out.
Map v2 requirements to current modules, record decisions and baseline screenshots
for empty/sample workspaces at desktop/mobile. Run current tests and document
any pre-existing failures. Do not implement new integration or redesign yet.
Deliver baseline audit, prioritized gap list, regression test inventory,
updated truthful docs, any narrowly scoped bug fix and phase report.
Acceptance: known routes/data unchanged; baseline tests run; reproducible
week-start result; no schema reset/credentials; clear current-vs-target evidence.
```

## Phase 02 — Aurora theme and design system

```text
Execute Phase 02 only after baseline approval. Implement the original Aurora
design system from 04_LifeAxis_One_UI_UX_DESIGN_SYSTEM.md. Audit existing CSS and
shadcn primitives; migrate to semantic variables and shared Tailwind mappings
without hardcoded duplicative palettes. Dark and light themes, user preference,
system default, contrast, typography, spacing/radii, elevation and restrained
gradient/glass treatments. Keep event/domain semantic colors and labels.
Add shared accessible Button/Card/Input/Dialog/Sheet/Toast/Skeleton/empty/error
patterns by adapting existing components. Centralize Motion variants and
reduced-motion behavior. Use original wordmark/icon treatment; no proprietary
UI assets. Avoid blanket blur, infinite animation or fake badges. Provide a
synthetic component gallery if useful, not a production route with dummy data.
Apply primitives to representative existing screens without replacing workflows.
Acceptance: theme preference persists, no flash, AA contrast checked, keyboard
focus and modal focus restoration, mobile layout, reduced motion tested, no
regression. Capture before/after screenshots and update design documentation.
```

## Phase 03 — Navigation and global app shell

```text
Execute Phase 03 only. Redesign shell as Home, Planner, Inbox, Workspaces,
Insights, Connect and Settings with clear primary and secondary routes. Map all
existing routes and preserve deep links/aliases. Desktop compact rail/expandable
sidebar, tablet drawer, mobile bottom nav + safe areas; avoid crowded sidebar.
Add original active indicator, accessible labels/tooltips, route transitions,
workspace switcher where supported, global command/search (Ctrl/Cmd+K),
quick-add and notification trigger using existing functionality first.
Do not claim accounts or notifications are connected when they are not.
Hide unfinished optional features or show honest availability in settings;
no dead fake navigation. Implement focus/escape, touch targets and route-aware
breadcrumbs only where useful. Reuse existing settings and workspace flows.
Acceptance: each previously working route reachable, browser back/deep links,
keyboard navigation, viewport 390/768/1280/1440 and 200% zoom verified; no overflow
or hidden semantics, reduced motion works. Tests: nav routing and smoke E2E.
```

## Phase 04 — Personal command center and customizable widgets

```text
Execute Phase 04 only. Replace repetitive Today layout with responsive bento
command center: real timeline, priorities, remaining availability, deadline,
focus, inbox and study progress. Keep existing deterministic planning entry
and existing task creation. Introduce typed widget registry and persisted
layout settings, adapt Dexie migration without touching unrelated records.
Implement drag reorder, keyboard move up/down, supported size presets and hide/
restore/reset layout; adapt mobile to single-column. Render real derived values
with denominators, empty states, errors/loading and actionable source links.
Do not display made-up emails, GitHub activity or AI recommendations in
personal workspace; feature-gate those widgets until ready. Provide isolated,
clearly labeled synthetic demo if desired. Ensure query/state source is
canonical and avoid duplicated metrics. Test customization persists on reload,
old backups migrate, keyboard reorder, empty and populated fixtures, mobile
screenshots and current Today behaviors. Deliver phase report and actual evidence.
```

## Phase 05 — Premium interactive calendar and smart planner

```text
Execute Phase 05 only. Calendar is main viewport content, with daily targets in
tab/context panel. Preserve existing FullCalendar setup and dnd-kit where useful.
Implement day/week/month/year/agenda with correct timezone, week-start, selected
date/view and filters. Use supported calendar plugins/licenses only; don't add
paid dependency without approval. Add event move across days/times with visual
ghost and snap, duration preservation; resize, keyboard date/time dialog, touch
equivalents; validate fixed/protected/actual constraints and overlapping events.
Use date-only exclusive end for all-day; explicit recurrence occurrence/series
scope and correct local dates, DST and timezone. Save local event + undo atomically;
undo checks revision and handles stale edits. Add accessible conflict explanation,
task-to-slot and bulk moves with preview, and deterministic smart rescheduler
preserving protected commitments. Natural-language quick-add yields editable
draft, not silent action. Linked external events are read-only until Phase 08
authorizes writes. Tests: move next day, resize, undo, rejection, keyboard, touch,
date boundary, week-start, all-day, recurrence, DST, offline persistence and no
duplicate records. Capture real interactions/screenshots and report test outcome.
```

## Phase 06 — Optional authentication and cross-device sync

```text
Execute Phase 06 only. Add optional Supabase Auth/Postgres and secure sync while
local-only mode stays usable without env configuration. Audit existing migrations,
current auth capabilities and documented schema; implement owner-scoped membership,
RLS policies, access checks and versioned migrations. Separate account sign-in from
external service authorization. Explicit preview and opt-in before uploading
local records; allow user to decline. Keep journal excluded by default.
Implement atomic Dexie outbox with operation UUID, expected revision, server
idempotence, change cursor/tombstones and pull/push pagination; stale writes show
conflict with both versions, no silent last writer for schedules. Handle offline,
retry, interrupted sync, duplicate operations, reauth, export and restore.
Document environment placeholders and staging/production separation. No real
account connection or production migration without owner approval.
Acceptance: no-config local tests pass, synthetic two-user isolation/RLS and
two-device sync, duplicate/replay, conflicting edits, deletion, recovery, import
migration tests pass or documented gate pending. Never expose service role key.
```

## Phase 07 — LifeAxis Connect integration framework

```text
Execute Phase 07 only. Design and implement modular provider registry/adapter
contract, multiple connection instances per provider, normalized resource and
capability types, separate scopes, account subject identities, sync cursor and
durable bounded jobs. Build Connect UI with connect, account switch/filter,
reauth, refresh, disconnect, permission summary, last success/stale/error status.
Implement authenticated server-only OAuth initiation/callback with session-bound
one-time state, PKCE where supported, allowlisted redirects, replay/mix-up
prevention, encrypt tokens with server-side key separation/rotation and no
browser exposure. Revocation cancels jobs, cleans cache and secrets as advertised;
preserve local user-authored tasks and other connections. Verify webhook
signature/dedupe and job leases/backoff/rate limits, where applicable; Vercel
requests must be bounded, no assumed persistent worker. Use mock provider with
synthetic data for tests, not a fake connected production state. Test two users
and two accounts, denied scopes, expired token, callback replay, cross-tenant
attempt, disconnect and retry. Update threat model/DB/API docs. Real credentials
and external access require owner approval in next phase.
```

## Phase 08 — Google Calendar, Gmail and Google Workspace

```text
Execute Phase 08 only. Use official Google documentation and provider policy.
Implement Google account connector supporting multiple separately authorized
subjects; don't equate login with mail/calendar scopes. Calendar: select calendars,
read-first incremental syncToken pagination, atomic cursor checkpoint, token
invalidation recovery, dedupe, recurring/all-day timezone semantics and stale
state. Then opt-in calendar write scopes: preview/confirm external moves or edits,
verify ETag/revision and permission, idempotent result, rollback/conflict UI.
No silent publishing or automatic writes. Gmail: least permissible read scope,
account-specific thread/message lists, metadata-first fetch, safe text/sanitized
content on demand, retention/cleanup. No automatic send/archive/delete or
tracking images. Explain restricted scopes, verification/security assessment
requirements where applicable. Google Drive/Tasks optional only selected narrow
resource permissions, no broad file access by default.
Implement mocks and fixture contract tests for calendar create/move/resize,
provider denial, two connections, duplicate events, pagination, token
invalidation, stale ETag and revoke. Gmail read demo only if real approved
scope available; otherwise clearly flag configuration/verification pending,
manual fallback and setup docs. Obtain owner approval before real OAuth grants,
do not paste credentials in chat or Git. Do not claim live integration from mock.
```

## Phase 09 — Unified inbox and optional Microsoft/other email

```text
Execute Phase 09 only. Build unified actionable Inbox combining local tasks,
authorized Gmail metadata and supported provider notifications with account/
type filters, source badge, paginated lists and sanitized detail view. Link open
original, pin locally and convert selected message to task/event via editable
preview referencing source; no automatic sends, forwards, deletes or archives.
Dedupe by connection/resource identity. Display stale/offline/missing/permission
states. Add Microsoft Outlook via official Microsoft Graph delegated OAuth if
approved; calendar/mail delta where supported, separate token per subject.
Other providers only documented supported OAuth/secure IMAP capability; no raw
password collection or session cookies. Document supported vs planned services.
Keep email body cache short and opt-in; source access/revocation respected.
Tests: two-account inbox/filter/isolation, hostile HTML, remote tracker suppression,
date ambiguity extraction, local task link/recovery, pagination, stale/error and
disconnect. Real provider verification remains owner-approved; flag unsupported.
```

## Phase 10 — Developer Hub (GitHub and LeetCode)

```text
Execute Phase 10 only. Implement Developer workspace using official GitHub API
or GitHub App with narrow repository selection and read-only permissions.
Display actual authorized repositories, commits/activity, issues, pull requests
and contributions where available, source/time range/visibility/freshness.
Process verified webhooks or bounded incremental polling with dedupe and rate
limits. Link repositories/issues to existing projects and tasks; never mark
project complete from a commit count. LeetCode: no verified general-purpose
account API in this plan. Use permitted user-provided import/manual problem
logs, profile link, topic/difficulty/status and study goals. No scraping,
undocumented private endpoint bypass, credentials or session cookie. Clearly mark
manual/imported rather than synced. Add coding streak only derived from actual
logging rules/timezone, analytics with denominator, accessible chart table.
Tests: account isolation, quota/error, source stale, no invented heatmap,
reimport dedupe, manual editing and link to DSA roadmap.
```

## Phase 11 — Learning, university, research, projects and career

```text
Execute Phase 11 only. Enhance existing modules, not duplicate them. Build
workspaces for AI/ML, GATE, DSA, System Design roadmaps; tree/filters, weighted
or explicit topic progress, focus history, revision/milestone check-ins.
University timetable import preview, recurring protected classes, assignments,
exams, attendance from actual attended/held counts and deadlines. Research
paper reading queue with source links, experiment logs, manuscript version,
conference deadlines, milestones; no invented citations or results.
Projects canonical task Kanban with due dates/milestones and linked GitHub activity.
Career application pipeline, resume file references, interview scheduling,
email-to-opportunity draft only with consent and preview; no automatic applications.
Connect all to Today/calendar/insights via typed references, source links and
canonical records. Existing data/import/export and deep links persist.
Tests: progress derived, source links, recurrence/constraints, no duplicate
records, migration of existing records, task board keyboard and mobile layouts.
```

## Phase 12 — Personal Life Hub

```text
Execute Phase 12 only. Introduce/complete habits, fitness, journal and personal
goals modules per current architecture; optional travel and manual expenses only
after core functionality. Habit schedules, check-ins, realistic streak definition
with timezone, missed-day behavior and editable history. Fitness user-entered
sessions, schedules, protected workout blocks and progress without fabricated
health metrics or prescriptive health advice. Journal private local by default:
separate cloud/AI opt-in and clear export/delete controls. Travel log and manual
expense categories optionally; no banking passwords, financial account
connections, payment data, trading or health-data dependencies. Integrate useful
widgets only when module enabled; calendar shows protected commitments.
Tests: habit date boundaries, persistence, module toggles, journal exclusion from
sync/AI by default, import/export, mobile and accessibility. No fake data.
```

## Phase 13 — Axis AI and intelligent automation

```text
Execute Phase 13 only. Create server-only LLM adapter using approved configured
provider, feature flag off by default, no client keys. Implement user consent
per context source, minimal selected task/calendar/message/document fields;
do not ingest entire inbox or journal. Treat provider content as untrusted,
prevent prompt injection and arbitrary tool execution. Strict schema validation,
reference ownership/evidence, uncertainty and deterministic schedule/protected
constraint checks. Build morning briefing, priority suggestions, daily/weekly
review, email-to-task extraction, suggested rescheduling, conversational search
and optional semantic indexing only for authorized sources. Show source refs,
input disclosure, editable proposals and explicit confirm/reject; confirmation
expires and revalidates current revision/permissions. No model directly writes
database/accounts or sends email. Use budget, timeout, redaction, revoke/delete
indices; deterministic fallback without LLM. Evaluation dataset synthetic,
measuring extraction date/priority accuracy, source validity, ambiguous dates,
malicious prompt, stale proposal, refusal of protected time and unauthorized
actions; report actual pass/fail and run live provider smoke only with approval.
```

## Phase 14 — Analytics, notifications, mobile PWA and optimization

```text
Execute Phase 14 only. Build meaningful date-filtered insights from canonical
records: actual vs planned time, tasks complete/total, domain allocation, goals,
study, habits, weekly focus, developer source activity with freshness. Define
each denominator and timezone; accessible alternate tables; no fake metrics.
Implement in-app reminders, optional push permission/quiet hours and dedupe,
explicit user consent and limitations of background delivery. Retain PWA
manifest/service worker shell cache only; no private API responses in cache.
Verify offline first-load limitation, recovery/outbox and mobile install after
online setup. Optimize route bundles, virtualize long mail lists, lazy-load
charts/calendar, control blur and animation; measure actual lab LCP/CLS/
responsiveness and field data only if enough. Test desktop/tablet/mobile touch,
keyboard, reduced motion, light/dark, 200% zoom, offline and notification denied.
Record real performance findings, remaining issues and screenshots. No invented
analytics or claimed optimization without measurements.
```

## Phase 15 — Security audit, release readiness and Vercel deployment

```text
Execute Phase 15 only. Integrate all passing changes and perform release audit.
Check migration/backup/restore with realistic synthetic pre-upgrade data,
RLS two-user access, multi-account isolation, OAuth state/replay/revocation,
server-only tokens, key rotation, webhook signature, idempotence, provider errors,
mail sanitization/remote tracking policy, AI prompt injection and no unapproved
writes, secrets scan and dependency audit. Verify local-only no-env, offline,
desktop/mobile, keyboard, drag/resize/undo, protected constraints, account
status correctness, accessibility and measured performance.
Run actual lint/typecheck/unit/integration/contract/build/Playwright commands;
report exact outcomes, not projected scores. Update README with accurate
screenshots, working live URL, feature/approval matrix, onboarding, privacy,
configuration placeholders, architecture schema/API, test and Vercel runbook.
Keep staging and production Supabase/OAuth environments separate, use fixed
HTTPS callback origins, owner-controlled env configuration, preview synthetic
data and feature flags. Prepare reviewed migration order, rollback/export
procedure and release notes. Deploy production only after explicit owner
approval and passing gates; Vercel preview or mock isn't real provider proof.
Score against the 100-point rubric in 01 spec with evidence and deductions;
target >=95, don't claim if unverified. Report under-tested areas, provider
approval blockers, release tag/commit and real smoke checks if deployed.
Finish with final acceptance matrix and prioritized remaining issues.
```

## Phase report template

Use this at the end of every phase (not a shell command):

- Phase and baseline commit/branch:
- Actual implemented behavior and requirement IDs:
- Files changed and reasons:
- Data/schema migrations and rollback:
- Exact commands run; observed outputs/pass/fail/skips:
- Screenshots/viewport and interaction checks:
- Security/privacy considerations:
- Unverified features and dependency/owner blockers:
- Approval needed (if any):
- Eligible to proceed? yes/no, with reason.

## Sequential command to give the coding assistant

After attaching documents or copying them to docs/v2/, send:

```text
Read AGENTS.md, the existing project documentation, and all five LifeAxis One
v2 Markdown documents. Follow the Master Prompt in 05_LifeAxis_One_PHASE_BY_PHASE_BUILD_PROMPTS.md.
Inspect the actual existing repository. Execute Phase 01 only, then stop and
report implementation, tested evidence and pending issues. Preserve my data and
the existing Vercel deployment. Do not move into Phase 02 until I approve.
```

For subsequent phases, use: "Execute Phase NN only from the attached phase-by-phase prompt file, respecting all previous gates; stop and report actual evidence." Replace NN with the actual phase number.
