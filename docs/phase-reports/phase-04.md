# Phase 04 · Personal command center

Phase 03 baseline `43aaca0`. Work began on the upgrade branch and continued on `main` at the owner's request. The local main branch fast-forwarded to the existing `fab5562` commit. Git subsequently showed `56d712e` on both `main` and `origin/main`. Verification includes working-tree changes. The assistant issued no push or deployment command.

## HOME-01 · Layout

`src/domain/dashboard.ts` registers nine widgets and validates unique entries, legal widths and at least one visible card. `src/features/local/layout-editor.tsx` edits a draft via pointer handles and keyboard buttons. Save commits the active screen's order, visibility and widths. Escape discards edits. Reset applies the default draft. Daily targets starts hidden. Desktop (1024px and up), tablet (768–1023px) and single-column mobile have independent layouts.

`src/domain/entities.ts` and `src/lib/repository.ts` add optional workspace settings. Dexie v6 updates only the workspace missing layouts. Saving checks the workspace revision and writes only the workspace and its revision. Tests cover an earlier database with a pending outbox, invalid layouts, stale saves, unchanged unrelated records, a layout-free v4 archive and a customized export restored to a separate workspace. No SQL, service contract or external account changes. See ADR 012 and DATABASE_SCHEMA.md.

## HOME-02 · Live widgets

`src/features/local/workspace.tsx` delegates Today to `dashboard.tsx`. `src/app/layout.tsx` loads `dashboard.css`. Timeline and available time use scheduler windows, recurrence, buffers and check-in limits. Priorities, Inbox and Daily targets use existing task actions. Deadlines include tasks, conference submissions and career opportunities. Study counts mastered topics separately from those in progress. `focus.tsx` and `scheduler.tsx` retain their controls with links to the full tools. The shell handles initial loading and repository recovery. Schedule errors leave the other widgets usable. There are no simulated integrations or external data requests.

## Verification

The tests use isolated synthetic profiles. `tests/integration/local.test.ts` exercises data compatibility. `tests/e2e/dashboard.spec.ts` covers drag, keyboard movement, width, hiding and restoring, reset, cancellation, breakpoint isolation, reload and source updates. The controlled clock at 09:30 in Asia/Kolkata starts with 8h 30m. A 30-minute booking with two ten-minute buffers leaves 7h 40m. A check-in then caps capacity at 45m. Task completion updates both priorities and deadlines. Focus persists across reload.

Initial targeted checks exposed two timing issues in test assertions. The final tests wait for the save dialog to close and the persisted checkbox state before continuing. An ad hoc axe script needed a browser context, so the accessibility assertions moved into Playwright tests.

| Command | Result |
|---|---|
| `corepack.cmd pnpm lint` | Passed |
| `corepack.cmd pnpm typecheck` | Passed |
| `corepack.cmd pnpm test` | 39 passed in 5 files |
| `corepack.cmd pnpm check:contracts` | 19 enums, health route and empty SQL migration inventory passed |
| `corepack.cmd pnpm build` | 17 static pages and offline worker built |
| `corepack.cmd pnpm test:e2e dashboard.spec.ts --project=mobile --project=desktop --workers=2 --reporter=dot --timeout=20000` | 4 passed on rerun |
| `corepack.cmd pnpm test:e2e --workers=4 --reporter=dot --max-failures=2` | 95 passed in 1.6 minutes, no skips, including populated and editor axe scans |
| `git diff --check 43aaca0` | Passed with Windows line-ending notices |

## Synthetic screenshot evidence

| Viewport | Empty | Populated | Editor | Customized |
|---|---|---|---|---|
| 390×844 | [Empty](phase-04/390-empty.png) | [Sample](phase-04/390-populated.png) | [Editor](phase-04/390-editor.png) | [Custom](phase-04/390-custom.png) |
| 768×1024 | [Empty](phase-04/768-empty.png) | [Sample](phase-04/768-populated.png) | [Editor](phase-04/768-editor.png) | [Custom](phase-04/768-custom.png) |
| 1440×900 | [Empty](phase-04/1440-empty.png) | [Sample](phase-04/1440-populated.png) | [Editor](phase-04/1440-editor.png) | [Custom](phase-04/1440-custom.png) |

The full-page mobile screenshots show the fixed dock at the initial viewport edge. The content scrolls underneath. The editor uses a single column of rows on mobile. Tests also ran at 360×800 and 1024×768. The Phase 04 checks passed on the working tree.

## Recovery and limits

Keep a pre-upgrade JSON backup private. Recover into a separate workspace using a v6-compatible build. Avoid opening upgraded storage with an older build or downgrading IndexedDB in place. A previous strict JSON reader may reject the new optional field. Tests do not certify personal backups, physical touch devices, other browser engines or production deployment. Phase 05 requires separate approval.
