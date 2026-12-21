import { describe, expect, it } from 'vitest';
import { createStationLogQso } from '../../app/utils/station-log-db.ts';
import { stationLogQrzBadge, stationLogQslBadge } from '../../app/utils/station-log-badges.ts';

describe('station-log-badges', () => {
  it('maps QRZ upload status to icon and label', () => {
    const synced = stationLogQrzBadge(
      createStationLogQso({
        startedAt: 1,
        theirCallsign: 'K1',
        mode: 'FM',
        adifExtra: { QRZCOM_QSO_UPLOAD_STATUS: 'Y' },
      }),
    );
    expect(synced.label).toBe('Synced');
    expect(synced.icon).toContain('check');

    const modified = stationLogQrzBadge(
      createStationLogQso({
        startedAt: 1,
        theirCallsign: 'K1',
        mode: 'FM',
        adifExtra: { QRZCOM_QSO_UPLOAD_STATUS: 'M' },
      }),
    );
    expect(modified.label).toBe('Mod');
  });

  it('maps QSL card status to icon and label', () => {
    const base = { startedAt: 1, theirCallsign: 'K1', mode: 'FM' };
    expect(stationLogQslBadge(createStationLogQso({ ...base, qslSent: true, qslReceived: true })).label).toBe('Both');
    expect(stationLogQslBadge(createStationLogQso({ ...base, qslSent: true })).label).toBe('Sent');
    expect(stationLogQslBadge(createStationLogQso({ ...base, qslReceived: true })).label).toBe('Rcvd');
    expect(stationLogQslBadge(createStationLogQso(base)).label).toBe('—');
  });
});
