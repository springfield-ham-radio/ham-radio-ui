# Header hierarchy: page header and radio card (no tab band)

**Status:** accepted  
**Date:** 2026-12-05  
**Related:** [0023](./0023-developer-panels.md)

## Context

Main pages and radio-card tabs each place status, help, actions, and sub-navigation differently. Operators cannot tell which chrome belongs to the app, the page, the card, or a tab. Settings already pins a group header with a scroll shadow, but the markup is inline and not reused.

On 2026-12-05 Bryan approved moving session control onto the radio card and dropping the in-card tab header band.

## Decision

Introduce two stacked header components in `ham-radio-ui`:

1. **`AppPageHeader`** — full-bleed under the app nav on each main page. Title matches the nav label; subtitle is live status; help holds instructions; at most one primary and a few secondary actions; optional neutral pill nav row for page-level scope (open radios, channel groups, map layers). Pages render it through **`AppPage`** (see Page frame).

2. **`ContentToolbar`** — the shared plain first content row: no elevated background, no border, `bg-default` (same as the pane or canvas), `shrink-0`, horizontal scroll, no wrap. The default slot holds pills, chips, or groups on the left; the `#end` slot holds optional actions, leftover status, or help on the right.

3. **`RadioTabToolbar`** (rewrite of `RadioTabHeader`) — not a header band. A thin wrapper around `ContentToolbar` for radio-card tabs that have sub-tabs or leftover status: soft-primary pill sub-tabs on the left, an optional one-line status and `HelpTooltip` on the right. No connection badge, no Connect or Stop (those live in the **radio card name row**). The toolbar does not render when a tab has neither pills nor leftover status (for example Debug with only one pill visible). `AppPageHeader` keeps its title row only; page-level sub-nav is intended to live in a `ContentToolbar` at the top of the page body (the `#nav` slot on `AppPageHeader` remains until a follow-up PR removes it).

### Ranking (page header above the card)

The in-card tinted tab header is gone. Hierarchy inside an open card is: page header, then the card (border, name row with session control, top-level tabs), then content (optional toolbar, then the pane).

| | AppPageHeader | Radio card |
| --- | --- | --- |
| Width | Full-bleed, edge to edge | Inset by canvas gutter and the 2px card border |
| Background | `bg-default` with a very faint primary tint on the page header band | Card surface `bg-default`; name row is the card header; no `bg-elevated` tab band |
| Title | `text-xl font-semibold` with 42px icon tile | Radio name in the card header (`text-sm font-medium`); top-level tabs are underline |
| Session | Optional `ConnectionStatusBadge` (`md`) for page-level links (Sniffer) | `ConnectionStatusBadge` (`sm`) plus Connect, Disconnect, Switch, or Stop session in the name row |
| Sub-nav | Neutral `md` pills in a `ContentToolbar` at the top of the page body (not in `AppPageHeader`; Bryan, 2026-12-05, option A) | Soft-primary `sm` pills in `RadioTabToolbar` / `ContentToolbar`, only when a tab has two or more sub-tabs |
| Height | 72px title row (+ page-body `ContentToolbar` when sub-nav is present) | Name row is the existing card header; the content toolbar is one slim row when present |

Structural markers:

- **Page header tint** — A very faint primary tint on the page header band (`bg-primary/5` over `bg-default`). Only page headers have it.
- **Card border** — The card keeps its 2px border (amber when focused) and canvas gutter. The page header never sits inside the card; session control lives in the card name row.

The content toolbar uses `bg-default`, the same as the pane, so it does not read as a second header.

**Amber budget:** Amber marks focus and active position inside the page (focused card border, active top-level card tab underline, content-toolbar sub-tabs, primary buttons). Page-level pills stay neutral so an open card does not stack three rows of amber pills. The page header band uses a very faint primary tint instead of an accent rule or pill-level amber. App nav keeps `bg-primary/35` on the active pill as the global level.

**Map** is the one full-bleed page exception (canvas edge to edge under the header); covered in a later issue.

### What goes where (radio card)

- **Session badge and actions** — in the card name row. At most one `ConnectionStatusBadge`, with the mode in the label or detail (`Connected · CAT`, `Connected · KISS`, `Monitor only`, `Menu capture`). At most one action: Connect, Disconnect, Switch to &lt;mode&gt;, or Stop session. File Open / Save / Read / Write stay in the top-level tab row's trailing slot.
- **Sub-tabs** — soft-primary pills at the top of the content, in `RadioTabToolbar`, when there are two or more.
- **Leftover status** — a short line of current tab state that does not repeat the card subtitle or the badge (APRS packet count, Packet frames, Driver version). Right side of `RadioTabToolbar`. Drop CAT's `model · port` (it repeats the subtitle) and Driver's reserved-port line while a capture is running (the badge and Stop session already say it). Channels and Settings fold their lines into existing content chrome. The card **Debug** tab (when **Radio Debug tab** is on) shows Serial, CAT when supported, and Hex Dump pills with summary and actions inside each pill.
- **Help** — explanatory copy in `HelpTooltip`, next to leftover status, or next to the card-level Connect cluster for session help. Legends that decode on-screen data stay visible in content.
- **Alerts** — in content, under the toolbar.

### Connection badge

One component, `ConnectionStatusBadge`, with five states (connected, connecting, attention, error, disconnected). Default is icon plus label; compact (icon only, tooltip and aria-label) is used in the open-radio pills and when the card name row or `AppPageHeader` is narrower than 22rem (352px). Label and optional detail carry the mode (`Connected · CAT`). The card name row, `AppPageHeader`, and later the open-radio pills all use it. See the connection-badge spec.

Shared mechanics:

- `useScrolledShadow` composable for pinned headers above `overflow-y-auto` bodies (`shadow-sm` when `scrollTop > 0`).
- `ContentToolbar` is the shared plain first content row for pages and radio tabs. `app/utils/header-ui.ts` holds what page and card chrome share: the badge type (`HeaderBadge`), border and shadow classes, the neutral and amber pill presets. `app/utils/radio-tab-header.ts` keeps only the tab-toolbar pieces (sub-tab props and `healRadioTabModel`).
- Layout pinning via `shrink-0` header + `flex-1 min-h-0` body; `AppPage` owns the frame (see below), not `position: sticky`.
- `ConnectionStatusBadge` is shared by the card name row, `AppPageHeader`, and later the open-radio pills.

`RadioWorkspace` tab rows are full card width (`px-4` on the tab list and tab bodies, no outer horizontal padding on the workspace shell).

## Page frame: one component, not a Nuxt layout

**Context.** Every main page needs the same frame: a full-bleed header under the app nav, a pinned position, and a body. We asked whether a Nuxt layout (`app/layouts/default.vue`) should own it. Today there is no `layouts/` folder, `app/app.vue` renders `AppHeader`, two banners and `<NuxtPage/>` directly, and the global dialogs are siblings of that tree.

**Decision.** Use a component, `AppPage`, not a layout. `AppPage` takes `page` (a section id), derives the title and icon from `app/utils/app-sections.ts`, renders `AppPageHeader`, and owns the frame: a `flex h-full min-h-0 flex-col` root, a `shrink-0` header, and a body in one of two modes. `body="scroll"` scrolls inside `AppPage` and wires the scroll shadow. `body="fill"` is a `relative` area the page lays out itself (Map's full-bleed canvas, pages with an inner scrolling pane). Pages pass status, badge, help, actions and the page-nav row as props and slots.

- **One nav table.** `app-sections.ts` (id, label, icon, path) feeds both `AppHeader` and `AppPage`, so a page title always equals its nav label.
- **Only `AppPage` renders `AppPageHeader`.**
- **Enforcement is a unit test**, `app-pages-use-app-page.test.ts`: every section's host file must contain `<AppPage` with its `page` id, and no other file may contain `<AppPageHeader`. Preferences and What's new (each keeps the back-button header in `AppHeader`) and the `/cat` redirect are exempt.
- **`app.vue` is unchanged.** Preferences needs no opt-out. Map needs no layout variant.

**Why not a layout.** Header content is live page state: counts, badges, Map's layer chips, buttons that call page functions. `definePageMeta` is compile-time and static, so it can carry neither. A layout receives the page only as its default slot, so the content would have to travel up through Teleport targets or a shared store. Teleport loses the "no slot, no row" behavior and the `compact` slot prop. A store would hold VNodes and needs an owner token because the next page can set up before the previous one unmounts. Putting `<NuxtLayout name="page">` inside each page gives real slots, but it is the same component with `layout: false` on every page added. A layout's one real advantage, a header that persists across navigation, is not needed: the header changes on every navigation.

**Revisit when** a main page needs chrome that must survive navigation, or when more than two chrome regions (not just the header) need page-supplied content.

## Consequences

- There is no tinted tab header inside the card. Tabs with sub-tabs gain only a slim content toolbar; CAT has no sub-tab row.
- Sub-tabs unify on pills so they do not compete with underline-style top-level card tabs. Those pills live in content, not in a header band.
- `AppPageHeader` and the card name row share `ConnectionStatusBadge` and tokens via `header-ui.ts`. `RadioTabToolbar` wraps `ContentToolbar` and shares only the pill presets and `healRadioTabModel`.
- A new main page adds a row to `app-sections.ts` and wraps itself in `AppPage`; the unit test fails if it does not.
- Header content is ordinary Vue slots on the page's own state, so it needs no cleanup on navigation, and a page can be tested without a router or store.
- The card Debug tab and its pills honor **Radio Debug tab** ([0023](./0023-developer-panels.md)); hiding it does not stop serial capture.

