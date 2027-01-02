# Phase 03 · Navigation and global app shell

UX-02 on `upgrade/lifeaxis-one-v2-phase-03`, based on `cb82acf`. During verification the branch advanced to `eb03890`. Results cover the working tree including the subsequent menu sizing, search feedback, tests and documentation. No commit, push or deployment was performed by the assistant.

## Route map

| Section | Behavior |
|---|---|
| Home | `/` redirects to `/today`. Creation and restore remain available before workspace initialization. `/onboarding` remains recognized. |
| Planner | `/calendar`, `/tasks`, `/planning`, `/focus`, `/goals` |
| Inbox | `/inbox` uses existing local inbox tasks with search, filters and editing. No mail connection. |
| Workspaces | `/study`, `/university`, `/research`, `/projects`, `/career`. Breadcrumbs on `/study/:id` and `/research/:id` return to the parent. |
| Insights | Links to focus history, study progress and goal check-ins. |
| Connect | Explains unavailable providers and links to local settings. Notifications disclose that push is unavailable. |
| Settings | `/settings` retains appearance, data and recovery. The shell offers local switching when multiple workspaces exist. |

Preserved legacy paths for habits, fitness, journal, analytics, money and travel without advertising unavailable modules. Search supports Ctrl/Cmd+K, arrows, Enter and Escape. Task results open the existing editor. Alt+Q opens quick capture. Shortcuts yield to existing dialogs and form inputs.

## Files and recovery

`src/components/navigation.tsx` and `shell.tsx` implement the shell and dialogs. `src/app/globals.css` and `workspace.css` provide active markers, responsive layout and motion preferences. `src/features/preview/routes.ts`, `src/app/[...path]/page.tsx`, `src/features/local/{workspace,settings}.tsx` and `scripts/build-worker.mjs` map destinations and cache Inbox. Updated `tests/unit/routes.test.ts`, `tests/e2e/{shell,local,navigation}.spec.ts`, README, DESIGN_SYSTEM and ARCHITECTURE ADR 011.

No data migration, API, archive, dependency or credential change. Only synthetic profiles and localhost were used for verification. To roll back, rebuild the earlier shell with its matching worker. Inbox records remain accessible in Tasks. No database reset is required.

## Verification

| Command | Observed result |
|---|---|
| `corepack.cmd pnpm lint` | Pass |
| `corepack.cmd pnpm typecheck` | Pass |
| `corepack.cmd pnpm test` | 37/37 passed |
| `corepack.cmd pnpm check:contracts` | 19 enums, health and zero SQL migrations passed |
| `corepack.cmd pnpm build` | 17/17 static pages and worker generated |
| `corepack.cmd pnpm test:e2e navigation.spec.ts --project=mobile --project=desktop --project=tablet --workers=3 --reporter=dot --timeout=30000` | 6/6 passed |
| `corepack.cmd pnpm test:e2e --workers=4 --reporter=dot` | Final run 85/85 passed in 1.3 minutes, no skips. Node color warnings only. |

The Chromium tests cover the ten secondary destinations, history, detail breadcrumbs, local switching after restore, offline Inbox and Calendar, shortcuts, focus return, reduced motion and document width. The first supplemental capture reloaded before onboarding completed. Waiting for Today corrected the harness. Inspection found short mobile sheets filled 90% of the viewport. `fit-content` and a regression assertion fixed that gap.

Supplemental `node "$env:TEMP/opencode/phase03-check.cjs"` used a temporary Chromium profile and local zoom extension. At each size, Home, navigation and search returned zero axe violations under wcag2a, wcag2aa and wcag21aa tags. Home document width matched the viewport. Native browser zoom reported 2 with 720 CSS pixels at 1440px. The temporary diagnostic is outside the repository.

| Viewport | Synthetic captures |
|---|---|
| 390×844 | [Dock](phase-03/nav-390-home.png) · [Sheet](phase-03/nav-390-menu.png) |
| 768×1024 | [Drawer](phase-03/nav-768-menu.png) |
| 1280×800 | [Workspaces](phase-03/nav-1280-menu.png) |
| 1440×900 | [Sidebar](phase-03/nav-1440-home.png) · [Search](phase-03/nav-1440-search.png) |
| 1440×900 at 200% | [Home](phase-03/nav-zoom-home.png) · [Sheet](phase-03/nav-zoom-menu.png) |

Physical devices, screen readers, other browser engines and live production interaction remain unverified. Phase 03 is ready for review. Phase 04 requires owner approval.
