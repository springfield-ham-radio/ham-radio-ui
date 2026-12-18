import { describe, expect, it } from 'vitest';
import {
  parseWriteVerifyPreference,
  RADIO_WRITE_VERIFY_KEY,
} from '../../app/utils/radio-write-verify.ts';

describe('radio write verify preference', () => {
  it('defaults to enabled when unset', () => {
    expect(parseWriteVerifyPreference(null)).toBe(true);
  });

  it('persists disabled and re-enabled values', () => {
    expect(parseWriteVerifyPreference('false')).toBe(false);
    expect(parseWriteVerifyPreference('true')).toBe(true);
    expect(RADIO_WRITE_VERIFY_KEY).toBe('ham-radio-write-verify');
  });

  it('treats any value other than false as enabled', () => {
    expect(parseWriteVerifyPreference('maybe')).toBe(true);
  });
});
