# LifeAxis One 2.0 — UI/UX Design System and Interaction Specification

**Status:** Original proposed redesign, 2 January 2027.  
**Theme:** Aurora — expressive, premium, fast and accessible.  
**Scope:** Preserve the current working application and its data; redesign existing routes and introduce new modules only after their backend contracts are ready.

## 1. Art direction

LifeAxis One is a personal operating system, not a corporate administration dashboard. It should feel energetic when progress is made, calm when planning or reading, and effortless when navigating. Draw inspiration from general consumer-product polish: smooth transitions, genuine depth, responsive gestures, controlled color, confident typography. Do not copy Instagram's layout, branding, icons, distinctive visual assets, or other proprietary interfaces.

Visual hierarchy: useful content first; no decorative labels, unnecessary subtitles, fake status indicators, or repetitive metric cards. Create an original visual identity around an axis/orbit motif, an original wordmark and a violet-cyan Aurora gradient. Use gradients on a few hero accents and selected highlights, not every surface. Prefer solid readable cards in dense calendar/inbox screens. Reserve glass for navigation, overlays, quick-add panels, and headers. No autoplay video, decorative audio or distracting infinite animation.

## 2. Semantic tokens (candidate values; verify contrast)

Use CSS variables, mapped into the existing Tailwind semantic utilities/shadcn primitives. All text/background combinations must be tested; change values if contrast is insufficient. Preserve existing domain color meaning while refining shades and providing text/icon cues.

| Token | Dark | Light | Usage |
|---|---|---|---|
| canvas | #09090F | #F6F7FB | Page background |
| surface | #171722 | #FFFFFF | Standard card |
| elevated | #212130 | #EDF0F8 | Popovers, active cards |
| border | #3A3A50 | #D4D8E3 | Dividers/outlines |
| text | #F5F5FA | #161624 | Primary text |
| muted | #B2B4C7 | #55596B | Secondary text |
| primary | #A78BFA | #6D28D9 | Links, active indicators |
| action | #7C3AED | #6D28D9 | Primary button with white text |
| secondary | #22D3EE | #0E7490 | Secondary accents |
| accent | #F472B6 | #BE185D | Selected visual highlights |
| success | #34D399 | #087A53 | Completion |
| warning | #FBBF24 | #92400E | Conflict/pending |
| danger | #FB7185 | #BE123C | Error/destructive action |
| focus | #67E8F9 | #1D4ED8 | Independent focus ring |

- Gradient: violet #7C3AED → magenta #DB2777 → cyan #0891B2, restricted to accent elements. Maintain text contrast over every stop.
- Glass: dark translucent surface with blur 12–20px and subtle border. Fallback opaque surface under reduced-transparency preference where available, unsupported blur or performance constraints. Never blur dense calendar cells or long lists.
- Elevation: base border; overlay shadow with subtle tinted edge; no heavy glow on every control.
- Typography: Geist/Inter or current self-hosted permitted fonts; system fallback. Body 14–16px, supporting text >= 12px when appropriate, h1 30–36 desktop / 26 mobile, section title 18–22, metric 30–38; line height approx. 1.5 body, 1.2 headings. Tabular numerals for durations, dates and stats.
- Spacing: 4, 8, 12, 16, 20, 24, 32, 48px; card padding 16–24; radius 10 controls, 16 cards, 20 major panels. Consistent 1px borders. Touch targets aim >=44px.
- Domain accent: AI/ML violet, GATE blue, DSA teal, system design rose, college amber, research purple, projects cyan, career emerald, fitness green, personal slate. Status and domain are distinct dimensions.

## 3. Navigation and responsive shell

| Breakpoint | Layout |
|---|---|
| >= 1440px | 80px icon rail or 224px expanded nav; 12-column main content; optional 300px context panel |
| 1024–1439 | Compact rail/expandable sidebar; 8–12 column main; context drawer on demand |
| 768–1023 | Collapsible drawer, 2-column dashboard where useful; day/agenda calendar fallback |
| 360–767 | Single-column content; fixed bottom navigation Home/Planner/Inbox/Workspaces/More; safe-area spacing; full-screen editors |

Group routes into Home, Planner, Inbox, Workspaces, Insights, Connect, Settings; keep existing deep links intact. Workspaces opens useful sub-navigation, not an endlessly scrolling list. Global top bar: original logo, workspace selector, search/command palette (Ctrl/Cmd+K), quick add, notification center, sync state, profile. Use labels/tooltips on icons, current route, keyboard order, and no hidden keyboard-only operation. Provide a clear route back to active planner. Show account switcher only when multiple accounts are connected. Disabled or unfinished modules appear in Connect/settings as unavailable with reason, not as functioning routes.

## 4. Screen and component specifications

### A. Onboarding

Single focused panel: create local workspace, import backup, or optional cloud sign-in. Ask timezone/week start and existing study tracks, availability/protected time. Existing workspace opens without repeating setup. Show where data is stored; distinguish login from provider connection. Use sample mode only after an explicit choice, clearly labeled and isolated. Do not request mailbox permission during general onboarding.

### B. Today command center

Prioritize the actual day. Header date, greeting (optional user-entered name), Quick add, compact search. Example desktop bento composition (12 columns; data shown below are modules, not fabricated values):

```text
+-----------------------------------------------------------+
| Date / Today's priorities             Quick add / search |
+------------------------+----------------------------------+
| Timeline (7)           | Priorities / brief (5)           |
| Current time indicator | Next action, linked task status  |
| Real calendar events   | Available time / workload        |
+------------------------+----------------------------------+
| Track progress (4)     | Focus timer (4) | Inbox (4)       |
+------------------------+----------------------------------+
| Upcoming deadlines (6)                | Activity (6)      |
+---------------------------------------+-------------------+
```

Use a registry of widgets: timeline, priority, due dates, availability, focus, daily targets, roadmap progress, inbox, GitHub activity, permitted DSA log, habit check-ins and AI briefing. Show only configured/enabled widgets. Reorder via drag and keyboard actions; resize at desktop using constrained sizes; reset default; separate layout per breakpoint with sensible adaptation. Each card links to source data; stats use actual values and denominators; zero state invites an appropriate action without placeholder metrics. Optional AI briefing never implies access before explicit enablement.

### C. Planner — primary experience

Calendar dominates the viewport; daily targets move to tab/context panel. Toolbar: date navigation, Today, view switch (day/week/month/year/agenda), account/domain filters, Add event, timezone. Compact month/year views; mobile day/agenda default, swipe and buttons; controlled horizontal scrolling for week view. Visually distinguish free/busy, protected, fixed, flexible and actual. Show current time and day header; sticky headers/time labels. Do not rely on color alone; event title, time, source/account and lock indicator (as applicable).

Event move: lift with shadow and ghost, snap to legal grid, show proposed day/time and duration, reject disabled zones or clearly warn overlapping commitments, then commit/undo. Locked blocks remain protected. Keyboard Move/Resize dialog offers same capability. Dragging across dates keeps duration; resize changes duration. External calendar writes require separate authorized grant and preview/confirmation; pending vs confirmed state and failure rollback. Recurring edits require occurrence/series scope. Avoid animations that delay calendar updates. Task drawer to drag flexible tasks into time slots; calendar details panel supports link to goal/project and edit. No invented events.

### D. Tasks, focus and quick capture

Tasks list / compact Kanban using canonical records. Filters by domain, due date, status and source; batch edit preview, clear selection. Keyboard sortable boards. Quick capture in a glass sheet: title, type, time/date, priority, track, details, source. Natural-language parsing into editable structured fields; ambiguous dates remain blank/confidence warning. Focus timer with ring, time in text, start/pause/resume/end; no false progress while suspended. After completion, compact acknowledgement and optional progress check-in.

### E. Unified inbox

Left list: all, actionable, unread (where supported), provider/account filters. Detail panel shows sender, subject, received time/timezone, source badge, sanitized text and safe links, body when explicitly fetched. Show cached/stale state, refresh status and provider limitations. Actions: open original, pin local, convert to task/event via preview. Email send/archive/delete not part of default release. Mobile list/detail navigation. Never automatically load remote tracking images. No access or status badges until actual authorization.

### F. LifeAxis Connect

Connection cards display provider, connection label, scope summary, selected calendars/repositories, last successful sync, next action and current status. Add account opens distinct provider flow; do not show password fields. Connection states: disconnected, authorizing, connected, syncing, stale/degraded, reauthorization required, revoked, unsupported/manual import. On disconnect, explain what will be removed locally/cloud, what remains, and provider revocation where supported. One card per account. Gmail verification state and LeetCode manual fallback must be clearly stated and functional. Link official provider documentation when needed.

### G. Developer and study

Developer workspace: GitHub contribution activity (source, period, visibility), repo/issue/PR list, project board and permitted LeetCode import/manual progress; no fabricated heatmap. Study: track overview for AI/ML, GATE, DSA, system design; expandable topic tree, goal milestones, real progress ratios, linked focus session, upcoming exam/assignment. University: timetable view + constraints, attendance with explicit attended/held count, exams and assignments. Use tables with readable headers rather than decorative charts alone.

### H. Research, career, projects and personal

Research: paper reading list, source link, conference dates, experiment/version history, manuscript milestones; not invented paper results. Projects: Kanban and goal progress from actual tasks. Career: applications stage board, next action, deadlines, interview schedule. Personal: habits grid, fitness session history, journal privacy indicator, optional travel/expense logs. Journal excluded from summary/cloud by default. Insights: heatmap, trend charts, comparison actual vs planned, period controls and accessible textual/table view. Empty metrics remain empty, no random chart data outside demo.

### I. Axis AI

Open assistant side panel or dedicated route with context source chips and disclosure of what will be sent. Explicit opt-in; no account-wide automatic AI. Show sources, uncertainty and structured proposed tasks/calendar changes; editable proposal, apply/reject buttons and expiration. Confirm a specific mutation with provider scope when needed. Assistant cannot silently reschedule protected events or write mail. Allow cancel/retry and deterministic fallback. Display model/provider and privacy settings without exposing keys.

### J. Settings and recovery

Workspace appearance, motion, locale/week-start, accessibility, protected time, enabled modules, accounts, cloud sync opt-in, AI permissions, notifications/quiet hours, export/import preview and local/cloud delete/revoke. Explain device-local data limitations and when backup was last created (only if actually created). Preserve disabled feature settings but hide nonfunctional controls. Provide accessible error boundaries and offline recovery.

## 5. Motion specification

Centralize Motion variants and CSS transitions; animate transform/opacity wherever possible. Implement prefers-reduced-motion and user override; reduce to immediate updates or short fades. No essential information only visible during animation. Every transition must be interruptible.

| Interaction | Behavior | Timing target |
|---|---|---|
| Route transition | Gentle opacity and 6–10px translation; no long intro | 120–200ms |
| Sidebar/dock active | Shared indicator slide, labels remain readable | 150–220ms |
| Modal/sheet | Fade backdrop, translate/scale minimally; focus trap + restore | 180–240ms |
| Quick add | Button expands into responsive sheet | 180–240ms |
| Event drag | Instant ghost, subtle lift, snap preview, spring settle | Gesture-bound, settle <=250ms |
| Task completion | Check + progress transition, undo visible | 140–220ms |
| Card reorder | Layout animation, stable drag handle; announce order | <=250ms |
| Toast | Compact slide/fade, actionable undo; no duplicate alerts | 120–200ms |
| Charts | Animate only first meaningful render, not every update | 200–350ms |
| Skeleton | Static or gentle shimmer, no layout jump | Stop on load |
| Theme | Animate only compatible colors; no flash | 120–200ms |

## 6. Component states and accessibility

Every interactive component: default, hover, focus-visible, pressed, disabled with reason, loading, error/success as applicable. Use accessible names and semantic HTML, dialogs with escape, aria-live for sync/toast and drag announcements, keyboard equivalents for drag/resize/reorder, label forms, maintain focus, no hover-only actions. WCAG 2.2 AA target, contrast verification and zoom 200%. Prefer reduced motion, high contrast, safe areas, scroll containment only where necessary. No inert controls or false statuses. All provider state comes from backend/explicit manual entry. Handle loading, empty, stale, offline, unauthorized, denied, error and partial results distinctly.

## 7. Design verification

Generate real screenshots with synthetic fixture and empty workspace at 390x844, 768x1024, 1280x800, 1440x900 and wide desktop. Check light/dark/reduced motion; long labels and emails, 200% zoom, keyboard, touch; no clipping, horizontal overflow except intentional calendar/table. Verify calendar move, resize, undo, conflict and recurrence behavior rather than screenshots alone. Run accessible axe/manual checks and record true findings. Compare visual hierarchy and task completion against last release. Performance targets in project specification; blur/polish must not degrade responsiveness. No fabricated metrics or claimed pixel perfection. Maintain original visual identity.
