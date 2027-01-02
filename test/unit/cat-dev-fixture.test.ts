import { describe, expect, it } from 'vitest';
import { catDevFixtureLiveRadio, catDevFixtureSeedPlan } from '~/utils/cat-dev-fixture';

describe('cat dev fixture', () => {
  it('seeds a dual-band radio with VFO A in control', () => {
    const radio = catDevFixtureLiveRadio('fixture');

    expect(radio.status.dualBand).toBe(true);
    expect(radio.status.controlBand).toBe(0);
    expect(radio.status.vfos.map((vfo) => vfo.label)).toEqual(['A', 'B']);
    expect(radio.status.vfos[0]?.frequencyHz).toBe(146_940_000);
  });

  it('writes the port binding and live radio only once', () => {
    expect(catDevFixtureSeedPlan({ port: 'fixture', cardCatPort: undefined, livePorts: [] })).toEqual({
      bindPort: true,
      seedRadio: true,
    });
    // Re-running after both writes must be a no-op, or the seed watch re-triggers itself.
    expect(catDevFixtureSeedPlan({ port: 'fixture', cardCatPort: 'fixture', livePorts: ['fixture'] })).toEqual({
      bindPort: false,
      seedRadio: false,
    });
    expect(catDevFixtureSeedPlan({ port: undefined, cardCatPort: undefined, livePorts: [] })).toEqual({
      bindPort: false,
      seedRadio: false,
    });
  });
});
