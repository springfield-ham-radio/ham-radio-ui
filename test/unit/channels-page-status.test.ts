import { describe, expect, it } from 'vitest';
import {
  CHANNELS_PAGE_HELP,
  channelsPageStatusLine,
} from '../../app/utils/channels-page-status.ts';

describe('channels page status', () => {
  it('should format the default status line', () => {
    expect(channelsPageStatusLine({ channelCount: 12, groupCount: 3 })).toBe('12 channels · 3 groups');
  });

  it('should prefer pack metadata when provided', () => {
    expect(
      channelsPageStatusLine({
        channelCount: 12,
        groupCount: 3,
        packMetadata: 'version 2 · updated Jan 2026',
      }),
    ).toBe('version 2 · updated Jan 2026');
  });

  it('should expose stable page help copy', () => {
    expect(CHANNELS_PAGE_HELP).toContain('Portable channels');
  });
});
