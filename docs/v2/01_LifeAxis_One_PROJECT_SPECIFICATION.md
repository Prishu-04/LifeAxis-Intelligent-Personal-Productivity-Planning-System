# LifeAxis One 2.0 — Project Specification and Requirements

**Release:** Proposed v2 redesign · **Date:** 2 January 2027  
**Repository:** https://github.com/Prishu-04/LifeAxis-Intelligent-Personal-Productivity-Planning-System  
**Production baseline:** https://life-axis-intelligent-personal-prod.vercel.app/  
**Product:** LifeAxis One — Your entire life. One intelligent workspace.

## 1. Objective and baseline

Evolve the live local-first planner into a premium, private personal operating system. Do not recreate Instagram or any proprietary interface; adopt the qualities of polished consumer software (expressive color, subtle depth, gesture feedback, fluid transitions) in an original design.

The inspected repository has Next.js/React/TypeScript, Tailwind/shadcn, Motion, FullCalendar/dnd-kit, Dexie/IndexedDB, Next.js route handlers, tests, GitHub Actions and a Vercel deployment. README marks original phases 00–05 complete; the live dashboard, calendar and onboarding work in a local workspace. Cloud, account integrations and later modules are incomplete per README. Review was not a full code/security audit. Existing documentation takes precedence for behavior until deliberately migrated. Preserve workspace data and all functioning routes, backup/import, deterministic scheduling, recurrence constraints, study/goal/project/research/career records and offline access. Audit calendar week-start selection; calendar showed Sunday after Monday onboarding. README deployment statement is stale.

## 2. Product principles

- Private by default; local mode is a first-class experience without login.
- One canonical source for each record, not duplicated dashboard data.
- Universal capture, planning, execution, review; never force duplicated entry.
- Every connector is optional, individually authorized, revocable and honest about sync state.
- AI proposes; humans approve consequential operations. Rules enforce protected time and conflicts independent of LLM.
- Desktop and mobile designed equally. Accessibility and speed outrank decorative animation.
- Existing data belongs to the owner; synthetic sample workspace only for public demos.

## 3. Personas and primary scenarios

Primary: Pratyaksh, KIIT B.Tech CSE student balancing AI/ML, GATE, DSA, system design, college, research, placements and personal routines. Secondary: other individual students/professionals using their own workspaces. No team collaboration or public sharing required for v2. Demo visitor can explore isolated sample data with no accounts.

Typical flow: open Today → review priorities/inbox/calendar → drag an unfinished task to tomorrow → approve rescheduling → focus → record progress → review week. Separate connected account flow: authorize one Google account → choose calendars/mail label access → sync status → repeat for another account → filter by account → revoke one without removing others.

## 4. Functional requirements

P0 = essential v2; P1 = next gated release, P2 = optional. Provider approval is a dependency, not evidence of completion.

| ID | Priority | Requirement | Acceptance |
|---|---|---|---|
| UX-01 | P0 | Original Aurora design system, dark/light/reduced motion | Shared tokens; measured AA contrast; no copied UI |
| UX-02 | P0 | Responsive grouped navigation and command palette | All existing enabled modules reachable by keyboard/touch; no dead controls |
| HOME-01 | P0 | Configurable Today dashboard | Widget ordering/sizing/hiding persists; restore defaults; all data derived |
| HOME-02 | P0 | Timeline, priorities, inbox, deadlines, focus, progress | Links lead to source records; empty/error/loading states; no fake metrics |
| PLAN-01 | P0 | Day/week/month/year/agenda calendar with account and domain filters | Selected view/date persists; correct locale/timezone/week start |
| PLAN-02 | P0 | Drag events between days/times and resize duration | Preview and snap; preserve duration on move; keyboard and touch alternatives; transaction + undo |
| PLAN-03 | P0 | Protected, fixed, flexible and actual blocks | Fixed/protected/actual rules respected; conflicts explained; permission controls |
| PLAN-04 | P0 | Recurrence/all-day/time zones and exceptions | Distinguish date-only vs timestamp; recurrence edit scope; DST tests; no silent shifts |
| PLAN-05 | P0 | Task-to-time-block, multi-item move and smart reschedule | Deterministic proposal, alternatives, reject or approve; stale revision detection |
| PLAN-06 | P0 | Natural-language quick capture | Parse into editable preview; validate before save; fallback form |
| PLAN-07 | P0 | Focus timer, session history, planned vs actual | Resume with clock semantics; no invented session duration |
| AUTH-01 | P0 | Optional account sign-in and sync | Local mode remains available; authenticated ownership; independent consent to upload |
| SYNC-01 | P0 | Cross-device sync, offline outbox, conflicts | Retry idempotently; explicit conflict UI; deletion/tombstones; private backups |
| CON-01 | P0 | LifeAxis Connect with multiple instances per provider | Add/re-auth/revoke separately; scope disclosure; last sync/status/error |
| CON-02 | P0 | Google Calendar read, then opt-in write | Incremental sync and stable mapping; separate write permissions; confirmed updates and undo limitations |
| CON-03 | P0* | Gmail multi-account unified inbox | Scope approval, filters, threads, source/account badge, search, no send by default |
| CON-04 | P1 | Outlook mail/calendar and supported email providers | Microsoft Graph delegated scopes; IMAP only supported OAuth/TLS; isolated credentials |
| CON-05 | P1 | GitHub activity, repos, issues, pull requests | Authorize selected repositories; read-only default; rate limit and freshness |
| CON-06 | P1* | LeetCode progress | Authorized importer/manual entries or documented permitted API; no scraping/session cookies |
| CON-07 | P1 | Drive/Google Tasks, selected resource linking | Narrow permissions; explicit selected files/tasks; no bulk access by default |
| CON-08 | P2 | Notion, Todoist, Zotero, Slack/Discord | Independent adapter, authorization and provider policy review |
| INBOX-01 | P0 | Unified actionable inbox | Distinguish mail, task, GitHub notification and provider records; dedupe by identity |
| INBOX-02 | P0 | Turn selected message into task/event | Source link, editable extraction, preview; no auto-send or auto-book |
| DEV-01 | P1 | Developer dashboard | GitHub source freshness, DSA solved/manual/import state, coding goals and Kanban |
| STUDY-01 | P0 | Roadmaps and milestones | AI/ML, GATE, DSA, system design; imported syllabus; existing progress preserved |
| UNI-01 | P0 | Timetable, classes, assignments, examinations | Recurring academic time blocks, reminders; attendance calculation with declared inputs |
| RES-01 | P0 | Research workspace | Reading queue, citations/links, conference deadlines, experiment log, manuscript versions |
| CAREER-01 | P0 | Placement/internship pipeline | Application stage, links, interview events, action history; no automatic submissions |
| LIFE-01 | P1 | Habits, fitness, journal, personal goals | User-defined routines; journaling excluded from AI/cloud by default |
| LIFE-02 | P2 | Travel and manual expense logs | User-entered/imported records only; no bank credential handling in v2 |
| AI-01 | P1 | Axis AI context-aware assistant | Opt-in per source; validated structured results; source refs; fallback without key |
| AI-02 | P1 | Daily briefing, priority, email-to-task, workload recommendations | Distinguish facts/estimates; preview proposed mutations; no fabricated outcomes |
| AI-03 | P1 | Semantic search of selected content | Access-checked local/remote index, deletion and revocation; no private default indexing |
| ANA-01 | P1 | Analytics | Date ranges, denominator, source and freshness; actual vs planned; accessible table |
| MOB-01 | P0 | Installable responsive PWA | Offline shell after first load, touch ergonomics, tested desktop/tablet/mobile |
| NOT-01 | P1 | In-app and optional push notifications | Explicit permission, quiet hours, idempotency and source links; no guaranteed background delivery |
| SEC-01 | P0 | Privacy control center and audit history | Least privilege, account revoke/delete, data export, no sensitive logs |
| REL-01 | P0 | GitHub/Vercel staged deployment | CI, synthetic preview, documented rollback, production owner approval |

*Conditional on approved provider capabilities and scope. A manual alternative is valid as a clearly labeled fallback, not a claimed connected integration.

## 5. Product navigation

Home (Today); Planner (calendar, tasks, focus, planning, goals); Inbox (tasks and connected signals); Workspaces (Study, University, Research, Projects, Career, Developer, Personal); Insights (analytics, weekly review); Connect (accounts, sync, permission status); Settings (workspace/profile, availability, backup, accessibility, privacy, notifications). Preserve legacy route links by alias or redirect with tests. Do not show unavailable modules as clickable placeholders. Global search and quick add are always reachable; account and workspace filters retained across routes.

## 6. Constraints and nonfunctional acceptance

- Data integrity: migrate without deleting existing IndexedDB; validate backup compatibility and rollback; no duplicate task/calendar items; deterministic scheduling.
- Security: no secrets in client storage or Git; tokens server-only encrypted at rest; tenant-scoped access, CSRF/state/PKCE where applicable, secure webhook verification and retry handling, explicit write approval, provider policies.
- Performance targets (measure, not assert): mobile field LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 at 75th percentile when enough field data exists; use reproducible lab tests initially. Route-level lazy loading and virtualized lists. Never load all email bodies by default.
- Accessibility: WCAG 2.2 AA target including keyboard order, drag alternative, focus trap/restore, contrast, accessible error feedback and reduced motion.
- Reliability: no data loss on refresh/offline; retries bounded; provider faults isolated; import/restore preview and idempotence; failures surface rather than disappear.
- AI: structured output schema, tool allowlist, evidence links, untrusted input treated as data, no automatic writes, budgets/timeout, optional provider. Evaluate against frozen synthetic cases for date/priority/extraction/link accuracy, unjustified claims and unauthorized actions.
- Privacy: personal records and tokens never in preview/test fixtures. Opt-in to cloud and AI independently; no public workspace content. Explicit retention for mail caches; delete/revoke cleans local and cloud data as configured.

## 7. Release decisions

R1: phases 01–05 (new UI/calendar local-first); R2: phases 06–09 (secure optional cloud/connect, approval-gated mail); R3: phases 10–12 (workspaces); R4: phases 13–15 (AI, analytics, production). Existing features cannot regress; optional provider failure does not block local mode. Do not claim a feature or score is achieved until evidence exists.

## 8. Success rubric (100 points; target >= 95)

| Category | Points | Evidence |
|---|---:|---|
| UI hierarchy, responsive originality and accessibility | 20 | Screenshot review, keyboard and reduced-motion tests |
| Calendar/task interactions and data correctness | 20 | Drag/resize/undo, recurrence, timezone, offline E2E |
| Secure account integration and synchronization | 20 | Auth scopes, account isolation, disconnect/retry tests, approved real connector smoke tests |
| Academic/career/developer/personal usefulness | 12 | Source-linked workflows and real persisted records |
| AI utility and safety | 12 | Reproducible evaluation, consent and no unapproved writes |
| Reliability/performance/security | 11 | CI passes, migration, audit and measured targets |
| Documentation/demo/release | 5 | Live smoke, accurate README, recovery guide |

Score only tested delivered functionality. Document partial or provider-blocked scores. A 95+ score is a target, not a guarantee.
