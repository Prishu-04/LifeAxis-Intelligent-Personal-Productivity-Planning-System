# LifeAxis One v2 · Phase 01 audit and foundation

2 January 2027 · Local branch `upgrade/lifeaxis-one-v2-phase-01` from `main` at `ab55d5cd1cc3907683efe2eecffc5f8cc58a2b4a`. Initial status matched `origin/main` with five untracked `docs/v2/` inputs. Those files were left intact. No release, push, credential change, dependency change or migration.

## What changed

**FR-02 / PLAN-01, week start only.** `src/features/local/settings.tsx` already saves Monday through Sunday as 1–7 through `createWorkspace` or `repo.configure`. `workspaceSchema` enforces that range. `src/features/local/calendar.tsx` omitted `firstDay`. FullCalendar therefore chose Sunday even when reload confirmed a different stored value. The sole runtime change passes `state.workspace.week_start % 7` to FullCalendar. Sunday becomes 0. All other days retain their number. No existing record needs rewriting.

Reproduce on the original build with a fresh workspace, accept Monday, reopen Settings and visit `/calendar?date=2027-01-06`. Compare the first column in week and month, then save Sunday and Wednesday separately and repeat. In Chromium at 1440×900, 768×1024 and 390×844, all three stored selections survived reload. Both views always began on Sunday, January 3 in week view. Sunday was the passing control. The new regression exercises this path without changing recurrence or the separate date-anchored Daily Targets range.

`tests/e2e/foundation.spec.ts` adds the synthetic workspace, capture and calendar checks. `tests/integration/local.test.ts` adds a linked backup fixture. `README.md` and `DEPLOYMENT.md` correct hosting status. `ARCHITECTURE.md` records ADR 009. This report and `phase-01/` contain the audit and screenshots. Rollback requires removing the `firstDay` option only. No storage rollback is needed.

## Production evidence, separate from local checks

Read-only Vercel lookup for [production](https://life-axis-intelligent-personal-prod.vercel.app/) returned `READY`, target `production`, deployment `dpl_ADZwF5cG1gQfQKwbCCHx3s2m5Yas`, Git revision `ab55d5c`. Authenticated `vercel.cmd curl` requests to `/api/v1/health` and `/calendar` returned HTTP 200 with `ok` / `v1` and `Calendar · LifeAxis` respectively. This verifies the protected endpoints only. All interactive tests ran locally. Production remains on the original code.

## Current implementation and v2 gaps

The root phase numbers describe the original product. The v2 Master Prompt starts a separate sequence. The existing implementation and data contracts remain authoritative for this audit. The proposed schema, API catalog, design tokens and navigation are future work. The 95-point target has not been scored.

The root redirects to `/today`. `src/app/[...path]/page.tsx` generates thirteen named paths and delegates to `features/local/workspace.tsx` or `scheduler.tsx`. `features/preview/routes.ts` also recognizes `/study/:id` and `/research/:id`. Their registry is unit tested. Direct production loading of detail paths was not verified. Unknown paths use `notFound`. No route changed.

| v2 IDs | Route or boundary | Existing behavior and outstanding work |
|---|---|---|
| UX-01, UX-02 | `/onboarding`, `/settings`, `components/shell.tsx`, `ui.tsx` | Local creation, preferences, themes, sidebar, mobile navigation, dialogs and keyboard search work. Aurora and regrouped navigation are planned. |
| HOME-01–02 | `/today`, `workspace.tsx` | Real priorities, inbox, available minutes, timeline, deadlines, study and focus. Layout is fixed. Widget configuration is absent. |
| PLAN-01–04 | `/calendar`, `calendar.tsx`, `daily.tsx`, `domain/recurrence.ts` | Day, week, month, year, daily targets, flexible move/resize, block kinds, zoned daily/weekly/monthly rules, exceptions and exclusive all-day ends. Week start was broken. Agenda, account filters and full view persistence remain gaps. |
| PLAN-05–06 | `/tasks`, `/planning`, `tasks.tsx`, `planning.ts`, `domain/schedule.ts` | Quick capture, estimates, checklists, linked slots, capacity, reasons for unplaced work, selective apply and plan undo. Multi-item movement and richer capture remain partial. |
| PLAN-07 | `/focus`, `focus.tsx`, `domain/focus.ts` | Timestamp intervals, pause/resume, reload recovery, task/topic links and session history. Broader planned-versus-actual reporting remains open. |
| STUDY-01 | `/study`, `study.tsx`, `import.ts`, `domain/materials.ts` | Local roadmaps, attempts, evidence-based mastery, mocks, review dates, workload estimates and scheduling. Folder readers extract supported content. Private references are session-only. |
| UNI-01 | `/university`, `university.tsx`, `domain/university.ts` | Semesters, courses, recurring classes/labs, attendance and assessment deadlines. No external timetable synchronization. |
| RES-01 | `/research`, `work.tsx` | Paper stages, citations, experiments, feedback, linked assets and submissions. Assets are references. No citation provider. |
| DEV-01, CAREER-01 | `/projects`, `/career`, `work.tsx` | Project boards, linked tasks and goals, idea library, opportunities, stages, next tasks and interview events. No live repository or coding activity feed. |
| LIFE-01–02, ANA-01, NOT-01 | `/goals`, `work.tsx`, route registry | Goals and measured check-ins work. Habits, fitness, journal, money, travel and analytics names have no working module. Notifications show an empty state. |
| AUTH-01, SYNC-01, SEC-01 | `lib/repository.ts`, `local/service.ts`, `domain/archive.ts` | Local validation, revision checks, export and recovery work. No account auth, cloud transport, conflict center or provider audit history. Vercel access protection is separate. |
| CON-01–08, INBOX-01–02, AI-01–03 | Future provider and assistant boundaries | No live connectors, mail inbox, semantic index or AI actions. Today’s inbox lists tasks. Manual references do not grant account access. |
| MOB-01, REL-01 | `public/manifest.webmanifest`, `lib/worker.js`, `scripts/build-worker.mjs`, `.github/workflows/ci.yml` | Static shell caching and local offline flows exist. CI declares frozen installation, checks and Chromium. Physical-device install, production offline updates, staged rollback and release quality remain unverified. |

**Stack reconciliation.** Node `v24.21.0`, Corepack pnpm `12.31.0`, lockfile format 9 with separate manager and application sections. Next `16.5.3`, React `19.3.1`, TypeScript `6.0.3`, Tailwind `4.3.5`, FullCalendar `6.1.22`, Dexie `4.4.7` and Zod `4.6.7` are pinned. The v2 description assumes Motion, dnd-kit and shadcn. The manifest has no Motion or dnd-kit dependency. Existing local UI primitives and FullCalendar interaction handle those surfaces. No additional library was installed. `domain/materials.ts` uses browser File and DOMParser APIs despite the proposed pure-domain boundary.

## Prioritized follow-up

1. **Protect data before storage changes.** Keep the recovery drill below as a prerequisite. Exercise legacy formats with frozen exports before changing validation or defaults. Keep sync, integrations and AI inactive. No credentials are required for the current app.
2. **Calendar integrity.** Week start is addressed here. The all-day move path returns before the timed locked-conflict check. Review parity with timed moves, stale edits, keyboard alternatives, resize and undo using synthetic interactions before expanding calendar behavior. This is a code-review risk, not a reproduced data loss.
3. **Navigation and accessibility.** Preserve detail URLs and offline entry points. Review empty-panel spacing, mobile sticky navigation and long text. Verify zoom and reduced motion before claiming accessibility conformance. Keep redesign and widget work behind their phase approvals.
4. **Later releases.** Require tenant isolation, opt-in and real provider verification before any connection. Keep partial modules labeled. Reconcile proposed API names, browser adapter placement and target dependencies at their owning phases.

## Data protection and migration rehearsal

`lifeaxis-catalog` v1 stores workspace pointers. Each `lifeaxis-<uuid>` database has independent versions. v1 covers core records, revisions, operations and outbox. v2 adds import provenance. v3 adds plan changes, study and recurrence indexes. v4 adds learning evidence and university records. v5 adds goals, projects, research, career and links. The outbox store alone provides no replication. UI writes use the local repository and transactional validation. `supabase/migrations` contains a placeholder and zero SQL migrations. The only implemented HTTP route is `GET /api/v1/health`. `scripts/check-contracts.mjs` checks 19 enums, that route and the empty SQL inventory. It does not exercise the proposed cloud API.

The existing private export was checked by filesystem metadata only (9,038,220 bytes). Its contents, freshness and recoverability were not verified. It stayed outside the repo. Browser data was never opened in a personal profile. The application exports unencrypted v4 JSON, accepts schemas 1–4 and checks size (20 MiB), count (50,000), checksum, ownership and links. Restore assigns a new workspace ID and retains record IDs. Browser storage is origin-specific. JSON is not a copy of the local operations, revisions or pending outbox.

For any future migration, export from the original profile before upgrading. Keep a private untouched copy and verify preview and restore in an isolated profile. Use frozen synthetic old IDB databases and archives for each supported version, including pending operations, deleted records, repeated import keys, recurrence exceptions, timezone changes and linked academic/work records. Compare IDs, counts, relationships, settings, revisions and outbox before and after open, reopen and re-export. Test interrupted upgrades, duplicate import, bad checksum and quota failure. Stop on divergence. Keep the source database and pending operations intact, recover into a separate workspace and compare before switching. Never clear the original or downgrade its schema in place.

The existing fake IndexedDB test opens a minimal v1 store through the current adapter and checks a task, revision and pending outbox. Existing tests cover legacy archive normalization and checksum rejection. The new synthetic v4 drill imports a timed CSV task, trashes another, exports, previews, restores separately and checks Sunday preference, block and task IDs, trash, duplicate detection and unchanged source snapshot. Full historical databases and quota failure remain future rehearsal work.

## Local regression inventory and results

| Command | Original baseline | After fix |
|---|---|---|
| `corepack.cmd pnpm lint` | Pass | Pass, zero warnings allowed |
| `corepack.cmd pnpm typecheck` | Pass | Pass |
| `corepack.cmd pnpm test` | 35 passed in 5 files | 36 passed in 5 files |
| `corepack.cmd pnpm check:contracts` | Pass | Pass, 19 enums, health route, zero SQL migrations |
| `corepack.cmd pnpm build` | Pass, 16/16 static pages | Pass, 16/16 and worker generated |
| `corepack.cmd pnpm test:e2e --workers=4 --reporter=dot` | 55 passed in 49.5 s | 65 passed in 57.2 s |

No original test failures or skipped cases. `corepack.cmd pnpm test:e2e tests/e2e/foundation.spec.ts --project=desktop --project=mobile --project=tablet --workers=3 --reporter=dot --timeout=60000` against the unchanged app produced 3 screenshot passes and 3 week-start failures as described above. All those cases passed in the final full run. `corepack.cmd pnpm test tests/integration/local.test.ts` passed 6/6. `git diff --check` passed with Windows line-ending notices. Playwright emitted color environment warnings. `test:db` and `format:check` are absent. No cloud database, formatter or provider tests were applicable.

- `tests/unit/contracts.test.ts` and `routes.test.ts` cover typed dates, enums, validation and route resolution. `schedule.test.ts` covers capacity, protected windows, DST, recurrence, planning selection and focus intervals.
- `tests/unit/study.test.ts` covers study evidence, imports, attendance, conflicts, v2 archive normalization, goals and reference integrity. `tests/integration/local.test.ts` covers transaction rollback, stale edits, migrations, archive recovery and capture.
- `tests/e2e/shell.spec.ts` covers external request checks, keyboard navigation, dialogs, Today light/dark axe checks and health. `local.spec.ts` covers offline task and calendar flows, imports, backups, focus recovery, study, university and linked work. `foundation.spec.ts` adds two cases per viewport. Chromium projects use 1440×900, 1024×768, 768×1024, 390×844 and 360×800.

## Baseline Today screenshots

Full-page PNGs captured before the runtime fix. Heights below identify the initial viewport. The sample adds one synthetic 30-minute inbox task with a priority and deadline. Clock-dependent values vary. The test writes fresh captures to `test-results/` without replacing these originals.

| Viewport | Empty | Sample |
|---|---|---|
| 390×844 | [Empty](phase-01/today-390-empty.png) | [Sample](phase-01/today-390-sample.png) |
| 768×1024 | [Empty](phase-01/today-768-empty.png) | [Sample](phase-01/today-768-sample.png) |
| 1280×800 | [Empty](phase-01/today-1280-empty.png) | [Sample](phase-01/today-1280-sample.png) |
| 1440×900 | [Empty](phase-01/today-1440-empty.png) | [Sample](phase-01/today-1440-sample.png) |
| 1920×1080 | [Empty](phase-01/today-1920-empty.png) | [Sample](phase-01/today-1920-sample.png) |

Visual review showed the desktop sidebar and paired cards, tablet drawer trigger and mobile priority-first stack. The sample appears in priorities, inbox and deadlines. No document-width overflow was detected. On mobile the fixed navigation overlays the timeline at the initial viewport edge in full-page captures. Desktop empty panels have substantial free space. These are baseline observations for later design review. The checks do not establish full WCAG compliance, real-device performance or cross-browser parity.

**Gate:** Phase 01 ready for review. No authorization to proceed. Phase 02 (Aurora design system) is pending owner approval. No integration, redesign or production change was made.
