import { describe, expect, it, vi } from 'vitest';
import { aprsReceiveProfile } from '../../app/utils/aprs-capability.ts';
import { openAprsReceivePort } from '../../app/utils/aprs-serial.ts';
import { aprsHostSerialOpenOptions, aprsSerialOpenOptions } from '../../app/utils/aprs-serial-options.ts';

const openedPortOptions = vi.hoisted(() => [] as Record<string, unknown>[]);

vi.mock('../../app/utils/tauri-node-serial-port.ts', () => ({
  TauriNodeSerialPort: class MockTauriNodeSerialPort {
    isOpen = true;

    constructor(options: Record<string, unknown>) {
      openedPortOptions.push(options);
    }

    on(): void {}

    off(): void {}
  },
}));

function monitorProfileWithLines(dtr?: string, rts?: string) {
  return aprsReceiveProfile({
    model: 'kenwood-th-d74',
    config: {
      capabilities: { aprsReceive: true },
      aprs: {
        mode: 'monitor',
        baudRate: 9600,
        baudRates: [9600],
        ...(dtr !== undefined ? { dtr } : {}),
        ...(rts !== undefined ? { rts } : {}),
      },
    },
  });
}

describe('passive monitor serial lines from the driver aprs block', () => {
  it('reads asserted DTR and RTS on the receive profile', () => {
    const profile = monitorProfileWithLines('asserted', 'asserted');

    expect(profile).toMatchObject({
      source: 'driver',
      passive: true,
      dtr: true,
      rts: true,
    });
  });

  it('passes driver-asserted lines into passive open options', () => {
    const profile = monitorProfileWithLines('asserted', 'asserted');
    const options = aprsHostSerialOpenOptions('/dev/cu.radio', 9600, 'none', {
      dtr: profile?.dtr,
      rts: profile?.rts,
    });

    expect(options).toMatchObject({
      dtr: true,
      rts: true,
    });
    expect(aprsSerialOpenOptions('/dev/cu.radio', 9600)).toMatchObject({
      dtr: false,
      rts: false,
    });
  });

  it('opens the passive port with driver-asserted DTR and RTS', async () => {
    openedPortOptions.length = 0;
    await openAprsReceivePort('/dev/cu.radio', 9600, 'none', { dtr: true, rts: true });

    expect(openedPortOptions[0]).toMatchObject({
      path: '/dev/cu.radio',
      dtr: true,
      rts: true,
    });
  });

  it('keeps both lines deasserted when the driver omits them', () => {
    const profile = monitorProfileWithLines();

    expect(profile?.dtr).toBeUndefined();
    expect(profile?.rts).toBeUndefined();
    expect(aprsSerialOpenOptions('/dev/cu.radio', 9600)).toMatchObject({
      dtr: false,
      rts: false,
    });
  });

  it('applies only one declared line', () => {
    const profile = monitorProfileWithLines('asserted');

    expect(profile).toMatchObject({ dtr: true });
    expect(profile?.rts).toBeUndefined();
    expect(aprsHostSerialOpenOptions('/dev/cu.radio', 9600, 'none', { dtr: profile?.dtr, rts: profile?.rts })).toMatchObject({
      dtr: true,
      rts: false,
    });
  });

  it('rejects invalid aprs line fields instead of the bare-driver fallback', () => {
    expect(monitorProfileWithLines('asserted', 'bogus')).toBeUndefined();
    expect(aprsReceiveProfile({
      model: 'kenwood-th-d74',
      config: {
        capabilities: { aprsReceive: true },
        aprs: {
          mode: 'monitor',
          baudRate: 9600,
          baudRates: [9600],
          dtr: 'low',
          rts: 'asserted',
        },
      },
    })).toMatchObject({ dtr: false, rts: true });
  });
});
