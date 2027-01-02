# LifeAxis — Design System and UI Specification

Version 1.1 | Proposed original design | Related: PROJECT_REQUIREMENTS.md, ARCHITECTURE.md, TESTING.md

## Phase 05 · Calendar

Keep the selected view, date navigation and event actions above the calendar. Daily targets and task scheduling open on demand. A phone starts in Day and the Week grid scrolls horizontally inside the calendar. Use the installed FullCalendar interaction mirror and equal 15-minute grid and snap intervals. Display the proposed date, time and duration while moving timed events. Pair event colors with type text, a lock icon and a source label. The date and time form supports keyboard and touch. Group shifts require a preview. Keep Undo above the grid and mobile dock.

## Phase 04 · Today

The dashboard replaces the repeated summary row with actionable widgets. Desktop uses a 7:5 grid at 1280px and above, with equal columns below that width. Standard and wide cards follow document order. Below 768px cards form one column and priorities lead by default. The editor uses the active breakpoint at opening. Pointer handles and keyboard buttons change an unsaved draft. Movement is announced, Escape discards changes and Save layout commits them. The availability strip shows open time in the configured workday. Text and time links supplement the color segments. The numeric capacity also respects planning check-ins.

## Aurora · v2 Phase 02

For implemented surfaces this section supersedes the historical palette, radii and type sizes below. See the [comparison and test evidence](docs/phase-reports/phase-02.md). Keep `src/app/globals.css` as the token source for both CSS and Tailwind. Use `bg-bg` for the canvas, `bg-surface` for cards, `bg-raised` for elevated controls, `text-muted` for supporting copy, `text-primary` for links and `bg-action text-on-action` for primary actions. The independent focus outline is 3px with a 2px offset. Calendar event fills and legend share `--event-*` variables. Domain colors belong to workspace data.

Use the bundled Inter variable font with system fallback. Body text is 14px, fields 16px, headings 32px or 26px on mobile, section titles 18px and metrics 30–32px with tabular numerals. Use Tailwind spacing steps of 4px and control, card and panel radii of 10, 16 and 20px. Reserve the gradient for the orbit mark and narrow accents. Limit translucent blur to the mobile dock with an opaque fallback.

### Phase 03 shell

At 1280px and above use a 224px sidebar that collapses to an 80px rail. At 1024–1279px show the rail and a labeled drawer trigger. Tablets at 768–1023px use the drawer alone. Below 768px use Home, Planner, Inbox, Workspaces and More in a safe-area dock. Short navigation sheets fit their contents and long ones scroll within 90dvh. Selected destinations use a gradient marker and `aria-current`. Preserve icon names when labels collapse. Use breadcrumbs for nested study and research routes. See the [navigation evidence](docs/phase-reports/phase-03.md).

Reuse `components/ui.tsx` primitives including `Field` for labeled inputs, selects and text areas. Modal dialogs move focus inside, wrap Tab, close with Escape and return focus to the trigger. Use a static skeleton, live status for toasts, and an alert with recovery for workspace failure. CSS motion variants in `globals.css` use 160ms entrances and 180–200ms overlay transitions. Either device or app reduced motion suppresses these effects. Keep essential state visible without motion.

> Visual reference edition. All screenshots are original static UI mockups with synthetic example data, not the implemented application or a real personal schedule. The written specifications and accessibility requirements are authoritative. Open the PNGs at full resolution for detail; retain the relative asset folder when copying these documents.

## 1. Art direction

Premium calm SaaS dashboard, dark-first, subtle bento cards, restrained teal/indigo accents, colored calendar blocks and clear progress. Original visual language, not a copy of the linked planners. Light mode is first-class. No redundant headings, decorative numbering, fake badges or distracting background audio/video. Use meaningful icons with labels, readable charts, unobtrusive gradients only in optional Today header. Prioritize speed and daily readability.

## 2. Semantic colour tokens

| Token | Dark | Light | Purpose |
|---|---|---|---|
| bg | #10141C | #F4F7FB | canvas |
| surface | #1C2433 | #FFFFFF | cards |
| raised | #222D3D | #F0F4F8 | popover/hover |
| border | #364357 | #CCD5E0 | dividers |
| text | #F1F5F9 | #162130 | primary text |
| muted | #A9B8CA | #526174 | supporting text |
| primary | #2DD4BF | #087F73 | actions |
| primaryText | #092822 | #FFFFFF | filled button label |
| secondary | #818CF8 | #4F46E5 | accent |
| info | #60A5FA | #175AA8 | info/sync |
| success | #34D399 | #087A53 | completion |
| warning | #FBBF24 | #946200 | conflict |
| danger | #FB7185 | #B91C38 | delete/error |
| focus | #67E8F9 | #1D4ED8 | focus ring |

Implement CSS variables and Tailwind semantic classes. Verify actual foreground/background combinations (WCAG AA target), adjust tokens when necessary. Color is never sole indicator. Domain accents: AI/ML indigo, GATE blue, DSA teal, system design rose, college amber, research violet, projects cyan, career green, wellness emerald, money orange, personal slate. Text/icon + accent stripe preferred over saturated fills. Use accessible secondary shades in light mode.

Typography: Geist/Inter, system fallback, self-host permitted fonts; tabular timer/metrics. Base 16px, body 14–16px, caption 12–13px secondary only, section title 18–20px, main h1 28–32 desktop/24 mobile, meaningful metric 28–36. Line height 1.5 body, 1.25 headings. Spacing scale 4/8/12/16/20/24/32/48px; page edge 16 mobile, 24 tablet, 32 desktop. Radii 8 controls, 12 cards, 16 major panels. Borders 1px. Subtle popover shadow. Motion 120–220ms, respect reduced-motion.

### 2.1 Visual token and component reference

![Dark and light colors, example controls, focus ring, status labels, and progress card](assets/lifeaxis-diagrams/tokens-components.png)

**Figure 1 — Theme and component specimens.** Match the semantic token names above, not arbitrary sampled colors. The example includes the primary action, secondary action, visible keyboard focus, labeled text input, status labels and progress with an explicit denominator. Keep focus ring separate from border styling; validate contrast for each state and theme. The full token table defines additional colors not shown in the specimen.

## 3. Navigation/layout

Desktop >=1280: 240px sidebar (collapse to 72), max content 1600px, global header with route, command/search, quick add, notifications, sync status, settings/profile. 12-column Today grid with 16–20px gaps. 1024–1279: compact sidebar, two main panes. 768–1023: drawer nav and 2 cards per row when legible. 360–767: one column, bottom nav Today/Calendar/Tasks/Study/More, one-tap quick add, sheets/full-screen editors; safe-area padding. Calendar mobile day default; tables card rows or accessible intentional horizontal scroll.

Navigation groups: Plan (Today, Tasks, Calendar, Focus, Goals); Work (Study, University, Research, Projects, Career); Life (Habits, Fitness, Journal, Money, Travel); Review (Analytics, Settings). Hide optional disabled modules; keep settings to re-enable. Breadcrumb only on deeper details. Keyboard quick add/search and explicit help.

### 3.1 Navigation map

![Navigation map showing Plan, Work, Life and Review grouped routes and mobile navigation](assets/lifeaxis-diagrams/navigation-map.png)

**Figure 2 — Navigation hierarchy.** The app shell provides common actions. Desktop keeps groups in the sidebar; mobile keeps key routes visible and puts secondary destinations under More. Disabled optional modules are omitted from navigation and can be enabled from Settings.

## 4. Page-by-page information architecture

| Route | Desktop layout and functionality | Mobile |
|---|---|---|
| /onboarding | Centered wizard: local workspace, timezone/theme, availability, optional import and samples, skip login | Step form |
| /today | Date/header, quick capture, top three, focus/energy/deadline stats, schedule 7 cols + task tray 5, roadmap/deadline/insights below | Date, priorities, next event, capture, stacked cards |
| /tasks | Filters/logical groups, inbox, list/board, task detail drawer, checklist and status | Full-screen task editor |
| /calendar | Day/week/month/year toolbar, time grid, all-day row, lock/flexible labels, conflicts, recurring series vs occurrence, drag/resize plus accessible move form | Agenda, compact month/scroll week |
| /focus | Large timer with linked task/topic, duration, pause/resume/stop; recent sessions | Full-screen timer |
| /study | Domain tabs, modules/topics, progress/evidence/revision, mock/problem log, import | Domain picker + accordions |
| /study/[roadmapId] | Ordered modules & detail, topic evidence/resources, prerequisites, revisions | Detail tabs |
| /university | Semester/course picker, timetable, assessments, attendance and deadlines | Agenda and course cards |
| /research | Paper cards/pipeline; stage and next action; conference tracker | Stacked cards |
| /research/[paperId] | Tabs Overview, Literature, Experiments, Assets, Conferences/Feedback | One-tab view |
| /career | Opportunity board/list, role/company, deadlines, stage, skill gaps and application notes | List grouped by stage |
| /projects | Projects, selected Kanban, milestones, repo links and blockers | Grouped list with status action |
| /goals | Year/quarter/month/week tree, measurable progress and check-ins | Accordion |
| /habits | Weekly grid + habit cards and per-day logs | Today list plus scroll week |
| /fitness | Workout plan, session/history and exercise/set entry | Session sheet |
| /journal | Calendar/tag search, private editor and local save state | Full-screen editor |
| /money | Month totals, categories/budgets, savings goals, manual entry, paired transfers | Summary + list |
| /travel | Trips, dates, transport, budget/linked spend, notes | Trip cards |
| /analytics | Range/filter, charts, time audit, planned/actual, mastery, weekly review | One chart per row + table |
| /settings | Profile, Planner, Appearance, Data, Sync, Integrations, AI, Notifications, Privacy; destructive confirms | Nested settings pages |

Details can be route-backed drawers or responsive pages; paths above are stable. No optional module permanently invisible if enabled.

## 5. Today dashboard — visual references and wireframe

### 5.1 Desktop layout

![Desktop LifeAxis Today dashboard with sidebar, global actions, daily priorities and timeline](assets/lifeaxis-diagrams/today-desktop.png)

**Figure 3 — Desktop Today (1440px reference).** The screen combines the 240px sidebar, global actions, capture bar, four summary cards, 7/5 timeline and priority grid, progress and deadlines. Use real data and actionable empty states, not sample numbers. Priorities remain editable; the plan action opens a preview.

### 5.2 Mobile layout

![Mobile LifeAxis Today screen with capture, two summary cards, top priorities, next event and bottom navigation](assets/lifeaxis-diagrams/today-mobile.png)

**Figure 4 — Mobile Today (390px reference).** Prioritize date, capture, progress, top priorities and next event. Content below the first viewport is scrollable. Keep navigation reachable, allow optional cards below the fold, and open editors in sheets or pages. Preserve 44px target sizes and safe-area spacing in implementation; the illustrated mockup is a visual reference, not proof of accessibility.

### 5.3 Weekly calendar

![Weekly calendar with domain-accented time blocks, fixed and flexible event labels, and available time gaps](assets/lifeaxis-diagrams/calendar-week.png)

**Figure 5 — Weekly calendar (1440px reference).** The week grid uses labeled times and readable domain accents; fixed/flexible labels are explicit. Empty space represents available time. Drag and resize are optional shortcuts, never the only editing method. A move proposal is reviewed before commit, with recurring-series scope and validation when relevant. Mobile defaults to day/agenda rather than shrinking this desktop grid.

### 5.4 Text-only layout fallback

```text
+----------------+-----------------------------------------------------+
| LifeAxis       | Today         Search / Quick add        Sync        |
| Plan           | [Describe a task__________________________][Add]   |
| Today          | [Top 3]     [Focus]    [Energy]     [Next deadline] |
| Tasks          | +--------------------------+----------------------+ |
| Calendar       | | TODAY'S TIMELINE         | PRIORITIES / INBOX    | |
| Focus          | | 09:00 Fixed class [lock] | [ ] Review GATE       | |
| Study          | | 15:30 AI/ML              | [ ] Model experiment  | |
| Work / Life    | | available windows        | [Plan day] [Overflow] | |
| Review         | +--------------------------+----------------------+ |
| Settings       | [Study roadmaps] [Upcoming deadlines] [Focus]        |
|                | [Actual vs planned] [Optional habit summary]        |
+----------------+-----------------------------------------------------+
```

Example only, not real schedule/metrics. Customizable optional card visibility/order; journal/finance private by default. Sync text: Local, Offline, Syncing, Synced, Conflict, Error.

## 6. Component contract

| Component | States and details |
|---|---|
| AppShell, Sidebar, MobileNav, AppHeader | active/collapsed/drawer, landmarks, route labels, safe areas |
| Button/IconButton | primary/secondary/ghost/destructive, hover/focus/loading/disabled, label for icon |
| Card/StatCard/SectionHeader | data/empty/error; clear value/period/units and action; no false metrics |
| TextInput/TextArea/Select/DateTimeField | labels, field + summary errors, keyboard parsing, required vs optional |
| Dialog/Sheet/Popover/Toast | focus trap/restore, Escape, accessible alert, destructive scope/confirmation |
| QuickAdd | parsed draft, ambiguous values highlighted, editable form fallback, save only after confirm |
| TaskRow/TaskDetail/Checklist | status/priority/due/domain, edit/link, checkbox, keyboard reorder |
| ScheduleBlock/CalendarGrid | distinguish fixed/flexible/actual, color + text, accessible move/resize dialog |
| ProgressBar/Ring/Heatmap/ChartCard | numeric denominator/labels, empty/no-data vs zero; equivalent accessible table |
| ProposalReview | before/after, fixed context, selected changes, warnings/unscheduled, apply/cancel/undo |
| EnergyControl | 3 labeled choices, explain capacity; preview only, no automatic moves |
| SyncIndicator/ConflictResolver | status, last success/retry, local/server comparison, manual merge |
| EmptyState/ErrorState/Skeleton | actionable empty, actionable retry, no fake data |
| NoteEditor | safe text/limited sanitized markdown; save/retry; link validation |
| CommandPalette | local search and navigation, no secret output, confirm destructive operations |

## 7. Behavior and quality

Create task -> parsed draft -> user confirm -> repository commit -> toast and updated lists. Scheduler preview gives before/after changed blocks and unscheduled rationale; confirm or cancel; revalidate all selected moves. Accessible recurrence edit scope, keyboard calendar move and task board move. No hover-only actions. Charts carry exact units/periods, accessible tables. Timer announces transitions not each second. Validate dark/light contrast; block invalid input without erasing edits. Focus visible; dialogs trap and restore focus; screen readers receive error/sync state. Prefer reduced motion. Verify 360/390/768/1024/1440 screens, landscape, soft keyboard, mobile calendar scroll, long titles, empty data, max-length values and offline. Design approval required before heavy implementation; changes remain documented.
