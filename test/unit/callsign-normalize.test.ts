import { describe, expect, it } from 'vitest';
import { isUsLicenseCall, normalizeLicenseCall } from '../../app/utils/callsign-normalize.ts';

describe('normalizeLicenseCall', () => {
  it('strips SSID suffixes', () => {
    expect(normalizeLicenseCall('W5ABC-9')).toBe('W5ABC');
    expect(normalizeLicenseCall('w5abc-7')).toBe('W5ABC');
  });

  it('uses the sender from object paths', () => {
    expect(normalizeLicenseCall('OBJECT>WB6ZSU')).toBe('WB6ZSU');
  });

  it('chooses the portable suffix call when longer', () => {
    expect(normalizeLicenseCall('VE3/W5ABC')).toBe('W5ABC');
  });

  it('drops portable qualifiers', () => {
    expect(normalizeLicenseCall('W5ABC/P')).toBe('W5ABC');
    expect(normalizeLicenseCall('W5ABC/QRP')).toBe('W5ABC');
  });

  it('rejects tactical calls', () => {
    expect(normalizeLicenseCall('EOC')).toBeUndefined();
  });

  it('accepts AX.25 lengths and punctuation paths', () => {
    expect(normalizeLicenseCall('  w5abc  ')).toBe('W5ABC');
    expect(normalizeLicenseCall('N0CALL-15')).toBe('N0CALL');
    expect(normalizeLicenseCall('W5ABC-16')).toBeUndefined();
    expect(normalizeLicenseCall('K/M0ABC')).toBe('M0ABC');
  });

  it('rejects calls without a trailing letter segment', () => {
    expect(normalizeLicenseCall('1234')).toBeUndefined();
    expect(normalizeLicenseCall('W5')).toBeUndefined();
  });
});

describe('isUsLicenseCall', () => {
  it('recognizes common US calls', () => {
    expect(isUsLicenseCall('W5ABC')).toBe(true);
    expect(isUsLicenseCall('K1ABC')).toBe(true);
    expect(isUsLicenseCall('N0CAL')).toBe(true);
    expect(isUsLicenseCall('VE3ABC')).toBe(false);
  });
});