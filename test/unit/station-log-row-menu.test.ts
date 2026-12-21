import { describe, expect, it, vi } from 'vitest';
import { createStationLogQso } from '../../app/utils/station-log-db.ts';
import { stationLogRowMenuItems } from '../../app/utils/station-log-row-menu.ts';

describe('station-log-row-menu', () => {
  it('lists row actions in order with delete in the error group', () => {
    const duplicate = vi.fn();
    const sent = vi.fn();
    const received = vi.fn();
    const copy = vi.fn();
    const remove = vi.fn();
    const qso = createStationLogQso({ startedAt: 1, theirCallsign: 'W1AW', mode: 'FM' });

    const items = stationLogRowMenuItems({
      qso,
      onDuplicate: duplicate,
      onMarkQslSent: sent,
      onMarkQslReceived: received,
      onCopyAdif: copy,
      onDelete: remove,
    });

    expect(items[0]!.map((item) => item.label)).toEqual([
      'Duplicate QSO',
      'Mark QSL Sent',
      'Mark QSL Received',
      'Copy ADIF',
    ]);
    expect(items[1]![0]!.label).toBe('Delete');
    expect(items[1]![0]!.color).toBe('error');

    items[0]![0]!.onSelect?.({} as never);
    items[1]![0]!.onSelect?.({} as never);
    expect(duplicate).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
