import { describe, expect, it } from 'vitest';
import { createStationLogQso } from '../../app/utils/station-log-db.ts';
import { duplicateStationLogQsoInput } from '../../app/utils/station-log-duplicate.ts';

describe('station-log-duplicate', () => {
  it('clears QSL and QRZ upload fields while keeping other ADIF extras', () => {
    const source = createStationLogQso({
      startedAt: 1_000,
      endedAt: 2_000,
      theirCallsign: 'W1AW',
      mode: 'FM',
      qslSent: true,
      qslReceived: true,
      adifExtra: {
        DXCC: '291',
        QRZCOM_QSO_UPLOAD_STATUS: 'Y',
        QRZCOM_QSO_UPLOAD_DATE: '2024-01-01',
      },
    });

    const next = duplicateStationLogQsoInput(source, 9_000);

    expect(next.startedAt).toBe(9_000);
    expect(next.endedAt).toBeUndefined();
    expect(next.qslSent).toBe(false);
    expect(next.qslReceived).toBe(false);
    expect(next.adifExtra).toEqual({ DXCC: '291' });
  });
});
