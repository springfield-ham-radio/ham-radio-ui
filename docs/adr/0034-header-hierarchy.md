# Header hierarchy: page header and radio tab header

**Status:** accepted  
**Date:** 2026-12-05  
**Related:** [0023](./0023-developer-panels.md)

## Context

Main pages and radio-card tabs each place status, help, actions, and sub-navigation differently. Operators cannot tell which chrome belongs to the app, the page, the card, or a tab. Settings already pins a group header with a scroll shadow, but the markup is inline and not reused.

## Decision

Introduce two stacked header components in `ham-radio-ui`:

1. **`AppPageHeader`** — full-bleed under the app nav on each main page. Title matches the nav label; subtitle is live status; help holds instructions; at most one primary and a few secondary actions; optional neutral pill nav row for page-level scope (open radios, channel groups, map layers). Pages render it through **`AppPage`** (see Page frame).

2. **`RadioTabHeader`** — full-width tinted band inside a radio card, directly under the top-level card tabs. One-line status plus `HelpTooltip` on the left; at most one connection badge and two tab-wide actions on the right; optional **pill** sub-tabs (`variant="pill"`, soft primary indicator) when there are two or more items. Content panes sit below on `bg-default` with `pt-3`.

### Ranking (page header above tab header)

Seven deliberate visual differences so the order reads on a dim screen or in light theme:

| | AppPageHeader | RadioTabHeader |
| --- | --- | --- |
| Width | Full-bleed, edge to edge | Inside the card, inset by gutter and 2px border |
| Background | `bg-default` with a very faint primary tint on the page header band | `bg-elevated` (lighter band) |
| Title | `text-xl font-semibold` with 42px icon tile | `text-sm font-medium` status line, no tile |
| Subtitle | `text-sm text-muted` under the title | none (status is the single line) |
| Controls | `md` buttons, `md` badge, `md` pills | `sm` buttons, `sm` badge, `sm` pills |
| Height | 72px top row (+ nav row when present) | 48px (+ sub-tab row) |
| Pills | Neutral: active `bg-elevated` + ring + `text-highlighted` | Amber-soft: `bg-primary/15` + ring + `text-primary` |

Structural markers:

- **Page header tint** — A very faint primary tint on the page header band (`bg-primary/5` over `bg-default`). Only page headers have it; tab headers stay `bg-elevated` without that wash.
- **Card border** — The card keeps its 2px border (amber when focused) and canvas gutter. The page header never sits inside the card; the tab header never leaves it.

**Amber budget:** Amber marks focus and active position inside the page (focused card border, active top-level card tab underline, tab-header sub-tabs, primary buttons). Page-level pills stay neutral so an open card does not stack three rows of amber pills. The page header band uses a very faint primary tint instead of an accent rule or pill-level amber. App nav keeps `bg-primary/35` on the active pill as the global level.

**Map** is the one full-bleed page exception (canvas edge to edge under the header); covered in a later issue.

### What goes where (radio tab header)

- **Status** — one short line of current state (model · port, slot usage, byte count).
- **Badge** — at most one live session/connection state.
- **Actions** — at most two tab-wide actions (Connect/Disconnect, Stop session). Toolbars and sub-tab tools stay in content.
- **Help** — explanatory copy formerly shown as paragraphs; legends that decode on-screen data stay visible in content.
- **Alerts** — below the band in content.

Shared mechanics:

- `useScrolledShadow` composable for pinned headers above `overflow-y-auto` bodies (`shadow-sm` when `scrollTop > 0`).
- `app/utils/header-ui.ts` holds what both headers share: the badge type (`HeaderBadge`), border and shadow classes, the neutral and amber pill presets. `app/utils/radio-tab-header.ts` keeps only the tab-header pieces (sub-tab props and `healRadioTabModel`).
- Layout pinning via `shrink-0` header + `flex-1 min-h-0` body; `AppPage` owns the frame (see below), not `position: sticky`.

`RadioWorkspace` tab rows are full card width (`px-4` on the tab list and tab bodies, no outer horizontal padding on the workspace shell).

## Page frame: one component, not a Nuxt layout

**Context.** Every main page needs the same frame: a full-bleed header under the app nav, a pinned position, and a body. We asked whether a Nuxt layout (`app/layouts/default.vue`) should own it. Today there is no `layouts/` folder, `app/app.vue` renders `AppHeader`, two banners and `<NuxtPage/>` directly, and the global dialogs are siblings of that tree.

**Decision.** Use a component, `AppPage`, not a layout. `AppPage` takes `page` (a section id), derives the title and icon from `app/utils/app-sections.ts`, renders `AppPageHeader`, and owns the frame: a `flex h-full min-h-0 flex-col` root, a `shrink-0` header, and a body in one of two modes. `body="scroll"` scrolls inside `AppPage` and wires the scroll shadow. `body="fill"` is a `relative` area the page lays out itself (Map's full-bleed canvas, pages with an inner scrolling pane). Pages pass status, badge, help, actions and the page-nav row as props and slots.

- **One nav table.** `app-sections.ts` (id, label, icon, path) feeds both `AppHeader` and `AppPage`, so a page title always equals its nav label.
- **Only `AppPage` renders `AppPageHeader`.**
- **Enforcement is a unit test**, `app-pages-use-app-page.test.ts`: every section's host file must contain `<AppPage` with its `page` id, and no other file may contain `<AppPageHeader`. Preferences (it keeps the back-button header in `AppHeader`) and the `/cat` redirect are exempt.
- **`app.vue` is unchanged.** Preferences needs no opt-out. Map needs no layout variant.

**Why not a layout.** Header content is live page state: counts, badges, Map's layer chips, buttons that call page functions. `definePageMeta` is compile-time and static, so it can carry neither. A layout receives the page only as its default slot, so the content would have to travel up through Teleport targets or a shared store. Teleport loses the "no slot, no row" behavior and the `compact` slot prop. A store would hold VNodes and needs an owner token because the next page can set up before the previous one unmounts. Putting `<NuxtLayout name="page">` inside each page gives real slots, but it is the same component with `layout: false` on every page added. A layout's one real advantage, a header that persists across navigation, is not needed: the header changes on every navigation.

**Revisit when** a main page needs chrome that must survive navigation, or when more than two chrome regions (not just the header) need page-supplied content.

## Consequences

- Every radio tab gains ~48px of header (more with sub-tabs). Channels, Settings, Hex Dump, and Debug adopt the band in follow-up issues for consistency.
- Sub-tabs unify on pills so they do not compete with underline-style top-level card tabs.
- `AppPageHeader` and `RadioTabHeader` share tokens via `header-ui.ts`.
- A new main page adds a row to `app-sections.ts` and wraps itself in `AppPage`; the unit test fails if it does not.
- Header content is ordinary Vue slots on the page's own state, so it needs no cleanup on navigation, and a page can be tested without a router or store.
- CAT Debug/Control pills honor **Show debug tabs** ([0023](./0023-developer-panels.md)); hiding them does not stop serial capture.
