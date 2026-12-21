import { describe, expect, it } from 'vitest';
import { RadioToneType } from '@springfield/ham-radio-api';
import type { SavedChannel } from '~/utils/saved-channels-db';
import {
  CAT_POLL_INTERVAL_MS,
  catSubbarStatus,
  catVfoChannelHint,
  formatCatFrequencyMHz,
  formatSMeterReadout,
  nudgeFrequencyHz,
  quickTuneChannels,
  readCatTuningStep,
  sMeterSegmentTone,
  writeCatTuningStep,
} from '~/utils/cat-tuning';

describe('cat-tuning', () => {
  it('nudges frequency by step', () => {
    expect(nudgeFrequencyHz(146_520_000, 12_500, 1)).toBe(146_532_500);
    expect(nudgeFrequencyHz(146_520_000, 12_500, -1)).toBe(146_507_500);
  });

  it('persists tuning step per card', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    };

    writeCatTuningStep(storage, 'card-1', 5_000);
    expect(readCatTuningStep(storage, 'card-1')).toBe(5_000);
  });

  it('labels S-meter readout', () => {
    expect(formatSMeterReadout(9, false)).toContain('S9');
    expect(formatSMeterReadout(1, false)).toContain('Squelched');
  });

  it('exports CAT poll interval and subbar copy', () => {
    expect(CAT_POLL_INTERVAL_MS).toBe(1500);
    expect(
      catSubbarStatus({
        connected: true,
        dualBand: true,
        pollIntervalMs: CAT_POLL_INTERVAL_MS,
        controlVfo: { band: 0, label: 'A', frequencyHz: 146_940_000, mode: 'FM' },
      }),
    ).toBe('Dual Band · Poll 1.5s · Active TX: VFO A (146.940 MHz)');
    expect(catSubbarStatus({ connected: true })).toBe('Single Band');
    expect(formatCatFrequencyMHz(146_940_000)).toBe('146.940');
    expect(formatCatFrequencyMHz(146_942_500)).toBe('146.9425');
    expect(sMeterSegmentTone(10, 10)).toBe('on-warning');
  });

  it('describes the saved channel tuned on a VFO', () => {
    const vfo = { band: 0 as const, label: 'A' as const, frequencyHz: 146_940_000, mode: 'FM' };
    const channels = [
      {
        id: 'w5ka',
        name: 'W5KA Buckman',
        receiveFrequency: 146_940_000,
        transmitFrequency: 146_340_000,
        transmitTone: { type: RadioToneType.CTCSS, tone: 885 },
      },
    ] as unknown as SavedChannel[];

    expect(catVfoChannelHint(vfo, channels)).toBe('W5KA Buckman · -0.600 MHz · 88.5 Hz');
    expect(catVfoChannelHint({ ...vfo, frequencyHz: 144_390_000 }, channels)).toBeUndefined();
  });

  it('limits quick-tune channels on the control band', () => {
    const channels = [
      { id: 'a', name: 'A', receiveFrequency: 146_520_000 },
      { id: 'b', name: 'B', receiveFrequency: 146_550_000 },
      { id: 'c', name: 'C', receiveFrequency: 146_580_000 },
    ] as const;

    expect(quickTuneChannels(channels, 146_525_000, 2).map((row) => row.id)).toEqual(['a', 'b']);
  });
});
