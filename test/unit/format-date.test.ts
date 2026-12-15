import { describe, expect, it } from 'vitest';
import { formatChannelPrintDate } from '~/utils/channel-print';
import { formatChannelPackUpdated } from '~/utils/format-date';

const CHICAGO = 'America/Chicago';

describe('formatChannelPackUpdated', () => {
  it('formats an ISO timestamp as YYYY-MM-DD in the chosen zone', () => {
    expect(formatChannelPackUpdated('2026-10-17T21:00:00.000Z', { zone: 'local', clock: '24h' }, { timeZone: CHICAGO })).toBe(
      '2026-10-17',
    );
  });

  it('uses the same calendar format as printed channel cards', () => {
    const date = new Date('2026-10-17T21:00:00.000Z');
    const settings = { zone: 'utc' as const, clock: '24h' as const };

    expect(formatChannelPackUpdated('2026-10-17T21:00:00.000Z', settings)).toBe(formatChannelPrintDate(date, settings));
  });

  it('leaves an unparseable timestamp unchanged', () => {
    expect(formatChannelPackUpdated('not-a-date', { zone: 'utc', clock: '24h' })).toBe('not-a-date');
  });
});
