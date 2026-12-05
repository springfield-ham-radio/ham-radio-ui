import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('developer panels wiring', () => {
  it('gates radio card developer tabs and falls back when hidden', () => {
    const workspace = readFileSync('app/components/RadioWorkspace.vue', 'utf8');
    const workspaceTabs = readFileSync('app/utils/radio-workspace-tabs.ts', 'utf8');

    expect(workspace).toContain('useDeveloperPanels');
    expect(workspace).toContain('developerPanels.value');
    expect(workspace).toContain('radioWorkspaceTabs');
    expect(workspaceTabs).toContain('input.panels.radioDriver');
    expect(workspaceTabs).toContain('showDebugTab');
    expect(workspaceTabs).not.toContain('input.panels.radioDebug');
    expect(workspace).toContain('cardDebugTabVisible');
    expect(workspace).toContain('showCardDebugHexPill');
    expect(workspace).toContain('developerPanels.value.radioHex');
    expect(workspaceTabs).not.toContain('radioSniffer');
  });

  it('gates the top-level Sniffer page from Developer panels', () => {
    const header = readFileSync('app/components/AppHeader.vue', 'utf8');
    const sections = readFileSync('app/utils/app-sections.ts', 'utf8');
    const snifferPage = readFileSync('app/pages/sniffer.vue', 'utf8');

    expect(header).toContain('snifferTab: developerPanels.value.snifferTab');
    expect(sections).toContain("id: 'sniffer'");
    expect(sections).toContain('options.snifferTab');
    expect(snifferPage).toContain('panels.value.snifferTab');
    expect(snifferPage).toContain('RadioSniffer');
  });

  it('always exposes menu capture on the radio Driver tab', () => {
    const driver = readFileSync('app/components/RadioDriver.vue', 'utf8');

    expect(driver).not.toContain('useDeveloperTools');
    expect(driver).not.toContain('useDeveloperPanels');
    expect(driver).toContain('Menu capture');
    expect(driver).toContain("driverTab === 'menu-capture'");
  });

  it('gates the APRS Raw log sub-tab from Developer panels', () => {
    const aprs = readFileSync('app/components/RadioAprs.vue', 'utf8');
    const packet = readFileSync('app/components/RadioPacket.vue', 'utf8');

    expect(aprs).toContain('useDeveloperPanels');
    expect(aprs).toContain('aprsPanelTabs');
    expect(aprs).toContain('developerPanels.value.aprsRawLog');
    expect(aprs).toContain("activeTab.value === 'log'");
    expect(aprs).toContain("activeTab.value = 'stations'");
    expect(packet).not.toContain('aprsRawLog');
  });

  it('gates the main Driver editor from Developer panels', () => {
    const header = readFileSync('app/components/AppHeader.vue', 'utf8');
    const driverPage = readFileSync('app/pages/driver.vue', 'utf8');

    expect(header).toContain('useDeveloperPanels');
    expect(header).toContain('developerPanels.value.driverDevelopment');
    expect(driverPage).toContain('panels.value.driverDevelopment');
    expect(driverPage).toContain('panels.driverDevelopment');
  });

  it('gates card Debug pills and Driver editor Debug from radioDebug', () => {
    const workspace = readFileSync('app/components/RadioWorkspace.vue', 'utf8');
    const radioCat = readFileSync('app/components/RadioCat.vue', 'utf8');
    const driverEditor = readFileSync('app/components/driver/DriverEditor.vue', 'utf8');

    expect(radioCat).not.toContain('catSubTabs');
    expect(workspace).toContain('showCardDebugCatPill');
    expect(workspace).toContain('developerPanels.value.radioDebug');
    expect(workspace).not.toMatch(/showDebugTabs/);
    expect(driverEditor).toContain('driverEditorTabItems');
    expect(driverEditor).toContain('radioDebugPanel');
  });

  it('removes View menu developer mode from the desktop shell', () => {
    const lib = readFileSync('src-tauri/src/lib.rs', 'utf8');
    const tauriMenu = readFileSync('app/plugins/tauri-menu.client.ts', 'utf8');

    expect(lib).not.toContain('developer-mode');
    expect(lib).not.toContain('set_developer_mode');
    expect(tauriMenu).not.toContain('developer-mode-changed');
    expect(tauriMenu).not.toContain('set_developer_mode');
  });
});
