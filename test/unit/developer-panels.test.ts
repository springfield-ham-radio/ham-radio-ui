import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DEVELOPER_PANELS_STORAGE_KEY,
  LEGACY_DEVELOPER_MODE_STORAGE_KEY,
  LEGACY_DEVELOPER_TOOLS_STORAGE_KEY,
  defaultDeveloperPanels,
  parseDeveloperPanelFlag,
  parseDeveloperPanels,
  readDeveloperPanels,
  serializeDeveloperPanels,
  writeDeveloperPanels,
} from '../../app/utils/developer-panels.ts';

describe('developer panels preference', () => {
  it('treats only explicit JSON true as on', () => {
    expect(parseDeveloperPanelFlag(true)).toBe(true);
    expect(parseDeveloperPanelFlag(false)).toBe(false);
    expect(parseDeveloperPanelFlag('1')).toBe(false);
    expect(parseDeveloperPanelFlag(1)).toBe(false);
  });

  it('defaults every panel off when storage is missing or invalid', () => {
    expect(parseDeveloperPanels(null)).toEqual(defaultDeveloperPanels());
    expect(parseDeveloperPanels('')).toEqual(defaultDeveloperPanels());
    expect(parseDeveloperPanels('not-json')).toEqual(defaultDeveloperPanels());
    expect(parseDeveloperPanels(JSON.stringify({ driverDevelopment: '1' }))).toEqual(defaultDeveloperPanels());
  });

  it('ignores a stored aprsRawLog flag', () => {
    expect(parseDeveloperPanels(JSON.stringify({ aprsRawLog: true, radioDebug: true }))).toEqual({
      ...defaultDeveloperPanels(),
      radioDebug: true,
    });
  });

  it('treats legacy radioSniffer without aprsRawLog as snifferTab', () => {
    expect(parseDeveloperPanels(JSON.stringify({ radioSniffer: true }))).toEqual({
      ...defaultDeveloperPanels(),
      snifferTab: true,
    });
  });

  it('migrates legacy radioSniffer storage to snifferTab', () => {
    expect(parseDeveloperPanels(JSON.stringify({ snifferTab: true, radioSniffer: false }))).toEqual({
      ...defaultDeveloperPanels(),
      snifferTab: true,
    });
  });

  it('round-trips through localStorage when available', () => {
    if (typeof localStorage === 'undefined') {
      expect(readDeveloperPanels()).toEqual(defaultDeveloperPanels());
      return;
    }

    const previousPanels = localStorage.getItem(DEVELOPER_PANELS_STORAGE_KEY);
    const previousMode = localStorage.getItem(LEGACY_DEVELOPER_MODE_STORAGE_KEY);
    const previousTools = localStorage.getItem(LEGACY_DEVELOPER_TOOLS_STORAGE_KEY);

    try {
      localStorage.removeItem(DEVELOPER_PANELS_STORAGE_KEY);
      localStorage.removeItem(LEGACY_DEVELOPER_MODE_STORAGE_KEY);
      localStorage.removeItem(LEGACY_DEVELOPER_TOOLS_STORAGE_KEY);

      const panels = {
        ...defaultDeveloperPanels(),
        driverDevelopment: true,
        snifferTab: true,
      };
      writeDeveloperPanels(panels);
      const stored = JSON.parse(localStorage.getItem(DEVELOPER_PANELS_STORAGE_KEY)!);
      expect(stored.snifferTab).toBe(true);
      expect(stored.radioSniffer).toBe(true);
      expect(readDeveloperPanels()).toEqual(panels);
    } finally {
      if (previousPanels === null) {
        localStorage.removeItem(DEVELOPER_PANELS_STORAGE_KEY);
      } else {
        localStorage.setItem(DEVELOPER_PANELS_STORAGE_KEY, previousPanels);
      }
      if (previousMode === null) {
        localStorage.removeItem(LEGACY_DEVELOPER_MODE_STORAGE_KEY);
      } else {
        localStorage.setItem(LEGACY_DEVELOPER_MODE_STORAGE_KEY, previousMode);
      }
      if (previousTools === null) {
        localStorage.removeItem(LEGACY_DEVELOPER_TOOLS_STORAGE_KEY);
      } else {
        localStorage.setItem(LEGACY_DEVELOPER_TOOLS_STORAGE_KEY, previousTools);
      }
    }
  });

  function withLegacyStorage(run: () => void): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    const previousPanels = localStorage.getItem(DEVELOPER_PANELS_STORAGE_KEY);
    const previousMode = localStorage.getItem(LEGACY_DEVELOPER_MODE_STORAGE_KEY);
    const previousTools = localStorage.getItem(LEGACY_DEVELOPER_TOOLS_STORAGE_KEY);

    try {
      localStorage.removeItem(DEVELOPER_PANELS_STORAGE_KEY);
      run();
    } finally {
      if (previousPanels === null) {
        localStorage.removeItem(DEVELOPER_PANELS_STORAGE_KEY);
      } else {
        localStorage.setItem(DEVELOPER_PANELS_STORAGE_KEY, previousPanels);
      }
      if (previousMode === null) {
        localStorage.removeItem(LEGACY_DEVELOPER_MODE_STORAGE_KEY);
      } else {
        localStorage.setItem(LEGACY_DEVELOPER_MODE_STORAGE_KEY, previousMode);
      }
      if (previousTools === null) {
        localStorage.removeItem(LEGACY_DEVELOPER_TOOLS_STORAGE_KEY);
      } else {
        localStorage.setItem(LEGACY_DEVELOPER_TOOLS_STORAGE_KEY, previousTools);
      }
    }
  }

  it('migrates legacy mode and tools flags once when both are on', () => {
    withLegacyStorage(() => {
      localStorage.setItem(LEGACY_DEVELOPER_MODE_STORAGE_KEY, '1');
      localStorage.setItem(LEGACY_DEVELOPER_TOOLS_STORAGE_KEY, '1');

      expect(readDeveloperPanels()).toEqual({
        driverDevelopment: true,
        radioDriver: true,
        radioDebug: false,
        snifferTab: false,
      });
      expect(localStorage.getItem(DEVELOPER_PANELS_STORAGE_KEY)).not.toBeNull();

      localStorage.setItem(LEGACY_DEVELOPER_MODE_STORAGE_KEY, '0');
      expect(readDeveloperPanels().driverDevelopment).toBe(true);
    });
  });

  it('migrates legacy developer mode only to driverDevelopment', () => {
    withLegacyStorage(() => {
      localStorage.setItem(LEGACY_DEVELOPER_MODE_STORAGE_KEY, '1');
      localStorage.removeItem(LEGACY_DEVELOPER_TOOLS_STORAGE_KEY);

      expect(readDeveloperPanels()).toEqual({
        driverDevelopment: true,
        radioDriver: false,
        radioDebug: false,
        snifferTab: false,
      });
    });
  });

  it('migrates legacy developer tools only to radioDriver', () => {
    withLegacyStorage(() => {
      localStorage.removeItem(LEGACY_DEVELOPER_MODE_STORAGE_KEY);
      localStorage.setItem(LEGACY_DEVELOPER_TOOLS_STORAGE_KEY, '1');

      expect(readDeveloperPanels()).toEqual({
        driverDevelopment: false,
        radioDriver: true,
        radioDebug: false,
        snifferTab: false,
      });
    });
  });

  it('does not enable panels from legacy values other than the string 1', () => {
    for (const legacyValue of ['0', 'true', null] as const) {
      withLegacyStorage(() => {
        if (legacyValue === null) {
          localStorage.removeItem(LEGACY_DEVELOPER_MODE_STORAGE_KEY);
          localStorage.removeItem(LEGACY_DEVELOPER_TOOLS_STORAGE_KEY);
        } else {
          localStorage.setItem(LEGACY_DEVELOPER_MODE_STORAGE_KEY, legacyValue);
          localStorage.setItem(LEGACY_DEVELOPER_TOOLS_STORAGE_KEY, legacyValue);
        }

        expect(readDeveloperPanels()).toEqual(defaultDeveloperPanels());
      });
    }
  });

  it('ignores legacy showDebugTabs and radioHex values in stored panels JSON', () => {
    expect(
      parseDeveloperPanels(JSON.stringify({ showDebugTabs: true, radioHex: true, radioDebug: false })),
    ).toEqual(defaultDeveloperPanels());
  });

  it('wires four Developer section switches in preferences', () => {
    const preferences = readFileSync('app/pages/preferences.vue', 'utf8');

    expect(preferences).toContain('aria-label="Driver development"');
    expect(preferences).not.toContain('Show debug tabs');
    expect(preferences).not.toContain("setDeveloperPanel('showDebugTabs'");
    expect(preferences).not.toContain('Radio Hex Dump tab');
    expect(preferences).not.toContain("setDeveloperPanel('radioHex'");
    expect(preferences).toContain('aria-label="Radio Driver tab"');
    expect(preferences).toContain('aria-label="Radio Debug tab"');
    expect(preferences).toContain('aria-label="Sniffer tab"');
    expect(preferences).not.toContain('aria-label="Raw log"');
    expect(preferences).not.toContain("setDeveloperPanel('aprsRawLog'");
    expect(preferences).toContain('setDeveloperPanel');
    expect(preferences).toContain('useDeveloperPanels');
  });
});