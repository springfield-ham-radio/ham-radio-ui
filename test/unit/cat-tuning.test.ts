import { describe, expect, it } from 'vitest';
import {
  CAT_POLL_INTERVAL_MS,
  catSubbarStatus,
  catVfoChannelSummary,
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
    expect(catSubbarStatus({ connected: true, controlSummary: 'VFO A · 146.520 MHz · FM' })).toContain('VFO A');
    expect(
      catVfoChannelSummary({ band: 0, label: 'A', frequencyHz: 146_520_000, mode: 'FM' }),
    ).toContain('146.520');
    expect(sMeterSegmentTone(10, 10)).toBe('on-warning');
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
