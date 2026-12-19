import { describe, expect, it } from 'vitest';
import {
  isMacOverlayTitlebarUi,
  shouldApplyMacTitlebarHeaderInset,
  V4_MACOS_OVERLAY_TITLEBAR_CLASS,
  V4_MACOS_TRAFFIC_INSET,
} from '../../app/utils/v4-macos-titlebar.ts';

describe('v4 macOS overlay titlebar', () => {
  it('detects macOS Tauri overlay titlebar UI', () => {
    expect(
      isMacOverlayTitlebarUi({ platform: 'macos', tauri: true, navigatorPlatform: 'MacIntel' }),
    ).toBe(true);
    expect(isMacOverlayTitlebarUi({ platform: 'windows', tauri: true })).toBe(false);
    expect(isMacOverlayTitlebarUi({ platform: 'macos', tauri: false })).toBe(false);
    expect(
      isMacOverlayTitlebarUi({ platform: 'linux', tauri: true, navigatorPlatform: 'MacIntel' }),
    ).toBe(true);
  });

  it('applies header inset when sidebar is collapsed on mac overlay', () => {
    expect(
      shouldApplyMacTitlebarHeaderInset({ macOverlay: true, sidebarCollapsed: true }),
    ).toBe(true);
    expect(
      shouldApplyMacTitlebarHeaderInset({ macOverlay: true, sidebarCollapsed: false }),
    ).toBe(false);
    expect(
      shouldApplyMacTitlebarHeaderInset({ macOverlay: false, sidebarCollapsed: true }),
    ).toBe(false);
  });

  it('applies header inset for pop-out on mac overlay even when sidebar would be expanded', () => {
    expect(
      shouldApplyMacTitlebarHeaderInset({
        macOverlay: true,
        sidebarCollapsed: false,
        isPopout: true,
      }),
    ).toBe(true);
  });

  it('exports stable shell class and traffic inset token', () => {
    expect(V4_MACOS_OVERLAY_TITLEBAR_CLASS).toBe('v4-macos-overlay-titlebar');
    expect(V4_MACOS_TRAFFIC_INSET).toBe('5.25rem');
  });
});