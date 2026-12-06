export const CHANNELS_PAGE_HELP =
  'Portable channels and imported repeaters. Weather, FRS, and GMRS are built-in groups. Turn them off in Preferences.';

function formatCount(count: number, singular: string, plural?: string): string {
  const word = count === 1 ? singular : (plural ?? `${singular}s`);

  return `${count} ${word}`;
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
