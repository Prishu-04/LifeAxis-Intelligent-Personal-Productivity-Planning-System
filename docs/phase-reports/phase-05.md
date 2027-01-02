# Phase 05 · Calendar and smart planner

Work stayed on `main`. The Phase 04 documentation and test changes already present at handoff are included in `02a8bd5`. During work, the local and remote-tracking main refs advanced through `6aa4a8b` outside the assistant's commands. The checks cover the local working tree. No assistant push, deployment, personal backup, external provider or production database was used.

## Implemented behavior

| Requirement | Outcome |
|---|---|
| PLAN-01 | Calendar leads the route. Daily targets and the task tray open on demand. Day, Week, Month, Year and seven-day Agenda share workspace time, locale and date selection. Mobile defaults to Day. Swipe between periods outside Week, which scrolls horizontally. The selected view, date and filters persist per workspace on this browser. A dated link overrides the stored date. The only available account is local. |
| PLAN-02 | Drag and resize flexible standalone events on a 15-minute grid. The mirror previews the proposal. Select or tap an event to edit the start or end. Moving preserves duration. The shell offers Undo for 15 seconds. The inverse and change commit together. A newer revision prevents stale undo. |
| PLAN-03 | Fixed and protected commitments require a direct confirmation in the form. Actual and completed blocks remain read-only. Flexible changes validate against the full resulting calendar and protected windows even with filters active. Actual time remains separate from reserved time. Existing conflicts stay visible. |
| PLAN-04 | Timed events use instants. All-day dates have exclusive ends. Choose one occurrence or the entire series. A moved exception appears at its destination even outside the original series range. Series edits use the original start and source timezone. |
| PLAN-05 | Drag or select a task for a draft. Preview a group shift in days or minutes and apply it atomically. Smart reschedule offers deterministic replanning or filling gaps while retaining bookings. Review dates in the workspace zone, choose changes or cancel. The reviewed proposal stays fixed until a strategy change or reopening. |
| PLAN-06 | Quick event parses supported relative or ISO dates, 24-hour times with `at HH:mm` and durations. The editable draft retains ambiguous text. Only Save event writes. |

## Files and data

`src/features/local/calendar.tsx`, `calendar-tools.tsx`, `event-editor.tsx` and `src/app/local.css` implement the views and controls. `scheduler.tsx` and `import.ts` share the existing scheduling and daily work flows. `src/domain/calendar.ts`, `recurrence.ts` and `src/lib/repository.ts` implement validation, occurrence expansion and atomic undo. See ADR 013, DATABASE_SCHEMA.md, DESIGN_SYSTEM.md and README.md. No new dependency, paid plugin, migration, API, archive version or sync change. The undo entry is local to the workspace database. Backups contain the saved records and exclude temporary undo and view state.

`tests/integration/calendar.test.ts` covers civil date boundaries, DST gaps and folds, moved exceptions, rollback, direct confirmation and revision checks. `tests/e2e/calendar.spec.ts` exercises the real calendar, drag, resize, keyboard, touch, undo, recurrence, conflict correction, task placement and reload. The dashboard, foundation and local browser tests open Daily targets or Week explicitly. The offline fixture separates its flexible series from a fixed all-day commitment.

## Verification on synthetic workspaces

| Command | Result |
|---|---|
| `corepack.cmd pnpm lint` | Passed with zero warnings |
| `corepack.cmd pnpm typecheck` | Passed |
| `corepack.cmd pnpm test` | 43 passed in six files |
| `corepack.cmd pnpm check:contracts` | Passed for 19 enums, health route and empty SQL migration inventory |
| `corepack.cmd pnpm build` | 17 static pages and offline worker built |
| `corepack.cmd pnpm test:e2e --project=desktop --project=mobile --grep 'offline calendar\|week-start\|daily plan import\|Today reflects\|project idea' --workers=3 --reporter=dot --timeout=17000` | 10 passed |
| `corepack.cmd pnpm test:e2e calendar.spec.ts --grep 'drag to next' --workers=4 --reporter=dot --timeout=22000` | Five passed after aligning snap and row intervals |
| `corepack.cmd pnpm test:e2e --workers=4 --reporter=dot --max-failures=3` | 115 passed before the final keyboard accessibility changes |
| `corepack.cmd pnpm test:e2e calendar.spec.ts --grep 'calendar keyboard' --project=desktop --project=mobile --workers=2 --reporter=dot` | Two passed after the final fix, including axe scans of empty and populated grids |
| `corepack.cmd pnpm test:e2e --workers=4 --reporter=dot` | Final build passed all 115 tests in 2.0 minutes with zero skips or failures |
| `git diff --check 02a8bd5` | Passed with Windows line-ending notices |

The first focused runs found a mobile Undo stacking issue and a horizontal drag that added 15 minutes. The corrected grid uses a 15-minute row for each snap target. Screenshot review caught an opaque axis covering the hour labels. The empty calendar also lacked a keyboard scroll target. Putting a focusable region inside the grid disrupted its ARIA hierarchy. The final implementation focuses FullCalendar's existing row. The accessibility checks use the wcag2a, wcag2aa and wcag21aa tags. These checks do not certify full WCAG conformance.

Supplemental Playwright runs used `node -` against the local production build. Dragging a task onto January 6 at 10:00 produced a 30-minute editable draft and zero saved events until approval. Exactly one linked event survived reload. A touch-emulated all-day event on December 31 ended exclusively on January 1. Offline reload retained the January 1 selection and returning to December 31 showed one event.

The final suite ran in Chromium at 360×800, 390×844, 768×1024, 1024×768 and 1440×900. A supplemental 1280×800 check moved two events to the next day together and restored both with one Undo. The first attempt reached the Playwright server after shutdown. The rerun passed using a dedicated local server. Short events can truncate metadata in Week. The event editor and Agenda provide the full interval and source.

## Interaction screenshots

| Viewport | Day | Week | Drag | Resize | Group preview | Rejected slot |
|---|---|---|---|---|---|---|
| 1440×900 | [Day](phase-05/1440-day.png) | [Week](phase-05/1440-week.png) | [Drag](phase-05/1440-drag.png) | [Resize](phase-05/1440-resize.png) | [Preview](phase-05/1440-preview.png) | [Conflict](phase-05/1440-conflict.png) |
| 768×1024 | [Day](phase-05/768-day.png) | [Week](phase-05/768-week.png) | [Drag](phase-05/768-drag.png) | [Resize](phase-05/768-resize.png) | [Preview](phase-05/768-preview.png) | [Conflict](phase-05/768-conflict.png) |
| 390×844 | [Day](phase-05/390-day.png) | [Week](phase-05/390-week.png) | [Drag](phase-05/390-drag.png) | [Resize](phase-05/390-resize.png) | [Preview](phase-05/390-preview.png) | [Conflict](phase-05/390-conflict.png) |

[Dark calendar after dropping a task](phase-05/task-drop.png) · [Offline year boundary](phase-05/390-offline.png)

## Limits and recovery

Keep a private JSON backup before upgrading. Restore a backup to a separate workspace for recovery. Browser preferences are device-local and unavailable when storage is blocked. Group moves accept standalone flexible events in the current filtered period. Recurring events require explicit form scope. Flexible series must fit the 11-year conflict validation horizon. When exceptions exist, changing the series start date or recurrence pattern is blocked to preserve those exceptions. The existing recurrence engine skips nonexistent and ambiguous wall times. No linked external accounts exist in this build. Provider writes remain disabled. Physical touch hardware, other engines and production were outside local verification. Stop before Phase 06 pending owner approval.
