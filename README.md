# LifeAxis

**Intelligent Personal Productivity & Planning System**

*Plan smarter. Progress with purpose.*

LifeAxis is a proposed local-first Progressive Web App (PWA) that brings daily planning, academic learning, research, career development and personal goals into a single workspace. It is designed to help users build realistic schedules, protect important commitments and measure meaningful progress—not merely check off tasks.

> **Project status:** Specification complete; implementation planned. The features, architecture and technology choices below describe the intended product. The application has not yet been built, deployed or tested.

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

LifeAxis aims to solve this through a unified, adaptive planning environment. The application starts with a private local workspace and supports optional authenticated cloud synchronization. Its core scheduler uses deterministic, constraint-aware logic; an optional AI assistant can help draft tasks and reflect on progress, but is not required to use the planner.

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

~~~mermaid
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
~~~

Energy modes and exam, placement or research modes adjust discretionary workload; they do not automatically move fixed events or sacrifice protected rest. Task completion does not automatically imply academic mastery.

## Technology Stack

The following stack is proposed; compatible stable dependency versions will be selected and pinned during Phase 00.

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

~~~mermaid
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
~~~

Core operations use local repositories and do not depend on remote API availability. Optional cloud synchronization will use authenticated, user-scoped transactions, version checks, idempotent mutation receipts and explicit conflict handling.

The scheduling engine is designed as testable domain logic independent of the UI framework. AI output will be treated as an editable proposal, not an autonomous database operation.

See [Architecture](ARCHITECTURE.md), [Database Schema](DATABASE_SCHEMA.md) and [API Documentation](API_DOCUMENTATION.md) for the detailed diagrams, entity contracts, project flow and API design.

## Project Structure

The planned repository layout is shown below. At the documentation stage, only the specification files exist; application directories will be created during implementation.

~~~text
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
~~~

The original detailed specifications use the working title **Pratyaksh OS 2027**. LifeAxis is the proposed repository and product name for the same project.

## Getting Started

### Current stage: implementation planning

1. Create or open the authorized GitHub repository named **life-axis**.
2. Place this README and the ten specification documents in the repository root.
3. Read [AGENTS.md](AGENTS.md) for implementation standards.
4. Start with **Phase 00** in the [Phase-by-Phase Prompts](PHASE_BY_PHASE_PROMPTS.md).
5. Review the completion checks before starting each subsequent phase.

### Local development (after Phase 00)

Prerequisites: Git, the Node.js and pnpm versions pinned by Phase 00, and an accessible local browser. Supabase and AI credentials are not required for the initial local-only build.

Once the scaffold, lockfile, scripts and environment template exist, use:

~~~bash
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm dev
~~~

On Windows PowerShell, use the equivalent copy command:

~~~powershell
Copy-Item .env.example .env.local
~~~

Open the local URL printed by the development server.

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

Every phase is currently **planned** and must pass its own completion gate before the next phase begins.

- [ ] Phase 00 — Repository foundation and tooling
- [ ] Phase 01 — Responsive UI, original design system and navigation
- [ ] Phase 02 — Local persistence, task management and Today dashboard
- [ ] Phase 03 — Calendar, constraint-aware scheduler and focus timer
- [ ] Phase 04 — Study roadmaps, GATE/DSA and university management
- [ ] Phase 05 — Research, career, projects and goal management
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
| [Phase-by-Phase Prompts](PHASE_BY_PHASE_PROMPTS.md) | Thirteen sequential implementation prompts |
| [Testing](TESTING.md) | Quality assurance, tests and release gates |
| [Security](SECURITY.md) | Threat model, privacy controls and recovery |
| [Deployment](DEPLOYMENT.md) | Environment setup, release and maintenance runbook |

The documents collectively define the proposed implementation. Resolve inconsistencies against their stated responsibilities rather than creating incompatible contracts.

## Testing and Quality

After implementation of the relevant scripts, run the following checks before declaring a phase complete:

~~~bash
pnpm lint
pnpm typecheck
pnpm test
pnpm check:contracts
pnpm test:e2e
pnpm build
~~~

Cloud database tests will be added during the synchronization phase:

~~~bash
pnpm test:db
~~~

The test strategy includes scheduling constraint tests, database integrity, offline recovery, synchronization conflicts, access isolation, responsive design, accessibility and end-to-end workflows. Use synthetic fixtures; do not put real personal records into test data.

No test results are claimed until the applicable checks have actually been executed. Refer to [Testing](TESTING.md) for the full quality plan.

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

The project is intended to support a private local-first PWA and, optionally, a hosted Next.js application on Vercel with Supabase for cloud synchronization. Hosting, external service configuration and personal-data upload require the owner's approval.

No live demo or deployed URL is available at the specification stage.

## Contributing and License

Follow [AGENTS.md](AGENTS.md) and the project documentation when implementing changes. Keep features modular, use accessible and original UI components, add tests, and document any changes to contracts or design decisions.

A software license has not yet been selected. Do not assume a particular open-source license until the repository owner chooses and adds one.

---

**LifeAxis** — An adaptive workspace for managing time, learning, work and personal goals.
