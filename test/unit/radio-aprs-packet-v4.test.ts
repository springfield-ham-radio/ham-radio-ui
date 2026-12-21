import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('v4 APRS and Packet tab wiring', () => {
  it('uses station filters, inspector raw segments, and toolbar beacon status in RadioAprs', () => {
    const source = readFileSync(new URL('../../app/components/RadioAprs.vue', import.meta.url), 'utf8');

    expect(source).toContain('filterAprsStations');
    expect(source).toContain('aprsRawSegments');
    expect(source).toContain('v4-aprs-inspector-raw');
    expect(source).toContain('<UiSegmented');
    expect(source).toContain('useAprsBeaconActions');
    expect(source).toContain('#identity');
    expect(source).not.toContain('directOnlyFilter');
  });

  it('uses monitor inspector and terminal stream layout in RadioPacket', () => {
    const source = readFileSync(new URL('../../app/components/RadioPacket.vue', import.meta.url), 'utf8');

    expect(source).toContain('v4-packet-monitor-wrap');
    expect(source).toContain('v4-packet-frame-inspector');
    expect(source).toContain('v4-packet-frame-pill');
    expect(source).toContain('v4-packet-terminal-stream');
    expect(source).not.toContain('renderPacketScrollback');
  });

  it('forwards toolbar identity slots through the shared APRS bar', () => {
    const toolbar = readFileSync(new URL('../../app/components/RadioTabToolbar.vue', import.meta.url), 'utf8');
    const bar = readFileSync(new URL('../../app/components/AprsConnectionBar.vue', import.meta.url), 'utf8');

    expect(toolbar).toContain('name="identity"');
    expect(bar).toContain('name="identity"');
  });
});