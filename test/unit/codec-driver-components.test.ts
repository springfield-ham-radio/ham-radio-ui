import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('codec driver components', () => {
  it('wires the redesigned driver codec panel without RadioDriverCodecMap', () => {
    const panel = readFileSync('app/components/RadioDriverCodecPanel.vue', 'utf8');
    const driver = readFileSync('app/components/RadioDriver.vue', 'utf8');

    expect(panel).toContain('RadioDriverSettingsMap');
    expect(panel).toContain('RadioDriverChannelsMap');
    expect(panel).toContain('RadioDriverJsonDialog');
    expect(driver).toContain('showProtocolViewToggle');
    expect(() => readFileSync('app/components/RadioDriverCodecMap.vue', 'utf8')).toThrow();
  });

  it('keeps diagram/json toggle on read and write only', () => {
    const driver = readFileSync('app/components/RadioDriver.vue', 'utf8');

    expect(driver).toContain("driverTab.value === 'read' || driverTab.value === 'write'");
    expect(driver).toContain('v-if="driverTab !== \'menu-capture\' && showProtocolViewToggle"');
    expect(driver).toContain("driverTab === 'channels'");
    expect(driver).not.toContain('v-if="showProtocolViewToggle"');
  });
});