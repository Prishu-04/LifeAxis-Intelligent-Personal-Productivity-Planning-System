# LifeAxis One · Phase 02 · Aurora

Local branch `upgrade/lifeaxis-one-v2-phase-02` from Phase 01 commit `66fb8f3`. Scope is UX-01. Navigation regrouping, dashboard composition and planner interactions remain with their respective phases.

## Implementation

- `src/app/globals.css`, `workspace.css` and `local.css` map semantic Tailwind colors to two palettes. They distinguish primary text from action fills, reserve the gradient for accents, and limit glass to the mobile dock. `src/features/local/calendar.tsx` and its legend use the same four event tokens. Stored domain colors and event kinds remain unchanged.
- `src/app/layout.tsx` and `src/components/shell.tsx` resolve the browser preference before rendering and observe system changes. `src/features/local/settings.tsx` and `workspace.tsx` expose device settings and retain the quick theme switch. The system can always reduce motion.
- `src/components/ui.tsx` reuses the local button, card, labeled Field, native dialog and sheet, status toast and empty state. Loading and recovery use the shared skeleton and error state. The header, rail and onboarding share an original axis and orbit mark. The installed PWA icon is unchanged.
- `tests/e2e/shell.spec.ts` adds pre-hydration and contrast checks. `DESIGN_SYSTEM.md`, `README.md` and ADR 010 in `ARCHITECTURE.md` document the tokens and device preference policy. The repository has local components and no Motion dependency. Finite CSS variants provide the effects without adding a package or public gallery.

## Before and after

Synthetic empty Today workspace from the Phase 01 verification and the Phase 02 production build. Desktop uses full-page capture at 1440×900. Mobile shows the initial 390×844 viewport. Available time reflects the clock at capture.

| Screen | Original | Aurora |
|---|---|---|
| Desktop dark | [Before](phase-02/before-desktop-dark.png) | [After](phase-02/after-desktop-dark.png) |
| Desktop light | [Before](phase-02/before-desktop-light.png) | [After](phase-02/after-desktop-light.png) |
| Mobile dark | [Before](phase-02/before-mobile-dark.png) | [After](phase-02/after-mobile-dark.png) |
| Mobile light | [Before](phase-02/before-mobile-light.png) | [After](phase-02/after-mobile-light.png) |

Visual review confirmed the new mark, violet actions, tinted metric icons and priority accent. Existing sidebar, mobile dock and reading order remain in place. The mobile timeline continues below the fold. The screenshot comparisons retain the original dashboard layout.

## Verification

| Command | Result |
|---|---|
| `corepack.cmd pnpm lint` | Passed with zero warnings allowed |
| `corepack.cmd pnpm typecheck` | Passed after correcting possible undefined RGB channels in the new test |
| `corepack.cmd pnpm test` | 36 passed in 5 files |
| `corepack.cmd pnpm check:contracts` | 19 enums, health endpoint and empty SQL migration inventory passed |
| `corepack.cmd pnpm build` | Passed, 16 static pages and worker generated |
| `corepack.cmd pnpm test:e2e tests/e2e/shell.spec.ts --project=desktop --project=mobile --workers=3 --reporter=dot` | 12 passed in the targeted run. PowerShell reported exit 1 while piping stderr. The full run uses the direct command. |

The pre-hydration test blocks service workers and script downloads for one reload to inspect the saved theme before React can apply it. Contrast assertions use relative luminance for normal text and event labels (4.5 minimum), focus and input outlines (3 minimum). Supplementary `node -` Playwright and axe checks covered onboarding, Settings and Quick add in both themes at 390×900 and 1440×900. All 12 combinations returned zero tagged violations and zero document-width overflow.

`corepack.cmd pnpm test:e2e --workers=4 --reporter=dot` passed 75/75 in 1.1 minutes with no skips, including all 65 baseline cases. The five Chromium projects use 360×800, 390×844, 768×1024, 1024×768 and 1440×900. Coverage includes Today axe scans in both themes, persistence, system switching, motion preferences, keyboard focus wrapping and restoration, long labels, offline workflows and restore. Node emitted color environment warnings only.

## Data and limits

No API, archive, schema, package, migration, deployment or personal data changes. Synthetic local profiles only. Reverting the UI changes leaves the existing theme key readable and the optional motion key unused. No credentials required. No `test:db` or `format:check` script exists. Browser evidence is Chromium emulation. Physical devices, other engines, screen readers, 200% zoom and full WCAG conformance remain unverified.

**Gate** — Local Phase 02 checks passed. Phase 03 navigation and global app shell await owner approval.
