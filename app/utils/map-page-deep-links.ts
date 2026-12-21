export const MAP_PAGE_CHANNEL_QUERY = 'channel';
export const MAP_PAGE_QSO_QUERY = 'qso';

export function mapPageChannelsDeepLink(channelId: string): string {
  return `/channels?${MAP_PAGE_CHANNEL_QUERY}=${encodeURIComponent(channelId)}`;
}

export function mapPageLogDeepLink(qsoId: string): string {
  return `/log?${MAP_PAGE_QSO_QUERY}=${encodeURIComponent(qsoId)}`;
}

export function parseMapPageDeepLinkId(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : undefined;
}
