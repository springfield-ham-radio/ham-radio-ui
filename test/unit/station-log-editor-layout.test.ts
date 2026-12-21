import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('StationLogEditor layout', () => {
  it('places callsign before timing collapsible and supports template seeding', () => {
    const source = readFileSync(new URL('../../app/components/StationLogEditor.vue', import.meta.url), 'utf8');

    const callsignIndex = source.indexOf('label="Callsign"');
    const timingIndex = source.indexOf('Timing & End UTC');
    const equipmentIndex = source.indexOf('Station & Equipment');

    expect(callsignIndex).toBeGreaterThan(-1);
    expect(timingIndex).toBeGreaterThan(callsignIndex);
    expect(equipmentIndex).toBeGreaterThan(timingIndex);
    expect(source).toContain('template?: Partial<StationLogQsoInput>');
    expect(source).toContain('ref="callsignField"');
  });
});
