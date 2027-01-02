import { describe, expect, it } from 'vitest';
import {
  MAP_PAGE_CHANNEL_QUERY,
  MAP_PAGE_QSO_QUERY,
  mapPageChannelsDeepLink,
  mapPageLogDeepLink,
  parseMapPageDeepLinkId,
} from '../../app/utils/map-page-deep-links.ts';

describe('map page deep links', () => {
  it('builds channels and log URLs', () => {
    expect(mapPageChannelsDeepLink('42')).toBe(`/channels?${MAP_PAGE_CHANNEL_QUERY}=42`);
    expect(mapPageLogDeepLink('qso-1')).toBe(`/log?${MAP_PAGE_QSO_QUERY}=qso-1`);
  });

  it('parses deep-link query values', () => {
    expect(parseMapPageDeepLinkId('  chan-9 ')).toBe('chan-9');
    expect(parseMapPageDeepLinkId('')).toBeUndefined();
    expect(parseMapPageDeepLinkId(undefined)).toBeUndefined();
  });
});
