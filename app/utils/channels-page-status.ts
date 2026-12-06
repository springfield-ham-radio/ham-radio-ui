export const CHANNELS_PAGE_HELP =
  'Portable channels and imported repeaters. Weather, FRS, and GMRS are built-in groups. Turn them off in Preferences.';

export function channelsPageStatusLine(options: {
  channelCount: number;
  groupCount: number;
  packMetadata?: string;
}): string {
  if (options.packMetadata) {
    return options.packMetadata;
  }

  return `${options.channelCount} channels · ${options.groupCount} groups`;
}
