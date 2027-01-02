/** CSS class on the shell when macOS overlay traffic lights need horizontal clearance. */
export const V4_MACOS_OVERLAY_TITLEBAR_CLASS = 'v4-macos-overlay-titlebar';

/** Non-macOS collapsed expand / header spacing (8px + 32px control + 8px gap). */
export const V4_COLLAPSED_EXPAND_LEFT = '8px';
export const V4_COLLAPSED_HEADER_PADDING = '48px';

/** Collapsed expand control — 20px gap after traffic lights (overlay at x: 16). */
export const V4_MACOS_COLLAPSED_EXPAND_LEFT = '88px';

/** Collapsed unified header padding (expand left + 32px control + 8px gap). */
export const V4_MACOS_COLLAPSED_HEADER_PADDING = '128px';

/** Pop-out / generic traffic-light clearance. */
export const V4_MACOS_TRAFFIC_INSET = V4_MACOS_COLLAPSED_EXPAND_LEFT;

/** Sidebar header uses slightly less inset when expanded (matches prior ps-[4.25rem]). */
export const V4_MACOS_SIDEBAR_HEADER_INSET = '4.25rem';

export const V4_MACOS_COLLAPSED_EXPAND_TOP = '10px';

export const V4_MACOS_TRAFFIC_LIGHT_POSITION = { x: 16, y: 26 } as const;

export function isMacOverlayTitlebarUi(options: {
  platform: string;
  tauri: boolean;
  navigatorPlatform?: string;
}): boolean {
  const mac =
    options.platform === 'macos' || Boolean(options.navigatorPlatform?.includes('Mac'));

  return mac && options.tauri;
}

/** Extra left padding on AppUnifiedPageHeader (and expand button) when true. */
export function shouldApplyMacTitlebarHeaderInset(options: {
  macOverlay: boolean;
  sidebarCollapsed: boolean;
  isPopout?: boolean;
}): boolean {
  if (!options.macOverlay) {
    return false;
  }

  if (options.isPopout) {
    return true;
  }

  return options.sidebarCollapsed;
}
