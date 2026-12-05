# Header hierarchy: page header and radio tab header

**Status:** proposed  
**Date:** 2026-12-05  
**Related:** [0023](./0023-developer-panels.md), page-header spec (AppPageHeader rollout)

## Context

Main pages and radio-card tabs each place status, help, actions, and sub-navigation differently. Operators cannot tell which chrome belongs to the app, the page, the card, or a tab. Settings already pins a group header with a scroll shadow, but the markup is inline and not reused.

## Decision

Introduce two stacked header components in `ham-radio-ui`:

1. **`AppPageHeader`** — full-bleed under the app nav on each main page. Title matches the nav label; subtitle is live status; help holds instructions; at most one primary and a few secondary actions; optional neutral pill nav row for page-level scope (open radios, channel groups, map layers).

2. **`RadioTabHeader`** — full-width tinted band inside a radio card, directly under the top-level card tabs. One-line status plus `HelpTooltip` on the left; at most one connection badge and two tab-wide actions on the right; optional **pill** sub-tabs (`variant="pill"`, soft primary indicator) when there are two or more items. Content panes sit below on `bg-default` with `pt-3`.

### Ranking (page header above tab header)

Seven deliberate visual differences so the order reads on a dim screen or in light theme:

| | AppPageHeader | RadioTabHeader |
| --- | --- | --- |
| Width | Full-bleed, edge to edge | Inside the card, inset by gutter and 2px border |
| Background | `bg-default` (flat chrome, same as app nav) | `bg-elevated` (lighter band) |
| Title | `text-xl font-semibold` with 42px icon tile | `text-sm font-medium` status line, no tile |
| Subtitle | `text-sm text-muted` under the title | none (status is the single line) |
| Controls | `md` buttons, `md` badge, `md` pills | `sm` buttons, `sm` badge, `sm` pills |
| Height | 72px top row (+ nav row when present) | 48px (+ sub-tab row) |
| Pills | Neutral: active `bg-elevated` + ring + `text-highlighted` | Amber-soft: `bg-primary/15` + ring + `text-primary` |

Structural markers:

- **Accent rule** — 2px, 168px-wide primary gradient on the page header bottom edge, under the icon tile. Only page headers have it.
- **Card border** — The card keeps its 2px border (amber when focused) and canvas gutter. The page header never sits inside the card; the tab header never leaves it.

**Amber budget:** Amber marks focus and active position inside the page (focused card border, active top-level card tab underline, tab-header sub-tabs, primary buttons). Page-level pills stay neutral so an open card does not stack three rows of amber pills. App nav keeps `bg-primary/35` on the active pill as the global level.

**Map** is the one full-bleed page exception (canvas edge to edge under the header); covered in a later issue.

### What goes where (radio tab header)

- **Status** — one short line of current state (model · port, slot usage, byte count).
- **Badge** — at most one live session/connection state.
- **Actions** — at most two tab-wide actions (Connect/Disconnect, Stop session). Toolbars and sub-tab tools stay in content.
- **Help** — explanatory copy formerly shown as paragraphs; legends that decode on-screen data stay visible in content.
- **Alerts** — below the band in content.

Shared mechanics:

- `useScrolledShadow` composable for pinned headers above `overflow-y-auto` bodies (`shadow-sm` when `scrollTop > 0`).
- `app/utils/header-ui.ts` — `HeaderBadge`, border/shadow classes, `tabHeaderPillsUi`, `pageNavPillsUi`.
- `app/utils/radio-tab-header.ts` — sub-tab props and tab-model heal for `RadioTabHeader`.
- Layout pinning via `shrink-0` header + `flex-1 min-h-0 overflow-y-auto` content, not `position: sticky`.

`RadioWorkspace` tab rows are full card width (`px-4` on the tab list and tab bodies, no outer horizontal padding on the workspace shell).

## Consequences

- Every radio tab gains ~48px of header (more with sub-tabs). Channels, Settings, Hex Dump, and Debug adopt the band in follow-up issues for consistency.
- Sub-tabs unify on pills so they do not compete with underline-style top-level card tabs.
- Main pages adopt `AppPageHeader` in phased PRs; the Radio page landed first.
- CAT Debug/Control pills honor **Show debug tabs** ([0023](./0023-developer-panels.md)); hiding them does not stop serial capture.