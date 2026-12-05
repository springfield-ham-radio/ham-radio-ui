import { describe, expect, it } from 'vitest';
import { defaultDeveloperPanels } from '../../app/utils/developer-panels';
import { radioWorkspaceTabs } from '../../app/utils/radio-workspace-tabs';

function tabValues(tabs: ReturnType<typeof radioWorkspaceTabs>): string[] {
  return tabs.map((tab) => tab.value as string);
}

describe('radio workspace tabs', () => {
  it('orders Channels and Settings first when no CAT, APRS, or developer panels', () => {
    const tabs = radioWorkspaceTabs({
      supportsCat: false,
      supportsAprs: false,
      showDebugTab: false,
      panels: defaultDeveloperPanels(),
    });

    expect(tabValues(tabs)).toEqual(['channels', 'settings']);
    expect(tabs.map((tab) => tab.label)).toEqual(['Channels', 'Settings']);
  });

  it('places CAT after Settings when supported', () => {
    const tabs = radioWorkspaceTabs({
      supportsCat: true,
      supportsAprs: false,
      showDebugTab: false,
      panels: defaultDeveloperPanels(),
    });

    expect(tabValues(tabs)).toEqual(['channels', 'settings', 'cat']);
  });

  it('places APRS and Packet together after Settings when supported', () => {
    const tabs = radioWorkspaceTabs({
      supportsCat: false,
      supportsAprs: true,
      showDebugTab: false,
      panels: defaultDeveloperPanels(),
    });

    expect(tabValues(tabs)).toEqual(['channels', 'settings', 'aprs', 'packet']);
  });

  it('orders Channels, Settings, CAT, APRS, Packet for capable radios without developer panels', () => {
    const tabs = radioWorkspaceTabs({
      supportsCat: true,
      supportsAprs: true,
      showDebugTab: false,
      panels: defaultDeveloperPanels(),
    });

    expect(tabValues(tabs)).toEqual(['channels', 'settings', 'cat', 'aprs', 'packet']);
  });

  it('appends Driver and Debug after APRS/Packet when those panels are on', () => {
    const tabs = radioWorkspaceTabs({
      supportsCat: true,
      supportsAprs: true,
      showDebugTab: true,
      panels: {
        ...defaultDeveloperPanels(),
        radioDriver: true,
      },
    });

    expect(tabValues(tabs)).toEqual(['channels', 'settings', 'cat', 'aprs', 'packet', 'driver', 'debug']);
  });

  it('appends Driver and Debug after Settings when CAT and APRS are absent', () => {
    const tabs = radioWorkspaceTabs({
      supportsCat: false,
      supportsAprs: false,
      showDebugTab: true,
      panels: {
        ...defaultDeveloperPanels(),
        radioDriver: true,
      },
    });

    expect(tabValues(tabs)).toEqual(['channels', 'settings', 'driver', 'debug']);
  });

  it('shows Debug when only the Hex Dump pill gate is on', () => {
    const tabs = radioWorkspaceTabs({
      supportsCat: false,
      supportsAprs: false,
      showDebugTab: true,
      panels: defaultDeveloperPanels(),
    });

    expect(tabValues(tabs)).toEqual(['channels', 'settings', 'debug']);
    expect(tabValues(tabs)).not.toContain('hex');
  });

  it('hides Debug when no pill gate is on', () => {
    const tabs = radioWorkspaceTabs({
      supportsCat: false,
      supportsAprs: false,
      showDebugTab: false,
      panels: defaultDeveloperPanels(),
    });

    expect(tabValues(tabs)).not.toContain('debug');
  });
});