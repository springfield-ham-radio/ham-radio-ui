import { formatCount } from '~/utils/format-count';

export const CHANNELS_PAGE_HELP =
  'Portable channels and imported repeaters. Weather, FRS, and GMRS are built-in groups. Turn them off in Preferences.';

export function channelsPageLibraryChannelCount(
  storedLibraryCount: number,
  builtinChannelsPerGroup: readonly number[],
): number {
  return storedLibraryCount + builtinChannelsPerGroup.reduce((total, count) => total + count, 0);
}

export function channelsPageStatusLine(options: {
  channelCount: number;
  groupCount: number;
  packMetadata?: string;
}): string {
  if (options.packMetadata) {
    return options.packMetadata;
  }

  return `${formatCount(options.channelCount, 'channel')} · ${formatCount(options.groupCount, 'group')}`;
}
