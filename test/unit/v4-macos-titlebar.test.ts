import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  isMacOverlayTitlebarUi,
  shouldApplyMacTitlebarHeaderInset,
  V4_COLLAPSED_EXPAND_LEFT,
  V4_COLLAPSED_HEADER_PADDING,
  V4_MACOS_COLLAPSED_EXPAND_LEFT,
  V4_MACOS_COLLAPSED_HEADER_PADDING,
  V4_MACOS_COLLAPSED_EXPAND_TOP,
  V4_MACOS_OVERLAY_TITLEBAR_CLASS,
  V4_MACOS_TRAFFIC_INSET,
  V4_MACOS_TRAFFIC_LIGHT_POSITION,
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

  it('exports stable shell class and collapsed titlebar spacing', () => {
    expect(V4_MACOS_OVERLAY_TITLEBAR_CLASS).toBe('v4-macos-overlay-titlebar');
    expect(V4_COLLAPSED_EXPAND_LEFT).toBe('8px');
    expect(V4_COLLAPSED_HEADER_PADDING).toBe('48px');
    expect(V4_MACOS_COLLAPSED_EXPAND_LEFT).toBe('88px');
    expect(V4_MACOS_COLLAPSED_HEADER_PADDING).toBe('128px');
    expect(V4_MACOS_COLLAPSED_EXPAND_TOP).toBe('10px');
    expect(V4_MACOS_TRAFFIC_INSET).toBe('88px');
    expect(V4_MACOS_TRAFFIC_LIGHT_POSITION).toEqual({ x: 16, y: 26 });
  });

  it('pins macOS traffic light placement in tauri.conf.json', () => {
    const tauri = JSON.parse(
      readFileSync(new URL('../../src-tauri/tauri.conf.json', import.meta.url), 'utf8'),
    ) as {
      app: { windows: Array<{ trafficLightPosition?: { x: number; y: number } }> };
    };

    expect(tauri.app.windows[0]?.trafficLightPosition).toEqual(V4_MACOS_TRAFFIC_LIGHT_POSITION);
  });
});
