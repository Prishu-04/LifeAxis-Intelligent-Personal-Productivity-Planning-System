# LifeAxis

**Settings → Connect** opens optional manual sync. On a configured installation, sign in with an existing account, review the upload scope, then choose **Keep local only** or **Enable sync and upload**. Use **Sync now** on each device. A second browser can download a workspace after signing in. Export a private backup before resolving conflicting edits. Signing out retains browser data. [Phase 06 report](docs/phase-reports/phase-06.md)

Open **Calendar** to switch between Day, Week, Month, Year and a seven-day Agenda. **Daily targets** opens the existing work tracker. **Tasks to schedule** lets you drag or select a task and review the slot. **Quick event** accepts phrases such as `Review tomorrow at 14:30 for 45 min`. Check the draft before saving. Select a flexible event to move or resize it with the keyboard or by touch. **Move events** previews a group shift. **Smart reschedule** proposes a seven-day plan starting today. [Phase 05 report](docs/phase-reports/phase-05.md)

Use **Today → Customize** to reorder widgets with the handles or arrow buttons, change widths, hide cards or restore Daily targets. Choose **Save layout** to keep changes for this workspace and screen size. **Reset layout** restores the defaults when saved. Desktop, tablet and mobile layouts are independent. See the [Phase 04 report](docs/phase-reports/phase-04.md).

[Phase 03 navigation](docs/phase-reports/phase-03.md) groups the existing tools under Planner and Workspaces. Home opens Today. Inbox shows local inbox tasks. Use **Ctrl/Cmd + K** to find pages, commands or tasks and **Alt + Q** to capture a task. On mobile, use More for Settings and shortcuts. Insights links to existing progress views. Connect explains which services are unavailable.

**Intelligent Personal Productivity & Planning System**

*Plan smarter. Progress with purpose.*

LifeAxis is a local-first Progressive Web App (PWA) for daily planning, academic learning, research, career development and personal goals.

> **Project status** — The original phases 00–05 and [planner imports](PLANNER_IMPORT.md) are the starting point for LifeAxis One v2. See the [v2 Phase 01 audit and test evidence](docs/phase-reports/phase-01.md) for implemented features, gaps and release status.

The [Phase 02 Aurora update](docs/phase-reports/phase-02.md) follows your device theme by default. Use the sun or moon button for a quick override. In **Settings → Appearance**, choose the system, light or dark theme and optionally enable **Always reduce motion**. These preferences apply to this browser across local workspaces.

---

## Table of Contents

- [Overview](#overview)
- [Planned Features](#planned-features)
- [Intelligent Scheduling](#intelligent-scheduling)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Development Roadmap](#development-roadmap)
- [Project Documentation](#project-documentation)
- [Testing and Quality](#testing-and-quality)
- [Privacy and Security](#privacy-and-security)
- [Deployment](#deployment)
- [Contributing and License](#contributing-and-license)

## Overview

Managing study, research, projects, deadlines, interviews, fitness and personal commitments across disconnected tools can create unrealistic plans and fragmented progress records.

LifeAxis starts with a private browser workspace and uses a deterministic scheduler. Authenticated cloud synchronization, provider integrations and AI assistance are planned.

The original 2027 personal-planner specification is the starting point. The product is designed to remain usable beyond 2027, with configurable goals, learning roadmaps and planning periods.

### Design principles

- **Meaningful progress:** distinguish time spent, tasks completed and knowledge mastered.
- **Realistic planning:** respect fixed events, protected rest, deadlines and available capacity.
- **Local-first:** keep core workflows usable offline after the initial successful load.
- **User control:** preview schedule changes, imports and AI suggestions before applying them.
- **Privacy by default:** cloud synchronization and external integrations are optional.
- **Accessible experience:** a responsive, original dark/light dashboard with keyboard alternatives.

## Planned Features

| Module | Capabilities |
| --- | --- |
| Today dashboard | Top priorities, upcoming schedule, inbox, focus hours, deadlines and progress summaries |
| Task management | Priorities, estimates, checklists, deadlines, filters and quick capture |
| Smart calendar | Daily, weekly, monthly and annual views; recurring events, time blocks and conflict detection |
| Adaptive scheduling | Availability-aware proposals, energy and priority modes, protected appointments and unscheduled-work explanations |
| Study management | Learning roadmaps, topic-level mastery, revision, GATE/DSA practice, mock tests and study evidence |
| University management | Timetables, courses, attendance, labs, assessments and assignment deadlines |
| Research workspace | Paper stages, literature, experiments, research assets, supervisor feedback and conference deadlines |
| Career and projects | Internship/placement pipeline, skill requirements, project milestones, Kanban views and repository links |
| Goals and habits | Annual-to-weekly goals, check-ins, configurable habit schedules and consistency |
| Focus and analytics | Focus timer, planned-versus-actual time, study progress and weekly/monthly reviews |
| Personal life | Workout plans/logs, private journal, optional manual expense tracking and travel planning |
| Data portability | Versioned workspace export, validation, import preview and restore |
| Optional cloud and AI | Authenticated synchronization, structured AI suggestions and read-only Calendar/GitHub integrations |

The full scope is prioritized in [Project Requirements](PROJECT_REQUIREMENTS.md). Optional features are intentionally disabled until implemented and configured.

## Intelligent Scheduling

The proposed scheduling engine separates **fixed commitments** from **flexible tasks** and calculates feasible time windows before generating a plan.

```mermaid
flowchart TD
    A[Capture tasks and commitments] --> B[Validate inputs and estimate effort]
    B --> C[Identify fixed and protected time]
    C --> D[Calculate available capacity]
    D --> E[Rank flexible tasks by priority, deadline and readiness]
    E --> F[Generate feasible plan]
    F --> G[Review schedule and unscheduled work]
    G --> H{User approves?}
    H -->|Yes| I[Revalidate and apply]
    H -->|No| J[Adjust preferences or tasks]
    J --> D
    I --> K[Track actual work and review]
```

Energy modes and exam, placement or research modes adjust discretionary workload; they do not automatically move fixed events or sacrifice protected rest. Task completion does not automatically imply academic mastery.

## Technology Stack

The table describes the target stack. See `package.json` and `pnpm-lock.yaml` for the installed foundation.

| Layer | Technology |
| --- | --- |
| Framework | Next.js App Router, React |
| Language | TypeScript |
| UI and styling | Tailwind CSS, shadcn/ui, Lucide, Motion |
| Calendar and interactions | FullCalendar, dnd-kit |
| Data visualization | Recharts |
| State management | Zustand (transient UI state) |
| Local persistence | IndexedDB, Dexie.js |
| Validation | Zod |
| Backend | Next.js Route Handlers |
| Optional cloud data and auth | PostgreSQL, Supabase |
| Optional AI | OpenAI API (server-side structured suggestions) |
| Testing | Vitest, Playwright |
| Build and delivery | pnpm, GitHub Actions, Vercel |

## System Architecture

LifeAxis follows a modular, local-first architecture with clearly defined feature and data boundaries.

```mermaid
flowchart LR
    U[Web / installed PWA] --> UI[Next.js + React]
    UI --> A[Feature application services]
    A --> D[Domain rules and scheduling engine]
    A --> R[Repository layer]
    R --> L[(IndexedDB / Dexie)]
    R --> O[Optional sync outbox]
    O --> API[Next.js API]
    API --> PG[(Supabase PostgreSQL)]
    API --> AI[Optional AI provider]
    API --> INT[Optional read-only integrations]
    A --> X[Local backup and import/export]
```

Core operations use local repositories and do not depend on remote API availability. Optional cloud synchronization will use authenticated, user-scoped transactions, version checks, idempotent mutation receipts and explicit conflict handling.

The scheduling engine is designed as testable domain logic independent of the UI framework. AI output will be treated as an editable proposal, not an autonomous database operation.

See [Architecture](ARCHITECTURE.md), [Database Schema](DATABASE_SCHEMA.md) and [API Documentation](API_DOCUMENTATION.md) for the detailed diagrams, entity contracts, project flow and API design.

## Project Structure

The target layout is shown below. Phase 00 reserves directories for later features.

```text
life-axis/
├── README.md
├── AGENTS.md
├── PROJECT_REQUIREMENTS.md
├── DESIGN_SYSTEM.md
├── ARCHITECTURE.md
├── DATABASE_SCHEMA.md
├── API_DOCUMENTATION.md
├── PHASE_BY_PHASE_PROMPTS.md
├── TESTING.md
├── SECURITY.md
├── DEPLOYMENT.md
├── src/
│   ├── app/                # App Router pages and API route handlers
│   ├── components/         # Shared UI and responsive shell
│   ├── features/           # Tasks, calendar, study, research, career, etc.
│   ├── domain/             # Entities, enums, schemas and ports
│   ├── lib/                # Database, sync, server and PWA adapters
│   ├── stores/             # Transient UI state
│   ├── hooks/
│   ├── workers/
│   └── fixtures/           # Synthetic development/test data only
├── public/                 # Manifest, original icons and offline shell
├── supabase/
│   ├── migrations/         # Versioned cloud schema
│   └── tests/              # RLS and transaction tests
├── tests/                  # Unit, integration and end-to-end tests
├── scripts/
├── .github/workflows/      # Continuous integration
├── .env.example
└── package.json
```

The original detailed specifications use the working title **Pratyaksh OS 2027**. LifeAxis is the proposed repository and product name for the same project.

## Getting Started

### Local development

Use Git, Node.js 24.21.0 (`.node-version`) and pnpm 12.31.0 (`packageManager`). Run these commands at the repository root. If pnpm is unavailable, prefix each pnpm command with `corepack` (`corepack.cmd` in Windows PowerShell). No environment file or credentials are needed. The optional `.env.example` contains placeholders only.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Next.js. `/` redirects to `/today` and `/api/v1/health` returns a minimal JSON response. Create a workspace or preview a LifeAxis JSON backup. Search pages and tasks with Ctrl/⌘ + K. Alt + Q opens Quick add and Alt + / shows shortcuts. Try “Review notes tomorrow for 30 min”, check the draft and save. Click a task title to edit it, use the star for today's top three, or open Tasks → Show → Trash to restore a deleted task.

For offline use, run `pnpm build` followed by `pnpm start` and visit the same localhost origin online once. Allow the service worker to install before disconnecting. Development mode skips registration. A first visit while offline cannot install the shell. Keep the same browser profile, scheme, hostname and port to access the same local records.

Browser data can be evicted and is readable to someone with access to the unlocked profile. In Settings → Data & recovery, export a private JSON copy regularly. Store it securely outside the repository. Backups include trash, are unencrypted and have a checksum for corruption detection. Import accepts LifeAxis v1 and v2 JSON up to 20 MiB and 50,000 records. Review counts and confirm to open a new copy. Switch back to the original via Settings. No automatic merge or upload occurs.

Read [AGENTS.md](AGENTS.md) before changes. Use synthetic data for development and tests. The phase prompts and diagram assets are local references excluded by the existing Git rules.

### Environment configuration

Leave optional services disabled until the relevant phase is complete. The planned environment variables include:

| Variable | Purpose | Required for local-only core? |
| --- | --- | --- |
| NEXT_PUBLIC_APP_URL | Hosted app origin | No |
| NEXT_PUBLIC_SUPABASE_URL | Cloud service endpoint | No |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Public cloud client key (RLS-protected) | No |
| APP_SYNC_ENABLED | Cloud sync feature flag | No |
| APP_AI_ENABLED | AI feature flag | No |
| OPENAI_API_KEY | Server-only AI provider key | No |
| APP_INTEGRATIONS_ENABLED | Read-only integration feature flag | No |

The full configuration list and deployment steps are in [Deployment](DEPLOYMENT.md). Never commit real credentials or expose privileged keys to the client.

## Development Roadmap

Each phase has its own completion gate and review.

- [x] Phase 00 — Repository foundation and tooling

- [x] Phase 01 — Responsive UI, original design system and navigation

- [x] Phase 02 — Local persistence, task management and Today dashboard
- [x] Phase 03 — Calendar, constraint-aware scheduler and focus timer

- [x] Phase 04 — Study roadmaps, GATE/DSA and university management

- [x] Phase 05 — Research, career, projects and goal management

- [ ] Phase 06 — Adaptive modes, habits, fitness and journal

- [ ] Phase 07 — Analytics, search, reminders and offline hardening

- [ ] Phase 08 — Optional authentication and cloud synchronization

- [ ] Phase 09 — Optional manual finance and travel modules

- [ ] Phase 10 — Optional AI assistant and read-only integrations

- [ ] Phase 11 — Security, accessibility, testing and release readiness

- [ ] Phase 12 — Approved deployment and personal onboarding

Phase 07 is the planned local-first core release checkpoint; the following phases add optional cloud and advanced features.

## Project Documentation

| Document | Description |
| --- | --- |
| [Project Requirements](PROJECT_REQUIREMENTS.md) | Product scope, workflows and acceptance criteria |
| [Design System](DESIGN_SYSTEM.md) | UI tokens, responsive layouts and component design |
| [Architecture](ARCHITECTURE.md) | System architecture, flow diagrams and detailed project structure |
| [Database Schema](DATABASE_SCHEMA.md) | Data model, ER diagram, constraints and migrations |
| [API Documentation](API_DOCUMENTATION.md) | Local repository contracts, server endpoints and sync protocol |
| [Agent Instructions](AGENTS.md) | Engineering conventions, agent workflow and AI assistant safeguards |
| [Testing](TESTING.md) | Quality assurance, tests and release gates |
| [Security](SECURITY.md) | Threat model, privacy controls and recovery |
| [Deployment](DEPLOYMENT.md) | Environment setup, release and maintenance runbook |

The documents collectively define the proposed implementation. Resolve inconsistencies against their stated responsibilities rather than creating incompatible contracts.

## Testing and Quality

Install Chromium once with `pnpm exec playwright install chromium` (add `--with-deps` on Linux CI). Build before running Playwright. It starts the production server on `127.0.0.1:3197` and checks the shell and health route at desktop, tablet and mobile widths.

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm check:contracts
pnpm build
pnpm test:e2e
```

Cloud database tests will be added during the synchronization phase:

```bash
pnpm test:db
```

The test strategy includes scheduling constraint tests, database integrity, offline recovery, synchronization conflicts, access isolation, responsive design, accessibility and end-to-end workflows. Use synthetic fixtures; do not put real personal records into test data.

The Phase 05 local gate passed on Windows on 1 January 2027: lint, type checking, 33 unit/integration tests, contract checks, dependency audit, production build and 45 Chromium checks across five viewport sizes. Phase 05 checks cover hierarchical goal validation, measured check-ins, linked task status, research and career records, reference validation and local persistence. All Phase 05 manual records in tests are synthetic; no research data or opportunity was invented as a user record. Hosted CI and physical-device installation remain unverified. Refer to [Testing](TESTING.md) for the full quality plan.

## Privacy and Security

- Default to local-only data storage; disclose browser storage eviction and shared-device risks.
- Require explicit opt-in for cloud synchronization, external integrations and AI context sharing.
- Exclude journal and other sensitive data from cloud sharing by default.
- Protect cloud records with authenticated ownership, Row Level Security (RLS) and scoped server transactions.
- Validate inputs, imports, mutations and AI suggestions; never execute untrusted imported HTML.
- Keep credentials server-side; use no real personal data in repository fixtures, logs or screenshots.
- Support backup, previewed restore and recoverable conflict/deletion flows.

Local-first does not imply end-to-end encryption. The above controls are design requirements, not a completed security audit. See [Security](SECURITY.md).

## Deployment

[Open LifeAxis on Vercel](https://life-axis-intelligent-personal-prod.vercel.app/). Vercel Authentication may require sign-in. The hosted app stores your records in IndexedDB for that browser profile and origin. Localhost, preview domains and production have separate storage. Use **Settings → Export JSON** before changing browsers or origins. Keep the unencrypted file private and restore it as a new workspace. See the [deployment runbook](DEPLOYMENT.md).

## Contributing and License

Follow [AGENTS.md](AGENTS.md) and the project documentation when implementing changes. Keep features modular, use accessible and original UI components, add tests, and document any changes to contracts or design decisions.

A software license has not yet been selected. Do not assume a particular open-source license until the repository owner chooses and adds one.

---

**LifeAxis** — An adaptive workspace for managing time, learning, work and personal goals.
