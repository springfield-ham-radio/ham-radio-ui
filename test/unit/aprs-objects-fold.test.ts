import { describe, expect, it } from 'vitest';
import { decodeAprsMonitorLine } from '~/utils/aprs-decode';
import {
  aprsObjectKey,
  createAprsFoldState,
  foldAprsLine,
  isAprsObjectEntry,
  type AprsStation,
} from '~/utils/aprs-stations';

const LIVE_OBJECT =
  'W5ABC>APRS:;SHELTER  *232000z3016.03N/09744.59W-Warming shelter open';
const MOVE_OBJECT =
  'W5ABC>APRS:;SHELTER  *232005z3017.00N/09745.00W-Moved';
const OTHER_SENDER_OBJECT =
  'K5XYZ>APRS:;SHELTER  *232006z3010.00N/09740.00W-Other shelter';
const KILL_OBJECT =
  'W5ABC>APRS:;SHELTER  _232010z3017.00N/09745.00W-Closed';
const LIVE_ITEM = 'K5XYZ>APRS:)CHECKPT 2!3012.00N/09750.00WrCheckpoint';
const KILL_ITEM = 'K5XYZ>APRS:)CHECKPT 2_3012.00N/09750.00WrClosed';

function foldLine(state: ReturnType<typeof createAprsFoldState>, line: string, at: string): void {
  foldAprsLine(state, line, decodeAprsMonitorLine(line), at);
}

function objectEntry(state: ReturnType<typeof createAprsFoldState>, key: string): AprsStation | undefined {
  return state.stationByCall.get(key);
}

describe('APRS object and item fold', () => {
  it('keys entries as sender>name', () => {
    expect(aprsObjectKey('W5ABC', 'SHELTER')).toBe('W5ABC>SHELTER');
  });

  it('creates a live object entry without reported fields on the sender', () => {
    const state = createAprsFoldState();
    foldLine(state, LIVE_OBJECT, '2026-06-01T12:00:00.000Z');

    const sender = state.stationByCall.get('W5ABC');
    const object = objectEntry(state, 'W5ABC>SHELTER');

    expect(sender?.reportedName).toBeUndefined();
    expect(sender?.reportedPosition).toBeUndefined();
    expect(sender?.position).toBeUndefined();
    expect(sender?.comment).toBeUndefined();
    expect(object).toBeDefined();
    expect(isAprsObjectEntry(object!)).toBe(true);
    expect(object?.object).toEqual({ kind: 'object', name: 'SHELTER', sender: 'W5ABC' });
    expect(object?.callsign).toBe('W5ABC>SHELTER');
    expect(object?.position?.value.label).toContain('30°');
    expect(object?.comment?.value).toContain('Warming shelter');
  });

  it('updates position and comment on move', () => {
    const state = createAprsFoldState();
    foldLine(state, LIVE_OBJECT, '2026-06-01T12:00:00.000Z');
    foldLine(state, MOVE_OBJECT, '2026-06-01T12:05:00.000Z');

    const objects = state.stations.filter((entry) => isAprsObjectEntry(entry));

    expect(objects).toHaveLength(1);
    expect(objects[0]?.comment?.value).toBe('Moved');
    expect(objects[0]?.packetCount).toBe(2);
  });

  it('keeps separate entries per sender for the same name', () => {
    const state = createAprsFoldState();
    foldLine(state, LIVE_OBJECT, '2026-06-01T12:00:00.000Z');
    foldLine(state, OTHER_SENDER_OBJECT, '2026-06-01T12:06:00.000Z');

    expect(objectEntry(state, 'W5ABC>SHELTER')).toBeDefined();
    expect(objectEntry(state, 'K5XYZ>SHELTER')).toBeDefined();
  });

  it('removes only the killed sender object', () => {
    const state = createAprsFoldState();
    foldLine(state, LIVE_OBJECT, '2026-06-01T12:00:00.000Z');
    foldLine(state, OTHER_SENDER_OBJECT, '2026-06-01T12:06:00.000Z');
    const result = foldAprsLine(state, KILL_OBJECT, decodeAprsMonitorLine(KILL_OBJECT), '2026-06-01T12:10:00.000Z');

    expect(objectEntry(state, 'W5ABC>SHELTER')).toBeUndefined();
    expect(objectEntry(state, 'K5XYZ>SHELTER')).toBeDefined();
    expect(result.deletedKeys).toEqual(['W5ABC>SHELTER']);
  });

  it('folds live and killed items', () => {
    const state = createAprsFoldState();
    foldLine(state, LIVE_ITEM, '2026-06-01T13:00:00.000Z');

    const item = objectEntry(state, 'K5XYZ>CHECKPT 2');

    expect(item?.object?.kind).toBe('item');
    expect(item?.position).toBeDefined();

    foldLine(state, KILL_ITEM, '2026-06-01T13:05:00.000Z');
    expect(objectEntry(state, 'K5XYZ>CHECKPT 2')).toBeUndefined();
  });

  it('ignores kill when the object was never seen', () => {
    const state = createAprsFoldState();
    const result = foldAprsLine(state, KILL_OBJECT, decodeAprsMonitorLine(KILL_OBJECT), '2026-06-01T12:00:00.000Z');

    expect(result.deletedKeys).toEqual([]);
    expect(state.stations.some(isAprsObjectEntry)).toBe(false);
  });
});