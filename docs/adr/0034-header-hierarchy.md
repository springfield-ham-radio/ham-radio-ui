# Header hierarchy: page header and radio tab header

**Status:** proposed  
**Date:** 2026-12-05  
**Related:** [0023](./0023-developer-panels.md), companion spec `page-header` (AppPageHeader, later PRs)

## Context

Main pages and radio-card tabs each place status, help, actions, and sub-navigation differently. Operators cannot tell which chrome belongs to the app, the page, the card, or a tab. Settings already pins a group header with a scroll shadow, but the markup is inline and not reused.

## Decision

Introduce two stacked header components in `ham-radio-ui`:

1. **`AppPageHeader`** (later issue) — full-bleed under the app nav on each main page. Title matches the nav label; subtitle is live status; help holds instructions; at most one primary and a few secondary actions; optional neutral pill nav row for page-level scope (open radios, channel groups, map layers).

2. **`RadioTabHeader`** — full-width tinted band inside a radio card, directly under the top-level card tabs. One-line status plus `HelpTooltip` on the left; at most one connection badge and two tab-wide actions on the right; optional **pill** sub-tabs (`variant="pill"`, soft primary indicator) when there are two or more items. Content panes sit below on `bg-default` with `pt-3`.

**Ranking:** The page header is visually and structurally above the radio tab header (full-bleed vs card inset, `bg-default` vs `bg-elevated`, larger type and `md` controls vs `text-sm` and `sm`, neutral page pills vs amber-soft tab pills). The card border and canvas gutter sit between the two levels.

**What goes where (radio tab header):**

- **Status** — one short line of current state (model · port, slot usage, byte count).
- **Badge** — at most one live session/connection state.
- **Actions** — at most two tab-wide actions (Connect/Disconnect, Stop session). Toolbars and sub-tab tools stay in content.
- **Help** — explanatory copy formerly shown as paragraphs; legends that decode on-screen data stay visible in content.
- **Alerts** — below the band in content.

Shared mechanics:

- `useScrolledShadow` composable for pinned headers above `overflow-y-auto` bodies (`shadow-sm` when `scrollTop > 0`).
- `app/utils/radio-tab-header.ts` — sub-tab `ui` presets and badge type for `RadioTabHeader`.
- Layout pinning via `shrink-0` header + `flex-1 min-h-0 overflow-y-auto` content, not `position: sticky`.

`RadioWorkspace` tab rows are full card width (`px-4` on the tab list and tab bodies, no outer horizontal padding on the workspace shell).

## Consequences

- Every radio tab gains ~48px of header (more with sub-tabs). Channels, Settings, Hex Dump, and Debug adopt the band in a follow-up issue for consistency.
- Sub-tabs unify on pills so they do not compete with underline-style top-level card tabs.
- `AppPageHeader` will share badge/help/shadow tokens via `header-ui.ts` when that issue lands; until then `radio-tab-header.ts` holds tab-header tokens.
- CAT Debug/Control pills honor **Show debug tabs** ([0023](./0023-developer-panels.md)); hiding them does not stop serial capture.
