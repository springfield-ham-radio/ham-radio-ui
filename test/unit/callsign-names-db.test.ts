import { beforeEach, describe, expect, it } from 'vitest';
import {
  readCallsignNames,
  resetCallsignNamesMemoryStore,
  writeCallsignName,
} from '../../app/utils/callsign-names-db.ts';

describe('callsign-names-db memory fallback', () => {
  beforeEach(() => {
    resetCallsignNamesMemoryStore();
  });

  it('reads and writes in memory when not in Tauri', async () => {
    const row = {
      callsign: 'W5ABC',
      name: 'Bryan',
      kind: 'person' as const,
      city: 'Austin',
      state: 'TX',
      source: 'callook' as const,
      notFound: false,
      fetchedAt: Date.now(),
    };

    await writeCallsignName(row);
    const map = await readCallsignNames(['W5ABC', 'N0CALL']);

    expect(map.get('W5ABC')).toMatchObject({ name: 'Bryan', source: 'callook' });
    expect(map.has('N0CALL')).toBe(false);
  });
});