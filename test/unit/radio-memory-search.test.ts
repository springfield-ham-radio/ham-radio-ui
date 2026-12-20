import { describe, expect, it } from 'vitest';
import { matchesRadioMemorySearch, type RadioMemorySearchRow } from '../../app/utils/radio-memory-search.ts';

const row: RadioMemorySearchRow = {
  channelNumber: 12,
  slotLabel: '12',
  name: 'Calling',
  transmit: '146.5200',
  receive: '146.5200',
  txTone: '100.0 CTCSS',
  rxTone: 'DCS 023R',
  toneType: 'CTCSS',
  band: '2 Meter',
  extras: { power: 'High', mode: 'FM' },
};

describe('matchesRadioMemorySearch', () => {
  it('matches slot number and slot label', () => {
    expect(matchesRadioMemorySearch(row, '12')).toBe(true);
    expect(matchesRadioMemorySearch({ ...row, slotLabel: 'L0', channelNumber: 1000 }, 'l0')).toBe(true);
  });

  it('matches name, TX/RX MHz, band, and tones', () => {
    expect(matchesRadioMemorySearch(row, 'call')).toBe(true);
    expect(matchesRadioMemorySearch(row, '146.52')).toBe(true);
    expect(matchesRadioMemorySearch(row, '2 meter')).toBe(true);
    expect(matchesRadioMemorySearch(row, '100.0')).toBe(true);
    expect(matchesRadioMemorySearch(row, '023r')).toBe(true);
  });

  it('matches memory-map extra fields such as power and mode', () => {
    expect(matchesRadioMemorySearch(row, 'high')).toBe(true);
    expect(matchesRadioMemorySearch(row, 'fm')).toBe(true);
    expect(matchesRadioMemorySearch(row, 'uhf')).toBe(false);
  });

  it('treats a blank query as a match', () => {
    expect(matchesRadioMemorySearch(row, '   ')).toBe(true);
  });
});
