# Phase 06 — Optional authentication and cross-device sync

AUTH-01 and SYNC-01 were exercised locally on `main` with synthetic accounts and workspaces. Hosted verification remains pending approval. The default is `APP_SYNC_ENABLED=false`.

## User flow

Open Settings → Connect. Request a code for an existing account. Signing in grants no external service access. Preview the workspace and decline or explicitly enable upload. On another browser, create a local workspace, sign in, and download the cloud workspace. The local starter copy remains separate. Use Sync now on each device. Pause retains changes. Sign-out keeps browser copies. Export a private backup before selecting a conflict resolution.

[Desktop consent preview at 1440×900](phase-06/preview.png) · [Mobile conflict review at 390×900](phase-06/conflict.png)

The first mobile capture showed unchanged domains and windows alongside a renamed workspace. The repository now skips those writes. The final capture shows the two names, expandable full versions and both choices above the navigation bar.

## Changes

- `src/features/local/{settings.tsx,sync-panel.tsx,sync.ts}` and `src/components/{shell,navigation}.tsx` provide consent, status, account and conflict controls.
- `src/domain/{sync,calendar}.ts` and `src/lib/repository.ts` define validation, atomic offline operations, projected versions, conflict resolution and Dexie v7. JSON v4 backups exclude the queue, cookies and sync binding. Restore starts local with a new workspace ID.
- `src/app/api/v1/[...sync]/route.ts`, `src/lib/server/sync.ts` and `supabase/migrations/202701020001_sync.sql` implement authenticated scoped access, owner membership, RLS, staged uploads, revision checks, receipts, cursors and tombstones. The SQL migration ran only in disposable Docker databases.
- Pinned Supabase JS, postgres and Vercel Functions in the manifest and lockfile. Updated `.env.example`, the contract inventory, README, ADR 014, schema, API, testing, security and deployment guidance. Added `scripts/test-sync.mjs`, local migration coverage, integration tests and the no-config browser test.

## Checks

| Command | Observed result |
|---|---|
| `corepack.cmd pnpm lint` | Passed with zero warnings |
| `corepack.cmd pnpm typecheck` | Passed |
| `corepack.cmd pnpm test` | 47 passed across seven files including migration, restore, restart and both conflict choices |
| `corepack.cmd pnpm check:contracts` | Passed for 19 enums and route and migration inventories |
| `corepack.cmd pnpm build` | Passed with 17 static pages, dynamic API and offline worker |
| `corepack.cmd pnpm test:db` | Passed against disposable PostgreSQL and Supabase Auth with a local mail catcher |
| `corepack.cmd pnpm test:e2e --workers=4 --reporter=dot` | Final build passed 120 tests in 2.0 minutes with no skips. Chromium viewports were 360×800, 390×844, 768×1024, 1024×768 and 1440×900. |
| `git diff --check dd5da2b` | Passed with Windows line-ending notices |

The database run exercised sign-in, decline without enrollment, lost receipt after commit, reload and retry with one receipt, mismatched replay rejection, repeated staging, paginated pull, deletion, cookie refresh, origin denial, cross-owner API isolation, direct RLS reads and denied inserts. Separate Chromium contexts exercised download, offline editing, concurrent changes, 409 handling, resolution, reload and logout. The test uses a local gateway proxy and test `auth.uid()` function. A 1024×900 browser represented the second account.

Early runs exposed a form input composition error, order-sensitive conflict comparison and PostgreSQL JSON double serialization. Retesting confirmed the fixes. An isolated database query showed the driver stored stringified input as a JSON string until explicitly converted through SQL text.

## Remaining gates and recovery

Sync is manual. Consent covers the linked workspace as a whole. Journal, finance and workout records are outside the supported registry. Private content in ordinary notes is included. Conflict choices apply to all overlapping records together. Rejected schedule or linked-record changes may require manual reconciliation. Retain local copies and export before recovery. Historical records remain in the change log. The server validates the full resulting workspace and limits it to 20 MiB and 50,001 rows including workspace metadata. Large histories and multi-instance rate limiting still need staging tests.

No real email, hosted project, personal data, staging or production migration was used. Hosted TLS, gateway, email delivery, physical devices and other engines remain unverified. See [deployment steps](../../DEPLOYMENT.md) for the owner approval gate. Phase 07, the LifeAxis Connect integration framework, has not started.
