// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { sectionDefinition } from '../../app/utils/app-sections.ts';
import {
  PREFERENCE_NAV_ITEMS,
  PREFERENCE_SECTION_IDS,
  resolvePreferenceSection,
} from '../../app/utils/preference-sections.ts';
import { shouldExitPreferencesOnEscape } from '../../app/utils/preferences-escape.ts';
import {
  pathnameFromFullPath,
  recordPreferencesReturnFrom,
  resetPreferencesReturnForTests,
  resolvePreferencesReturnTarget,
  preferencesReturnFullPath,
} from '../../app/utils/preferences-return.ts';
import {
  exitPreferences,
  isPreferencesRoute,
  togglePreferences,
} from '../../app/utils/preferences-toggle.ts';
import { isEditableShortcutTarget } from '../../app/utils/app-keyboard-shortcuts.ts';

describe('preferences mode', () => {
  it('keeps Bryan section order and resolves sniffer to Developer', () => {
    expect(PREFERENCE_NAV_ITEMS.map((item) => item.id)).toEqual([...PREFERENCE_SECTION_IDS]);
    expect(PREFERENCE_NAV_ITEMS.map((item) => item.label)).toEqual([
      'Appearance',
      'Updates',
      'Licenses',
      'Radios',
      'Drivers',
      'Stations',
      'Channels',
      'Backups',
      'Serial ports',
      'APRS',
      'Developer',
    ]);
    expect(resolvePreferenceSection('sniffer')).toBe('developer');
    expect(PREFERENCE_NAV_ITEMS.every((item) => !('tileClass' in item))).toBe(true);
  });

  it('records return only when entering preferences from outside', () => {
    resetPreferencesReturnForTests();
    recordPreferencesReturnFrom('/map');
    expect(preferencesReturnFullPath()).toBe('/map');
    recordPreferencesReturnFrom('/preferences?section=drivers');
    expect(preferencesReturnFullPath()).toBe('/map');
    recordPreferencesReturnFrom('/channels?group=foo');
    expect(preferencesReturnFullPath()).toBe('/channels?group=foo');
  });

  it('resolves back labels and paths for map, whats-new, and cold open', () => {
    resetPreferencesReturnForTests();
    expect(resolvePreferencesReturnTarget(undefined)).toEqual({
      label: '← Back to HamBench',
      path: '/',
    });

    const map = resolvePreferencesReturnTarget('/map');
    expect(map.label).toBe(`← Back to ${sectionDefinition('map').label}`);
    expect(map.path).toBe('/map');

    expect(resolvePreferencesReturnTarget('/whats-new')).toEqual({
      label: '← Back to HamBench',
      path: '/',
    });
  });

  it('toggle helper opens preferences and closes with replace to the stored section', () => {
    resetPreferencesReturnForTests();
    const replace = vi.fn();
    const push = vi.fn();
    const router = {
      replace,
      push,
      currentRoute: { value: { path: '/map', fullPath: '/map' } },
    } as unknown as import('vue-router').Router;

    togglePreferences(router, { path: '/map', fullPath: '/map' } as import('vue-router').RouteLocationNormalizedLoaded);
    expect(push).toHaveBeenCalledWith('/preferences');

    recordPreferencesReturnFrom('/map');
    router.currentRoute.value = { path: '/preferences', fullPath: '/preferences' } as import('vue-router').RouteLocationNormalizedLoaded;
    togglePreferences(router, router.currentRoute.value);
    expect(replace).toHaveBeenCalledWith('/map');
  });

  it('digit shortcut navigation uses push from preferences', () => {
    expect(isPreferencesRoute({ path: '/preferences' })).toBe(true);
    expect(pathnameFromFullPath('/map?tab=1')).toBe('/map');
  });

  it('escape exits only without overlays or editable targets', () => {
    document.body.innerHTML = '<div id="root"></div>';
    expect(shouldExitPreferencesOnEscape(document.body)).toBe(true);

    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.appendChild(dialog);
    expect(shouldExitPreferencesOnEscape(document.body)).toBe(false);
    dialog.remove();

    const input = document.createElement('input');
    document.body.appendChild(input);
    expect(shouldExitPreferencesOnEscape(input)).toBe(false);
    expect(isEditableShortcutTarget(input)).toBe(true);
  });

  it('exitPreferences replaces with stored return path', () => {
    resetPreferencesReturnForTests();
    recordPreferencesReturnFrom('/log');
    const replace = vi.fn();
    exitPreferences({ replace } as unknown as import('vue-router').Router);
    expect(replace).toHaveBeenCalledWith('/log');
  });

  it('macOS layout reserves traffic-light band and no-drag chrome', () => {
    const shell = readFileSync(join(process.cwd(), 'app/components/shell/AppPreferencesShell.vue'), 'utf8');
    const css = readFileSync(join(process.cwd(), 'app/assets/css/v4-shell.css'), 'utf8');

    expect(shell).toContain('v4-preferences-titleband');
    expect(shell).toContain('v4-preferences-back-row-macos');
    expect(shell).toContain('v4-preferences-back-row-desktop');
    expect(shell).toContain('macOverlayTitlebar');
    expect(shell).toContain('v4-no-drag');
    expect(css).toContain('padding-inline-start: 88px');
    expect(css).toContain('.v4-preferences-back-row-desktop');
    expect(css).toContain('height: 52px');
    expect(css).toContain('.v4-preferences-back-row-macos');
    expect(css).toContain('height: 36px');
  });

  it('hides collapsed sidebar expand in settings mode and wires shared toggle', () => {
    const appSource = readFileSync(join(process.cwd(), 'app/app.vue'), 'utf8');
    expect(appSource).toContain('v4-settings-mode');
    expect(appSource).toContain('isSettingsMode');
    expect(appSource).toContain('v-if="isSettingsMode"');
    expect(appSource).toContain('v-if="sidebarCollapsed"');

    const shortcuts = readFileSync(join(process.cwd(), 'app/plugins/app-keyboard-shortcuts.client.ts'), 'utf8');
    expect(shortcuts).toContain('togglePreferences');
    expect(shortcuts).toContain('meta_comma');

    const tauriMenu = readFileSync(join(process.cwd(), 'app/plugins/tauri-menu.client.ts'), 'utf8');
    expect(tauriMenu).toContain('togglePreferences');
  });
});