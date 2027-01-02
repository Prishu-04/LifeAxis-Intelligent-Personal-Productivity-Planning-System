# LifeAxis One 2.0 — Project Flow and Repository Structure

**Purpose:** Implementation map for the existing project. All diagrams are Mermaid and editable. Paths are proposed additions/mappings; first inspect actual tree, retain working files, and adapt instead of duplicating.

## 1. Product flow

```mermaid
flowchart TD
    A[Open LifeAxis] --> B{Existing workspace?}
    B -- No --> C[Create local or import backup]
    B -- Yes --> D[Load local records]
    C --> D
    D --> E[Today command center]
    E --> F[Capture task or event]
    F --> G[Validate and commit local]
    E --> H[Calendar and planning]
    H --> I[Move resize or generate proposal]
    I --> J{Valid and approved?}
    J -- No --> H
    J -- Yes --> G
    E --> K[Focus and execute]
    K --> L[Log actual progress]
    E --> M[Connect approved accounts]
    M --> N[Sync and display authorized records]
    N --> P[Select actionable item]
    P --> F
    G --> Q[Optional outbox]
    Q --> R[Authenticated sync]
    L --> S[Insights and weekly review]
    R --> E
    S --> E
```

## 2. Onboarding, migration and navigation

1. First open shows local create/import and optional sign-in. Explain data location, backup and that sign-in does not automatically integrate accounts.
2. Existing workspaces detected; migrate version safely with pre-upgrade backup guidance. Open Today, never reset data.
3. Ask timezone, locale and week start, availability, protected time and selected learning tracks. Defaults can be changed later. Privacy toggles off.
4. Home dashboard shows real empty states or explicitly labeled sample mode. Global quick-add, search and notification center. Desktop compact nav; mobile bottom bar (Home, Planner, Inbox, Workspaces, More) plus quick add.
5. Dedicated Settings for data/recovery, theme, accessibility, permissions, sync, connected accounts. Confirm disconnect and clarify deletion/cache behavior.

## 3. Calendar movement and recovery flow

```mermaid
sequenceDiagram
    participant U as User
    participant UI as Calendar
    participant D as Domain validator
    participant L as Local repository
    participant S as Optional sync
    U->>UI: Drag event to next day / resize
    UI->>UI: Ghost preview + snap + duration
    UI->>D: Candidate with current revision
    D-->>UI: Valid / conflict / protected
    alt Not allowed
        UI-->>U: Explain + restore original
    else Allowed local event
        UI->>L: Atomic update + undo operation
        L-->>UI: New revision
        UI-->>U: Moved + undo
        opt Cloud on
            L->>S: Idempotent outbox
        end
    else Linked external event
        UI-->>U: Preview provider and scope, confirm
        U->>UI: Approve
        UI->>S: Authenticated ETag-aware write
        S-->>UI: Success or conflict/error
        UI-->>U: Show true outcome / revert or resolve
    end
```

Rules: moving preserves duration except resize; all-day dates use exclusive end; timezone conversion is explicit, recurrence prompts this occurrence/series/future only if supported; locked protected/fixed/actual records obey existing rules. A keyboard Move action and accessible date/time editor are equivalent. Undo checks latest revision; if provider version changed, show conflict. Calendar time grid is visually primary; daily targets become a companion tab/panel rather than burying calendar. Planner can preview a 7-day realistic schedule, protecting classes and user-defined fixed gym blocks.

## 4. Multi-account connection lifecycle

```mermaid
stateDiagram-v2
    [*] --> Disconnected
    Disconnected --> Authorizing: Connect account
    Authorizing --> Connected: Verified callback and consent
    Authorizing --> Disconnected: Cancel or failure
    Connected --> Syncing: User or scheduled refresh
    Syncing --> Connected: Cursor committed
    Syncing --> Degraded: Quota or network error
    Degraded --> Syncing: Bounded retry
    Connected --> ReauthRequired: Token revoked or expires irrecoverably
    ReauthRequired --> Authorizing: Reconnect same account
    Connected --> Revoking: Disconnect
    Degraded --> Revoking: Disconnect
    ReauthRequired --> Revoking: Disconnect
    Revoking --> Disconnected: Cancel jobs, revoke and cleanup
```

Connect button selects provider; explain exact scope; redirect; server verifies state and grant; encrypt token; create separate connection for each provider subject; user picks allowed resource list. On failure do not mark connected. Manual refresh shows last successful time, stale badge and actionable reason. Never allow account A's data to enter account B. Reconnect same external subject updates connection; a new subject requires deliberate separate connection. Revoking one leaves other connections unchanged. Local-only task records linked to removed source retain user-authored content and unavailable-source marker.

## 5. Unified inbox and AI proposal flow

```mermaid
flowchart LR
    G[Gmail and Outlook] --> I[Normalized inbox]
    GH[GitHub activity] --> I
    T[Local tasks] --> I
    I --> F[Filter by type and account]
    F --> C[Open selected item]
    C --> P[Extract task or event draft]
    P --> V{Review source and validate}
    V -- Cancel --> C
    V -- Approve --> S[Save local item with source link]
    S --> H[Today and calendar]
```

AI does not get blanket inbox access. User selects allowed source/message, then draft extraction identifies dates, uncertainty and source links. Unknown dates remain unknown. Approve writes explicitly and independently from consenting to AI. Read-only browsing/open original included. No automatic send/forward/archive/delete in v2; external writes deferred or separately gated.

## 6. Workspaces and record relationships

- Study: root track → module → topic → milestone/check-in; link tasks and focus; GATE mock and DSA topic logs.
- University: timetable import preview → recurring classes/events → assignments/exams → task/deadline → review. Attendance based on actual counts, no invented percentage.
- Research: paper links/metadata → reading/experiment notes → project milestones → conference deadline; user supplies results and citations.
- Projects: canonical task IDs in Kanban → milestones → linked GitHub repository/issue activity; GitHub changes never fabricate project completion.
- Career: applications → stage/interview → task+calendar reminders; user input/approved email extraction; no application submission.
- Developer: GitHub authorized metrics/PRs → LeetCode permitted imports or manual practice → learning goals. Freshness/origin visible.
- Personal: habit check-ins, fitness session logs, private journal, optional travel/manual expenses; sensitive data excluded from external AI/share unless specifically enabled.
- Analytics: compute metrics from real sessions/tasks/targets using date range, explicit denominator, sources and freshness; no invented sample metrics outside demo.

## 7. Suggested repository structure

```text
existing LifeAxis repository/
  AGENTS.md                     # read first and follow
  README.md                     # accurate live status and features
  PROJECT_REQUIREMENTS.md       # existing, reconcile with v2 specification
  ARCHITECTURE.md               # existing architecture, update decision log
  DESIGN_SYSTEM.md              # existing, migrate semantic tokens
  DATABASE_SCHEMA.md
  API_DOCUMENTATION.md
  SECURITY.md
  TESTING.md
  DEPLOYMENT.md
  docs/
    v2/                        # five reference documents, if owner chooses
    decisions/                  # ADRs for sync, auth, provider access, design
    phase-reports/              # evidence and remaining blockers
  src/
    app/
      today/ tasks/ calendar/ focus/ planning/ goals/
      study/ university/ research/ projects/ career/
      inbox/ developer/ connect/ insights/ personal/
      settings/ assistant/     # adapt existing routes, preserve deep links
      api/v1/
        health/ sync/ connections/ inbox/ calendar/
        developer/ assistant/ jobs/ webhooks/
    components/
      shell/                    # dock/sidebar, search, profile, sheets
      ui/                       # existing shared primitives
      dashboard/                # registry, widgets, error boundaries
      motion/                   # centralized variants + reduce motion
    features/
      planner/ tasks/ focus/ study/ university/ goals/
      research/ projects/ career/ developer/ inbox/
      habits/ fitness/ journal/ analytics/
      integrations/            # safe client UI and types
      assistant/               # proposal UX
      sync/                    # UI/repository orchestration
    domain/
      entities/ ports/ schemas/ scheduling/ analytics/
    lib/
      db/                       # Dexie schema/version/transaction
      sync/                     # outbox, reconciliation, conflicts
      server/                   # server-only modules
        auth/ security/ jobs/
        integrations/           # registry + Google, Microsoft, GitHub, importer
        ai/                     # provider adapter, context, validation
      pwa/ notifications/
    hooks/ stores/ workers/ fixtures/
  supabase/
    migrations/ tests/
  tests/
    unit/ integration/ e2e/ security/ accessibility/ fixtures/
  public/ scripts/ .github/workflows/
  .env.example package.json pnpm-lock.yaml
```

Do not split working files merely to match this tree. A route may use existing feature names. Avoid importing server-only modules into client components. Use typed barrel exports sparingly and feature boundaries. Public demo route or explicit demo workspace uses synthetic fixtures isolated from personal data.

## 8. Execution order / dependencies

| Release | Phases | Dependency gate |
|---|---|---|
| R1 | 01 audit, 02 design, 03 nav, 04 Today, 05 calendar | Local regressions, data migration and responsive tests pass |
| R2 | 06 auth/sync, 07 connector engine, 08 Google, 09 mail | RLS/tenant isolation before real provider credentials; approvals before scopes or real sync |
| R3 | 10 developer, 11 academic/career/research, 12 personal | Core records remain canonical; provider features optional |
| R4 | 13 AI, 14 analytics/PWA, 15 release | Source permissions/AI safety and evidence before public claims |

Test matrix: local, no-config, offline, cloud staging with two accounts/two users, synthetic provider mocks, separately approved real provider smoke, mobile touch and keyboard. A phase report records files, commands, actual results, migrations, risks, unverified items and next step. Never claim a future phase completed from static mocks.
