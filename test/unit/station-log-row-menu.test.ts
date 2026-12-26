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

  it('offers save looked-up name when the QSO has no saved name', () => {
    const saveName = vi.fn();
    const qso = createStationLogQso({ startedAt: 1, theirCallsign: 'W1AW', mode: 'FM' });

    const items = stationLogRowMenuItems({
      qso,
      lookedUpName: 'Joe Station',
      onSaveLookedUpName: saveName,
      onDuplicate: vi.fn(),
      onMarkQslSent: vi.fn(),
      onMarkQslReceived: vi.fn(),
      onCopyAdif: vi.fn(),
      onDelete: vi.fn(),
    });

    expect(items[0]!.map((item) => item.label)).toEqual([
      'Save looked-up name to contact',
      'Duplicate QSO',
      'Mark QSL Sent',
      'Mark QSL Received',
      'Copy ADIF',
    ]);

    items[0]![0]!.onSelect?.({} as never);
    expect(saveName).toHaveBeenCalledTimes(1);
  });

  it('omits save looked-up name when theirName is already set', () => {
    const qso = createStationLogQso({
      startedAt: 1,
      theirCallsign: 'W1AW',
      mode: 'FM',
      theirName: 'Saved',
    });

    const items = stationLogRowMenuItems({
      qso,
      lookedUpName: 'Joe Station',
      onSaveLookedUpName: vi.fn(),
      onDuplicate: vi.fn(),
      onMarkQslSent: vi.fn(),
      onMarkQslReceived: vi.fn(),
      onCopyAdif: vi.fn(),
      onDelete: vi.fn(),
    });

    expect(items[0]!.map((item) => item.label)[0]).toBe('Duplicate QSO');
  });
});
