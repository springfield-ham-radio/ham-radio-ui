import { describe, expect, it } from 'vitest';
import {
  CHANNELS_PAGE_HELP,
  channelsPageLibraryChannelCount,
  channelsPageStatusLine,
} from '../../app/utils/channels-page-status.ts';

describe('channels page status', () => {
  it('should include built-in channels in the library channel total', () => {
    expect(channelsPageLibraryChannelCount(0, [10, 7, 16])).toBe(33);
    expect(channelsPageLibraryChannelCount(5, [10, 7, 16])).toBe(38);
  });

  it('should format the default status line with singular forms', () => {
    expect(channelsPageStatusLine({ channelCount: 12, groupCount: 3 })).toBe('12 channels · 3 groups');
    expect(channelsPageStatusLine({ channelCount: 1, groupCount: 1 })).toBe('1 channel · 1 group');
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
