export const MAP_PAGE_HIGHLIGHT_QUERY = 'highlight';

export function mapPageChannelsDeepLink(channelId: string): string {
  return `/channels?${MAP_PAGE_HIGHLIGHT_QUERY}=${encodeURIComponent(channelId)}`;
}

export function mapPageLogDeepLink(qsoId: string): string {
  return `/log?${MAP_PAGE_HIGHLIGHT_QUERY}=${encodeURIComponent(qsoId)}`;
}

export function parseMapPageHighlightQuery(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : undefined;
}