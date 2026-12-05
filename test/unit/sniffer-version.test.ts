import { describe, expect, it } from 'vitest';
import {
  compareSnifferVersions,
  snifferMeetsMinimumVersion,
  snifferVersionTooOldForLocalCapture,
  SNIFFER_MIN_BAUD_FOLLOW_VERSION,
  SNIFFER_MIN_CAPTURE_VERSION,
} from '../../app/utils/sniffer-version.ts';

describe('sniffer version gate', () => {
  it('should compare dotted versions', () => {
    expect(compareSnifferVersions('0.1.1', '0.1.0')).toBeGreaterThan(0);
    expect(compareSnifferVersions('0.1.0', '0.1.1')).toBeLessThan(0);
    expect(compareSnifferVersions('0.2.0', '0.1.9')).toBeGreaterThan(0);
  });

  it('should gate local capture on the minimum version', () => {
    expect(snifferMeetsMinimumVersion('0.1.0', SNIFFER_MIN_CAPTURE_VERSION)).toBe(false);
    expect(snifferMeetsMinimumVersion('0.1.1', SNIFFER_MIN_CAPTURE_VERSION)).toBe(true);
    expect(snifferMeetsMinimumVersion(undefined, SNIFFER_MIN_CAPTURE_VERSION)).toBe(false);
    expect(snifferMeetsMinimumVersion('dev', SNIFFER_MIN_CAPTURE_VERSION)).toBe(false);
    expect(snifferMeetsMinimumVersion('0.1', SNIFFER_MIN_CAPTURE_VERSION)).toBe(false);
  });

  it('should gate baud follow on 0.2.0', () => {
    expect(snifferMeetsMinimumVersion('0.1.1', SNIFFER_MIN_BAUD_FOLLOW_VERSION)).toBe(false);
    expect(snifferMeetsMinimumVersion('0.2.0', SNIFFER_MIN_BAUD_FOLLOW_VERSION)).toBe(true);
  });

  it('should treat missing version as not-too-old for alerts only after health', () => {
    expect(snifferVersionTooOldForLocalCapture(undefined, SNIFFER_MIN_CAPTURE_VERSION)).toBe(false);
    expect(snifferVersionTooOldForLocalCapture('', SNIFFER_MIN_CAPTURE_VERSION)).toBe(false);
    expect(snifferVersionTooOldForLocalCapture('0.1.0', SNIFFER_MIN_CAPTURE_VERSION)).toBe(true);
    expect(snifferVersionTooOldForLocalCapture('dev', SNIFFER_MIN_CAPTURE_VERSION)).toBe(true);
  });
});