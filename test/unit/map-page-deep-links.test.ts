import { describe, expect, it } from 'vitest';
import {
  MAP_PAGE_HIGHLIGHT_QUERY,
  mapPageChannelsDeepLink,
  mapPageLogDeepLink,
  parseMapPageHighlightQuery,
} from '../../app/utils/map-page-deep-links.ts';

describe('map page deep links', () => {
  it('builds channels and log highlight URLs', () => {
    expect(mapPageChannelsDeepLink('42')).toBe(`/channels?${MAP_PAGE_HIGHLIGHT_QUERY}=42`);
    expect(mapPageLogDeepLink('qso-1')).toBe(`/log?${MAP_PAGE_HIGHLIGHT_QUERY}=qso-1`);
  });

  it('parses highlight query values', () => {
    expect(parseMapPageHighlightQuery('  chan-9 ')).toBe('chan-9');
    expect(parseMapPageHighlightQuery('')).toBeUndefined();
    expect(parseMapPageHighlightQuery(undefined)).toBeUndefined();
  });
});