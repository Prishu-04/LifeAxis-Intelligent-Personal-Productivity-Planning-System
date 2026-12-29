# Pratyaksh OS 2027 — Project Requirements

Version 1.0 | Proposed baseline | Owner: Pratyaksh | Default timezone: Asia/Kolkata | Locale: en-IN | Currency: INR | Week starts Monday.

## 1. Product vision and scope

Build an original, private personal Life OS rather than a generic daily checklist. Primary audience: a KIIT B.Tech CSE student pursuing AI/ML research, GATE DA/CS, placements, system design, DSA, full stack/cloud, university, projects and fitness. Make the next meaningful action visible, track actual learning rather than just completion, protect non-negotiable commitments, and enable realistic time management. 2027 is the default planning year, not a hardcoded restriction.

Reference principles: Ryloen time audit, Clayton Baryo all-in-one overview, Lowkey adaptive workload, LifePilot progress feedback, SmartDuke modular UI. Build original visuals, not copies. Core operations must work without an account, AI, cloud, or paid API. Cloud sync and integrations are optional and consent-based. No invented live metrics, forced streaks, public sharing, bank credentials, investment advice, or medical prescriptions.

## 2. Success criteria

| ID | Goal | Target/acceptance |
|---|---|---|
| O1 | Reduce friction | Capture/complete task in <=3 primary interactions; Today shows next commitment |
| O2 | Learning mastery | Roadmap topics have stages, evidence, revision dates and actual focus |
| O3 | Realistic plans | No new flexible overlap with fixed or protected blocks; capacity/overflow visible |
| O4 | Research/career | Each paper, opportunity/project has stage, next action and deadline |
| O5 | Portability | Offline CRUD after first load; optional sync; export and restore preview |
| O6 | Control | Explicit confirmation for changes; undo/trash; privacy settings and opt-in AI |

## 3. End-to-end experience

1. Onboard locally; choose timezone/theme/domain preferences, import study plan/timetable or skip; opt into clearly labeled sample data only.
2. Today page shows top three outcomes, calendar, inbox, focus, energy, study progress, deadlines and optional habits.
3. Quick capture parses a text sentence into editable draft; confirm ambiguous dates/durations; save to inbox or calendar. Form fallback always available.
4. Plan day/week: view free capacity and proposed changes, protect fixed classes/appointments/rest, apply approved suggestions only.
5. Execute: focus timer, task completion, evidence, notes, actual durations. Review with planned-versus-actual and recover incomplete work.
6. Explore dedicated study, university, research, project, career, goals, habits, fitness, journal, finance, travel, analytics and settings pages.
7. Export/restore locally; optionally sign in and explicitly upload local workspace. Resolve sync conflicts rather than silently losing work.

## 4. Functional requirements

P0 = foundational release, P1 = complete core Life OS, P2 = optional full-design extensions.

| ID | Scope/priority | Features & acceptance criteria |
|---|---|---|
| FR-01 | App shell P0 | Responsive routes, theme, sidebar/mobile navigation, quick add, command palette; account-free start; accessible deep links |
| FR-02 | Settings/onboarding P0 | Persistent locale, timezone, week start, theme, day bounds, rest/buffers, mode, domains, enabled modules; import preview/skip |
| FR-03 | Today P0 | Current local date, top 3, inbox, timed blocks, focus, available capacity, closest deadlines; empty/demo states differentiated |
| FR-04 | Tasks P0 | CRUD, inbox, priorities P0–P3, statuses, deadlines, tags, estimates, checklists, linked domain/goal/project; undo and trash; filters |
| FR-05 | Calendar P0 | Day/week/month/year; all-day/timed blocks, create/resize/move, locks, recurring templates + exceptions, conflict warning and keyboard alternative |
| FR-06 | Scheduler P0 | Preview day/week plan using urgency, priorities, feasibility, estimates, available windows; explain overflow; atomic approved apply with version checks, undo |
| FR-07 | Study P0 | AI/ML, GATE CS/DA/aptitude, DSA, System Design, Full Stack, Cloud; roadmap > module > topic, prerequisites, date windows, learning status, evidence, resources, revision |
| FR-08 | GATE/DSA P0 | Problem/PYQ attempt logs, source, time, result, complexity/notes; mock marks/total, accuracy if known, weak topics; distinguish watched from solved |
| FR-09 | University P0 | Semesters, courses, timetable/labs, attendance, academic assessments/deadlines; attendance denominator explicit; tasks linked |
| FR-10 | Focus P0 | Pomodoro/custom; start/pause/resume/end, one active session per workspace/device with sync conflict handling, persisted timestamp intervals; actual time linked to task/topic |
| FR-11 | Goals P1 | Year/quarter/month/week goal hierarchy, metric/target/unit, due dates, check-ins, milestone evidence and linked tasks |
| FR-12 | Research P1 | Paper stages, literature citation/DOI/links, experiment configs/results, figures/dataset links, feedback, conference/submission deadlines/format/fees, next actions; no fabricated outcomes |
| FR-13 | Career P1 | AI engineer, DS, ML engineer, FDE and other roles; company/role, pipeline, requirements, resume link, assessments/interviews/decisions, deadline/follow-up |
| FR-14 | Projects P1 | Project objectives/stage, linked goals/milestones, Kanban/list from task statuses, repo/doc links, blockers; board moves persist |
| FR-15 | Energy/modes P1 | Manual low/normal/high; normal/exam/placement/research modes; workload and priority weights; protect commitments/rest, preview changes; user approval |
| FR-16 | Habits P1 | Custom schedule, unit, daily value/target, grace/rest days; trends and opt-in reminders; not punitive |
| FR-17 | Fitness P1 | Workout plans, sessions/exercises/sets/reps/weight/duration, notes and schedule; no health predictions |
| FR-18 | Journal P1 | Private daily reflection, optional mood, tags/search opt-in; hide journal preview by default |
| FR-19 | Analytics P1 | Actual vs planned focus, task and mastery rates separately, time audit incl. rest/untracked, week/month review; explicit units and denominators |
| FR-20 | Finance P2 | Manual INR income/expense/paired transfers, monthly budgets, bills via tasks, savings goals; no bank connection or investment advice |
| FR-21 | Travel P2 | Trip name/date/destination/mode/budget, notes and linked expenses; no booking |
| FR-22 | Backup/import P0 | Versioned JSON export, selected CSV export, preview/validate/deduplicate import, restore recovery snapshot; no silent overwrite |
| FR-23 | Offline/PWA P0 | Installable where supported, cached shell after first visit, local CRUD, persisted outbox, offline/retry state, storage eviction disclosure |
| FR-24 | Account/sync P1 | Optional Auth, tenant isolation, explicit upload approval, version conflicts, retry/idempotency and separated accounts |
| FR-25 | AI P2 | Optional server-side assistant for structured task/plan/review drafts; minimal selected context, strict output validation, fallbacks; approval before apply |
| FR-26 | Integrations P2 | Scoped OAuth Google Calendar read-only import, GitHub read-only repo metadata, explicit connection/disconnect; no posting |
| FR-27 | Reminders P1 | In-app due/focus list, notification opt-in and quiet hours, feature detect browser support; no promise while closed |
| FR-28 | Search P1 | Local indexed task/course/topic/research/project/career search; journal off by default; search filters |

## 5. Personal study migration

Use the current authorized Pratyaksh-Study-Plan-2027.html and companion checklists only after inspecting them at implementation. Observed snapshot: 167 study days Jan–Jun, 14 reserved exam days, AI/ML 49 domains/979 items, system design 14 modules, daily GATE 120 min, AI/ML/DSA/system design 90 min each; up to 60 min full stack/cloud on assigned days. These are starting estimates, not obligations or verified mastery. This totals 6.5–7.5 hours before college; planner must surface feasibility rather than forcing the targets.

Import individual topics, dates, source keys, blackout periods, ordered modules, resources and explicitly supplied statuses. Never execute HTML/scripts from import or assume unprovided completion. Preserve source checksum and import report. Import actual semester timetable and confirmed gym preferences; do not hardcode obsolete times or infer exam dates beyond source. Update/merge via preview; preserve existing progress.

## 6. Planning rules

- Use zoned instants for timed blocks, local dates for date-only values, end-exclusive intervals and positive integer-minute durations. Recurrence uses local time and timezone.
- Fixed classes, appointments, sleep/rest, breaks, holiday/exam blackout windows and user locks first. Detect existing conflicts without changing them.
- Rank eligible tasks by configurable domain/priority/deadline, prerequisite readiness and effort; then place in available gaps based on energy/difficulty. Hard deadlines cannot be passed silently. Use buffer, bounded horizon, minimum split lengths, no automatic overbooking.
- Preserve completed and started blocks, recurrence exceptions, user selections. Split only explicitly splittable tasks. Explain timing and unscheduled reasons. Apply selected proposal after revalidation and support conflict-safe undo.
- Low/normal/high = user-input capacity preference, not health diagnosis. Mode changes weights, not protected time. Report workload exceeds capacity and offer defer/reduce rather than pressure.

## 7. Nonfunctional requirements

| ID | Requirement |
|---|---|
| NFR-01 | WCAG 2.2 AA target; keyboard, accessible dialog/forms, focus rings, readable contrast, non-color labels, reduced motion |
| NFR-02 | Responsive 360/390/768/1024/1440 widths; no accidental overflow; mobile touch target preferred 44px |
| NFR-03 | Target warm/offline Today under 2s on representative device and responsive local interactions; measure, lazy-load heavier routes |
| NFR-04 | Atomic local writes and export/restore validation, visible sync and error state; no false save success |
| NFR-05 | Local-first privacy, user-scoped auth/RLS, no telemetry or AI context transfer without consent |
| NFR-06 | Strict TypeScript, Zod boundaries, feature modules, migrations, tests and documented decisions |
| NFR-07 | Graceful failure, retries, conflict handling, timer restart, safe destructive flows |
| NFR-08 | All enabled routes functional; no real user data hardcoded, sample data marked; lifecycle beyond 2027 |

## 8. Releases and boundaries

P0: shell, tasks, calendar, scheduling, study, university, focus, backups and offline. P1: research/career/projects, goals, energy, habits, fitness, journal, analytics, search, reminders and optional sync. P2: finance/travel, AI/integrations. Excluded: collaboration, public social sharing, native apps, bank links/trading, automated outbound communications, payments/billing, guaranteed closed-app notifications. No external account setup or publication without approval.

## 9. Specification ownership

DESIGN_SYSTEM.md owns visual/route requirements; ARCHITECTURE.md owns components/flows; DATABASE_SCHEMA.md owns entities, fields and enums; API_DOCUMENTATION.md owns payloads/endpoints; AGENTS.md owns agent rules; PHASE_BY_PHASE_PROMPTS.md owns implementation order; TESTING.md, SECURITY.md, DEPLOYMENT.md own gates/operations. Resolve contradictions across the relevant documents before implementation. Specifications are designs, not claims of implemented functionality.
