import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('v4 APRS and Packet tab wiring', () => {
  it('uses station filters, inspector raw segments, and toolbar beacon status in RadioAprs', () => {
    const source = readFileSync(new URL('../../app/components/RadioAprs.vue', import.meta.url), 'utf8');

    expect(source).toContain('filterAprsStations');
    const inspector = readFileSync(new URL('../../app/components/AprsStationInspector.vue', import.meta.url), 'utf8');
    expect(inspector).toContain('aprsRawSegments');
    expect(inspector).toContain('v4-aprs-inspector-raw');
    expect(source).toContain('<UiSegmented');
    expect(source).toContain('useAprsBeaconActions');
    expect(source).toContain('AprsIdentityPopover');
    expect(source).toContain('AprsStationInspector');
    expect(source).toContain('RadioOfflineConnect');
    expect(source).toContain('aprsStationSearchShortcut');
    expect(source).not.toContain('directOnlyFilter');
    expect(source).not.toContain('<h3 class="mb-2 text-sm font-medium text-highlighted">My station</h3>');
  });

  it('uses monitor inspector and terminal stream layout in RadioPacket', () => {
    const source = readFileSync(new URL('../../app/components/RadioPacket.vue', import.meta.url), 'utf8');

    expect(source).toContain('v4-packet-monitor-wrap');
    expect(source).toContain('PacketFrameInspector');
    expect(source).toContain('v4-packet-frame-pill');
    expect(source).toContain('v4-packet-terminal-stream');
    expect(source).toContain('PacketFrameInspector');
    expect(source).toContain('PacketAx25SettingsPopover');
    expect(source).toContain('PACKET_MONITOR_CHIP_ITEMS');
    expect(source).toContain('RadioOfflineConnect');
    expect(source).not.toContain('renderPacketScrollback');
  });

  it('forwards toolbar identity slots through the shared APRS bar', () => {
    const toolbar = readFileSync(new URL('../../app/components/RadioTabToolbar.vue', import.meta.url), 'utf8');
    const bar = readFileSync(new URL('../../app/components/AprsConnectionBar.vue', import.meta.url), 'utf8');

    expect(toolbar).toContain('name="identity"');
    expect(bar).toContain('name="identity"');
  });
});
