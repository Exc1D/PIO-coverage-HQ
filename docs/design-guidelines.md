# PIO Production: design and UX guidelines

How the app should look, read and behave, and how to tell whether a change made it better. Read this before changing a page; check the [quality gates](#quality-gates) before merging.

The people using it: the head assigning work at a desk, and photographers, writers and page admins on Android phones, often outdoors, between events, with patchy signal. Most visits are short: *what's on me, do it, leave.*

---

## 1. Principles

1. **The next step first.** Every screen answers "what do I do now?" before anything else: the dashboard opens on what's waiting on you, an event opens on its next action, a board card says whose turn it is.
2. **One place for each fact.** An event appears once per screen; everything else is a count that links to where it's listed. Don't repeat a fact in two boxes on the same screen.
3. **Show only what this person can use.** Hide actions someone can't take. When an action is blocked, show one line saying why and, if this person can clear it, the button that does.
4. **Calm by default, loud when it matters.** Colour and weight are kept for things that need action: late, missing people, your turn. A tile with a zero is grey; it only turns red or amber when there's something to do.
5. **Phones are the main device.** Design at 390px first, then widen. Thumb-reachable actions, 44px targets, no hover-only information.
6. **Plain words.** Short sentences that say what happened and what to do. Say what failed, not "something went wrong". No jargon, no exclamation marks.
7. **Never lose work, never surprise.** Changes appear at once and roll back with a reason if the server refuses. Destructive actions confirm, and offer Undo where they can.

## 2. Foundations

All tokens live in `app/globals.css`. Use the token, never a raw value, so the whole app can be retuned in one place.

### Colour

| Token / class | Use |
|---|---|
| `bg-canvas` | Page background (light grey). Content sits on cards above it. |
| `bg-card` + `border` + `shadow-card` | Every surface: cards, lists, tiles, panels. |
| `shadow-raised` | Hover lift on links that are cards (tiles, board cards). Sign-in card. |
| `primary` (#005ed7) | The one action per area, links, "you", the current step. Passes 4.5:1 on white, the canvas and its own 7–12% tints. Don't lighten it. |
| `muted-foreground` | Secondary text: dates, hints, counts. |
| `destructive` / red | Late, delete, deactivate, errors. Nothing else. |
| amber | Missing people / needs assignment. |
| green | Done: ticked boxes, posted, confirmed. |
| Status colours (`STATUS_TONE`, `STATUS_ACCENT` in `components/app/labels.tsx`) | Status badges and column dots only. |
| Source colours (`SOURCE_COLORS` in `lib/constants.ts`) | The organiser: blue Provincial, purple Other LGU, green Community, orange Private. Checked for colour-blind separation. |

**Colour is never the only signal.** A source colour always comes with its label (chip, legend or accessible name); a status colour with the status name; late with the word "late".

### Type

Inter (`next/font`), with `cv11`/`ss01` so `1`, `l` and `I` stay distinct in names and counts. Use `tabular-nums` for any number in a column, tile or count.

| Role | Classes |
|---|---|
| Page title (one `h1` per page) | `text-[1.75rem] sm:text-[2rem] font-bold tracking-tight leading-tight` |
| Eyebrow above a title | `text-sm font-medium text-muted-foreground` |
| Section / card heading | `text-sm font-semibold`, with a 16px muted icon where the section has one |
| Body | `text-sm` (14px); `text-base` in inputs on phones (iOS zooms below 16px) |
| Meta (dates, hints) | `text-xs` or `text-[13px]`, `text-muted-foreground` |
| Big numbers | `text-3xl`–`text-4xl font-semibold tracking-tight tabular-nums` |

Headings go in order (`h1` → `h2` → `h3`); don't skip a level for the look. Style the level you need.

### Space, shape and depth

- Spacing on a 4px grid. Cards pad `p-4` (`sm:p-5` for stat tiles); gaps between cards `gap-3`/`gap-4`; between page sections `gap-8`.
- Radius: cards and tiles `rounded-xl`; board columns `rounded-2xl`; chips `rounded-md` or `rounded-full`; dialogs `rounded-2xl`.
- Depth: one border plus `shadow-card`. Don't stack borders: a card inside a card loses its border and uses a tint (`bg-muted/60`) instead.

### Layout widths

| Page type | Width |
|---|---|
| Board | Full width (`<main data-wide>`; the header follows) |
| Dashboards, calendar, reports, event page | `max-w-6xl` |
| Lists and forms people work through (Assign, My work, Staff) | `max-w-4xl` |
| Public form | `max-w-xl` |
| Sign-in, setup | `max-w-sm`, centred under the mark |

The header's content is `max-w-6xl`, so it lines up with the widest pages.

### Motion

`--ease-ios` (fast start, long settle, no bounce), 150–340ms. Motion explains a change (a sheet arriving, a card landing in its new column); it never decorates. Everything respects `prefers-reduced-motion`.

## 3. Patterns

- **Count tile** (`CountTile`): icon, number, label, chevron; the whole tile is the link. Tone only when the count is above zero.
- **Stat tile** (`StatTile`): label with icon, big number, change vs the previous period as a coloured pill (green up, red down, grey flat).
- **Event row** (`EventList`): date block (month / day / weekday), title, source chip, then the one thing that matters on this list (your task, the stage). Chevron at the end. Long lists stop at a few rows with "See N more".
- **Board card**: source colour down the left edge; title; date and place with icons; chips (source, live, late, confirmed); one "waiting on" line, tinted blue when it's you; tick pills where this person works; one Move button.
- **Event page**: header (status, source, title, date, place), then a **Next step** card (progress, waiting on, the action or why it's blocked), then one card per section with an icon. Wide screens put Details and Activity in a side column.
- **Pipeline progress** (`PipelineProgress`): named steps when the container is 42rem or wider; a segmented bar with "Step 3 of 8: Covered · Next: In production" below that. It reads the container, not the screen, so it fits the drawer.
- **Empty state**: an icon in a soft circle and one sentence. Say why it's empty or what to do, not just "No data".
- **Loading**: a skeleton the same shape and height as what loads, so nothing jumps. Never a spinner for a whole page.
- **Errors**: say what failed and that nothing changed; offer Try again.
- **Quick search** (`QuickSearch`): Ctrl/⌘K or `/` from anywhere. New pages belong in `LINKS` in `main-nav.tsx` so search finds them.
- **Notifications** (`NotificationBell`): tell people about other people's changes that concern them, never their own. One line saying who did what ("Grace S. assigned you as writer"), the event under it, a quoted reason when there is one, and the time. An icon in a tinted circle gives each kind its colour, but the words carry the meaning. A count on the bell, never a red dot alone. New ones arrive as a toast with **Open**, at most two at a time. Opening the list clears the count but keeps the "new" marks until it closes. A new kind of notice is a rule in `noticeFor` (`lib/notifications.ts`) with a test; the bell and phone alerts both follow it.
- **Toasts**: confirm a change in past tense, naming what changed ("Liza C. assigned as writer"). Offer **Undo** for a move, **Open** for news. Errors say that nothing was saved.

## 4. Accessibility rules

- Text contrast at least **4.5:1** (3:1 for 18px bold and up, and for field outlines and icons that carry meaning). Check text on tinted backgrounds, not just on white.
- Touch targets at least **44 × 44px** on phones (`min-h-11`, `max-sm:h-11`).
- Every page has one `h1`, headings in order, and all content inside landmarks (`header`, `nav`, `main`).
- Every control has a visible label or an accessible name that matches what's on screen.
- Anything shown only on hover is also reachable by tap and keyboard (peek opens on long-press; calendar days list their events).
- Scrollable regions that hold content (wide tables) are keyboard-focusable and named.
- Decorative icons are `aria-hidden`; information in an icon (a date block) is repeated in text for screen readers.

## 5. Quality gates

Before merging a UI change:

1. `pnpm check` passes (types, lint, unit tests with coverage).
2. `pnpm test:e2e` passes on phone and desktop. This includes `accessibility.spec.ts`, which runs axe on every main page, signed in and out, and fails on **any** WCAG A/AA violation.
3. Look at the changed pages on a phone (390px) and a desktop (1440px), signed in as the head and as a writer. Check the empty state and a long-content state.
4. No new colour, size or shadow outside the tokens above.

## 6. Scorecard

How the app is rated. Score each area 1 to 5; re-score after every round of changes and record it here, with the evidence.

| Area | What a 5 looks like | Before (Dec 14) | Round 1 | Round 2 | Round 3 |
|---|---|---|---|---|---|
| Visual hierarchy | The most important thing on each screen is obvious in a glance | 2 | 4 | 4 | 4 |
| Consistency | One set of tokens; headers, cards, lists and widths match across pages | 3 | 4 | 4 | 4 |
| Wayfinding | You always know where you are and where an event stands | 3 | 4 | 4 | 4 |
| Speed of common tasks | Open any event, assign people, tick work: few taps, no hunting | 3 | 4 | 4 | 4 |
| Feedback and states | Loading, empty, error and success are all designed | 3 | 3 | 4 | 4 |
| Staying informed | You hear about what's yours, when it happens, without opening the app | 1 | 1 | 1 | 4 |
| Accessibility | Zero axe violations; 44px targets; headings and landmarks right | 3 (49) | 2 (85) | 4 (0) | 4 (0) |
| Phone ergonomics | Short pages, reachable actions, nothing hover-only | 3 | 3 | 4 | 4 |
| Brand and polish | Feels like one product made for this office | 1 | 4 | 4 | 4 |

The number in brackets is failing elements found by axe (WCAG 2.2 A/AA plus best practice), summed over 28 page views: 8 signed-in pages and 6 signed-out pages, each on phone and desktop. Round 1 made accessibility worse (a light blue tint behind blue text failed contrast); round 2 fixed it. Accessibility stays at 4, not 5: axe checks only what a machine can, and nobody has yet run the app with a screen reader.

Round 3 added notifications: the bell, and phone/computer alerts with the app closed. Staying informed is a 4, not a 5: alerts were checked end to end against a stand-in push service and in Chromium, but not yet on a real iPhone or Android phone, and only with staff using it will we know whether it tells them too much or too little.

Nothing here is a 5 yet. A 5 needs evidence from the people who use the app, not only from audits.

### Known gaps (next candidates)

- **Dark mode.** Tokens are ready for it, but many badges use fixed Tailwind tints (`bg-red-50`). Low priority while staff mostly work outdoors in daylight.
- **Offline queue.** Changes made with no signal fail and roll back; queueing them would suit field staff.
- **Alerts on real phones.** Try turning alerts on with one iPhone (from the Home Screen) and one Android phone before telling everyone.
- **A daily summary.** One morning alert listing what's waiting on you, for people who turn the per-change alerts off.
- **Board density.** A "compact" card option for the head's desktop view.
