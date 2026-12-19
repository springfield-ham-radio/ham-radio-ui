/** CSS class on the shell when macOS overlay traffic lights need horizontal clearance. */
export const V4_MACOS_OVERLAY_TITLEBAR_CLASS = 'v4-macos-overlay-titlebar';

/** Left clearance for native traffic lights (overlay titlebar). */
export const V4_MACOS_TRAFFIC_INSET = '5.25rem';

/** Sidebar header uses slightly less inset when expanded (matches prior ps-[4.25rem]). */
export const V4_MACOS_SIDEBAR_HEADER_INSET = '4.25rem';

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