// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCallsignLookupEngine } from '../../app/utils/callsign-lookup.ts';
import * as callsignNamesDb from '../../app/utils/callsign-names-db.ts';
import { resetCallsignNamesMemoryStore } from '../../app/utils/callsign-names-db.ts';
import {
  CALLSIGN_NAMES_ENABLED_KEY,
  CALLSIGN_NAMES_HAMQTH_KEY,
  CALLSIGN_NAMES_MAP_LABELS_KEY,
} from '../../app/utils/callsign-names-settings.ts';

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
}));

vi.mock('../../app/utils/callook.ts', () => ({
  fetchCallookLicense: vi.fn(),
}));

vi.mock('../../app/utils/radio-memory-file-io.ts', () => ({
  isTauriRuntime: () => false,
}));

describe('callsign-lookup engine', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = localStorage;
    storage.clear();
    resetCallsignNamesMemoryStore();
    vi.clearAllMocks();
  });

  afterEach(() => {
    storage.clear();
    resetCallsignNamesMemoryStore();
  });

  function enableLookup(extra: Record<string, string> = {}): void {
    storage.setItem(CALLSIGN_NAMES_ENABLED_KEY, 'true');
    storage.setItem(CALLSIGN_NAMES_MAP_LABELS_KEY, extra.mapLabels ?? 'false');
    storage.setItem(CALLSIGN_NAMES_HAMQTH_KEY, extra.hamqth ?? 'false');
  }

  it('routes US calls to callook and skips non-US without HamQTH', async () => {
    const { fetchCallookLicense } = await import('../../app/utils/callook.ts');

    vi.mocked(fetchCallookLicense).mockResolvedValue({
      status: 'VALID',
      name: 'Bryan',
      type: 'INDIVIDUAL',
    });

    enableLookup();
    const engine = createCallsignLookupEngine(storage);

    engine.requestVisible(['W5ABC', 'VE3ABC']);
    await vi.waitFor(() => expect(engine.entryFor('W5ABC')?.name).toBe('Bryan'));

    expect(fetchCallookLicense).toHaveBeenCalledWith('W5ABC');
    expect(fetchCallookLicense).not.toHaveBeenCalledWith('VE3ABC');
    expect(engine.entryFor('VE3ABC')).toBeUndefined();
  });

  it('dedupes overlapping requestVisible while readCallsignNames is in flight', async () => {
    const { fetchCallookLicense } = await import('../../app/utils/callook.ts');

    let releaseRead!: () => void;

    const readGate = new Promise<Map<string, callsignNamesDb.CallsignNameRow>>((resolve) => {
      releaseRead = () => resolve(new Map());
    });

    const readSpy = vi.spyOn(callsignNamesDb, 'readCallsignNames').mockImplementation(() => readGate);

    vi.mocked(fetchCallookLicense).mockResolvedValue({
      status: 'VALID',
      name: 'OPERATOR',
      type: 'INDIVIDUAL',
    });

    enableLookup();
    const engine = createCallsignLookupEngine(storage);

    engine.requestVisible(['KI5YIT']);
    engine.requestVisible(['KI5YIT']);

    expect(readSpy).toHaveBeenCalledTimes(1);
    expect(readSpy).toHaveBeenCalledWith(['KI5YIT']);

    releaseRead();
    await vi.waitFor(() => expect(engine.entryFor('KI5YIT')?.name).toBe('Operator'));

    expect(fetchCallookLicense).toHaveBeenCalledTimes(1);
    expect(fetchCallookLicense).toHaveBeenCalledWith('KI5YIT');

    readSpy.mockRestore();
  });

  it('dedupes concurrent requestVisible calls for the same normalized callsign', async () => {
    const { fetchCallookLicense } = await import('../../app/utils/callook.ts');

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = () => resolve();
    });

    vi.mocked(fetchCallookLicense).mockImplementation(async () => {
      await gate;
      return { status: 'VALID', name: 'OPERATOR', type: 'INDIVIDUAL' };
    });

    enableLookup();
    const engine = createCallsignLookupEngine(storage);

    engine.requestVisible(['KI5YIT']);
    engine.requestVisible(['KI5YIT']);
    engine.requestVisible(['N0PFE-3', 'WA5TRO', 'N5MNW']);
    engine.requestVisible(['N0PFE', 'WA5TRO', 'N5MNW']);

    release();
    await vi.waitFor(() => expect(engine.entryFor('KI5YIT')?.name).toBe('Operator'));

    expect(fetchCallookLicense).toHaveBeenCalledTimes(4);
    expect(fetchCallookLicense).toHaveBeenCalledWith('KI5YIT');
    expect(fetchCallookLicense).toHaveBeenCalledWith('N0PFE');
    expect(fetchCallookLicense).toHaveBeenCalledWith('WA5TRO');
    expect(fetchCallookLicense).toHaveBeenCalledWith('N5MNW');
  });

  it('backs off after repeated callook failures', async () => {
    const { fetchCallookLicense } = await import('../../app/utils/callook.ts');

    vi.mocked(fetchCallookLicense).mockRejectedValue(new Error('network'));

    enableLookup();
    const engine = createCallsignLookupEngine(storage);

    for (let index = 0; index < 4; index += 1) {
      engine.requestVisible(['N0CALL']);
      await new Promise((resolve) => window.setTimeout(resolve, 400));
    }

    expect(fetchCallookLicense.mock.calls.length).toBeLessThanOrEqual(3);
  });
});