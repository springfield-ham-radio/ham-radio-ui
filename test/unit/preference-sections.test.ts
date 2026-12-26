import { describe, expect, it } from 'vitest';
import {
  PREFERENCE_SECTION_IDS,
  resolvePreferenceSection,
} from '../../app/utils/preference-sections.ts';

describe('preference sections', () => {
  it('orders panels by task', () => {
    expect([...PREFERENCE_SECTION_IDS]).toEqual([
      'appearance',
      'updates',
      'licenses',
      'radios',
      'drivers',
      'stations',
      'channels',
      'backups',
      'serial',
      'aprs',
      'callsign-lookups',
      'developer',
    ]);
  });

  it('maps legacy query aliases', () => {
    expect(resolvePreferenceSection('antennas')).toBe('stations');
    expect(resolvePreferenceSection('sniffer')).toBe('developer');
  });

  it('passes through known section ids', () => {
    expect(resolvePreferenceSection('developer')).toBe('developer');
    expect(resolvePreferenceSection('stations')).toBe('stations');
  });

  it('defaults unknown query values to appearance', () => {
    expect(resolvePreferenceSection(undefined)).toBe('appearance');
    expect(resolvePreferenceSection(null)).toBe('appearance');
    expect(resolvePreferenceSection('')).toBe('appearance');
    expect(resolvePreferenceSection('not-a-panel')).toBe('appearance');
  });
});
