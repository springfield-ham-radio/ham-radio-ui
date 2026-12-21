// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { aprsStationSearchShortcut } from '~/utils/aprs-search-shortcut';

describe('aprs-search-shortcut', () => {
  it('focuses search on Cmd/Ctrl+F when overlays are closed', () => {
    const event = new KeyboardEvent('keydown', { key: 'f', metaKey: true, bubbles: true });
    const prevent = vi.spyOn(event, 'preventDefault');

    expect(aprsStationSearchShortcut(event)).toBe(true);
    expect(prevent).toHaveBeenCalled();
  });
});
