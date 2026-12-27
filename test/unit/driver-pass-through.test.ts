import { readFileSync } from 'node:fs';
import { computed, effectScope, ref } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compileDriverDraft } from '../../app/utils/driver-compile.ts';
import { importDriverModule } from '../../app/utils/driver-import.ts';
import {
  coerceDriverDraft,
  createDriverDraft,
  DRIVER_EDITOR_OWNED_KEYS,
  exampleDriverDraft,
  type DriverDraft,
} from '../../app/utils/driver-draft.ts';

const tmD710Fixture = JSON.parse(
  readFileSync(new URL('../fixtures/kenwood/tm-d710a-driver-config.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;

const UNOWNED_TM = [
  '$schema',
  'minApiVersion',
  'readMessage',
  'writeMessage',
  'bands',
  'cat',
  'metadata',
  'aprs',
] as const;

function reload(draft: DriverDraft): DriverDraft {
  return coerceDriverDraft(JSON.parse(JSON.stringify({ version: 1, draft })));
}

function importDraft(module: unknown): DriverDraft {
  const result = importDriverModule(module);

  if (result.error || !result.draft) {
    throw new Error(result.error ?? 'import produced no draft');
  }

  return result.draft;
}

function roundTrip(module: Record<string, unknown>) {
  const draft = reload(importDraft(module));
  const compiled = compileDriverDraft(draft);

  return { draft, compiled, document: compiled.document };
}

describe('driver pass-through (#402)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('round-trips TM-D710A with unowned keys, aprsReceive, settings $ref, memoryMap, and codec', () => {
    const importResult = importDriverModule(tmD710Fixture);

    expect(importResult.warnings).toEqual([]);

    const { document, compiled } = roundTrip(tmD710Fixture);

    for (const key of UNOWNED_TM) {
      expect(document[key]).toEqual(tmD710Fixture[key]);
    }

    const extraKeys = Object.keys(document).filter(
      (key) => !(DRIVER_EDITOR_OWNED_KEYS as readonly string[]).includes(key),
    );
    expect(extraKeys).toEqual([...UNOWNED_TM]);

    expect(document.capabilities).toEqual(tmD710Fixture.capabilities);
    expect(document.settingsSchema).toEqual(tmD710Fixture.settingsSchema);
    expect(document.memoryMap).toEqual(tmD710Fixture.memoryMap);
    expect(document.codec).toEqual(tmD710Fixture.codec);
    expect(JSON.parse(compiled.json)).toEqual(document);
  });

  it('keeps capture and aprsReceive on a TH-D74-shaped module', () => {
    const module = {
      ...structuredClone(tmD710Fixture),
      id: {
        model: 'kenwood-th-d74',
        name: 'Kenwood TH-D74',
        manufacturer: 'Kenwood',
      },
      capture: { mode: 'menu', sections: ['radio'] },
    };

    const { document } = roundTrip(module);

    expect(document.capture).toEqual({ mode: 'menu', sections: ['radio'] });
    expect((document.capabilities as Record<string, unknown>).aprsReceive).toBe(true);
  });

  it('keeps an unknown future top-level key', () => {
    const module = {
      ...structuredClone(tmD710Fixture),
      xFutureBlock: { a: [1, { b: null }] },
    };

    const { document } = roundTrip(module);

    expect(document.xFutureBlock).toEqual({ a: [1, { b: null }] });
  });

  it('owned form edits win; stored passThrough cannot override owned keys', () => {
    const draft = reload(importDraft(tmD710Fixture));
    draft.description = 'Edited';
    draft.version = '2.0.0';
    draft.baudRate = '19200';
    draft.liveControl = false;

    const compiled = compileDriverDraft(draft);
    expect(compiled.document.description).toBe('Edited');
    expect(compiled.document.version).toBe('2.0.0');
    expect(compiled.document.serialConfig.baudRate).toBe(19200);
    expect((compiled.document.capabilities as { liveControl: boolean }).liveControl).toBe(false);

    const coerced = coerceDriverDraft({
      version: 1,
      draft: {
        ...draft,
        passThrough: {
          topLevel: {
            description: 'Hacked',
            readMemory: [],
            memoryMap: { $ref: 'x.json' },
            keep: 1,
          },
          capabilities: { liveControl: true, aprsReceive: true },
        },
      },
    });

    expect(coerced.passThrough?.topLevel).toEqual({ keep: 1 });
    expect(coerced.passThrough?.capabilities).toEqual({ aprsReceive: true });

    const fromCoerced = compileDriverDraft(coerced);
    expect(fromCoerced.document.description).toBe('Edited');
    expect(fromCoerced.document.readMemory.length).toBeGreaterThan(0);
    expect((fromCoerced.document.capabilities as { liveControl: boolean }).liveControl).toBe(false);
    expect(fromCoerced.document.memoryMap).toEqual(tmD710Fixture.memoryMap);
    expect(fromCoerced.document.memoryMap).not.toEqual({ $ref: 'x.json' });

    coerced.memoryMapPath = '';
    expect(compileDriverDraft(coerced).document.memoryMap).toBeUndefined();

    const unfiltered = compileDriverDraft({
      ...draft,
      passThrough: {
        topLevel: {
          description: 'Hacked',
          readMemory: [],
          memoryMap: { $ref: 'x.json' },
          keep: 1,
        },
        capabilities: { liveControl: true, aprsReceive: true },
      },
    });
    expect(unfiltered.document.description).toBe('Edited');
    expect(unfiltered.document.readMemory.length).toBeGreaterThan(0);
    expect((unfiltered.document.capabilities as { liveControl: boolean }).liveControl).toBe(false);
    expect(unfiltered.document.memoryMap).toEqual(tmD710Fixture.memoryMap);
    expect(unfiltered.document.memoryMap).not.toEqual({ $ref: 'x.json' });
  });

  it('strips __proto__, constructor, and prototype from imported and stored bags', () => {
    const module = JSON.parse(
      '{"__proto__":{"polluted":true},"constructor":{"x":1},"prototype":{"y":2},"keep":1,' +
        '"capabilities":{"memoryRead":true,"aprsReceive":true,"__proto__":{"polluted":true},"constructor":1}}',
    ) as Record<string, unknown>;

    const draft = importDraft(module);

    expect(Object.keys(draft.passThrough?.topLevel ?? {})).toEqual(['keep']);
    expect(Object.keys(draft.passThrough?.capabilities ?? {})).toEqual(['aprsReceive']);

    const stored = JSON.parse(
      '{"version":1,"draft":{"passThrough":{"topLevel":{"__proto__":{"polluted":true},"constructor":1,"keep":2},"capabilities":{"__proto__":{"polluted":true},"prototype":1,"aprsReceive":true}}}}',
    ) as unknown;
    const coerced = coerceDriverDraft(stored);

    expect(Object.keys(coerced.passThrough?.topLevel ?? {})).toEqual(['keep']);
    expect(Object.keys(coerced.passThrough?.capabilities ?? {})).toEqual(['aprsReceive']);

    const document = compileDriverDraft(coerced).document;

    expect(Object.prototype.hasOwnProperty.call(document, '__proto__')).toBe(false);
    expect(Object.getPrototypeOf(document)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(document.capabilities)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('reload keeps passThrough; compiled output mutations do not affect the draft', () => {
    const draft = reload(importDraft(tmD710Fixture));
    const twice = reload(draft);
    expect(twice.passThrough).toEqual(draft.passThrough);

    const first = compileDriverDraft(twice);
    const cat = first.document.cat as Record<string, unknown>;
    cat.vfoCount = 99;
    const bands = first.document.bands as unknown[];
    bands.push('extra');
    (first.document.capabilities as Record<string, unknown>).aprsReceive = false;

    expect(twice.passThrough?.topLevel.cat).toEqual(tmD710Fixture.cat);
    expect(twice.passThrough?.topLevel.bands).toEqual(tmD710Fixture.bands);
    expect(twice.passThrough?.capabilities.aprsReceive).toBe(true);

    const again = compileDriverDraft(twice);
    expect(again.document.cat).toEqual(tmD710Fixture.cat);
    expect(again.document.bands).toEqual(tmD710Fixture.bands);
    expect((again.document.capabilities as Record<string, unknown>).aprsReceive).toBe(true);
  });

  it('blank and example drafts have no passThrough; replaceDraft clears an imported bag', async () => {
    expect('passThrough' in createDriverDraft()).toBe(false);
    expect('passThrough' in exampleDriverDraft()).toBe(false);

    const exampleDoc = compileDriverDraft(exampleDriverDraft()).document;
    expect(Object.keys(exampleDoc)).toEqual([
      'id',
      'version',
      'description',
      'capabilities',
      'serialConfig',
      'memoryConfig',
      'readMemory',
      'writeMemory',
    ]);
    expect(Object.keys(exampleDoc.capabilities as object)).toEqual([
      'memoryRead',
      'memoryWrite',
      'channelProgramming',
      'settingsProgramming',
      'liveControl',
    ]);

    const storage = new Map<string, string>();
    const stateStore = new Map<string, ReturnType<typeof ref>>();

    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    });

    vi.stubGlobal('useState', <T>(key: string, init: () => T) => {
      if (!stateStore.has(key)) {
        stateStore.set(key, ref(init()));
      }

      return stateStore.get(key) as ReturnType<typeof ref<T>>;
    });

    vi.stubGlobal('computed', computed);

    vi.resetModules();
    const { useDriverDraft } = await import('~/composables/useDriverDraft');

    const scope = effectScope();

    await scope.run(async () => {
      const { draft, compiled, replaceDraft, patch } = useDriverDraft();

      replaceDraft(importDraft(tmD710Fixture));
      expect(draft.value.passThrough).toBeDefined();

      patch({ description: 'still has bag' });
      expect(draft.value.passThrough?.topLevel.aprs).toEqual(tmD710Fixture.aprs);

      replaceDraft(createDriverDraft());
      expect(draft.value.passThrough).toBeUndefined();

      for (const key of UNOWNED_TM) {
        expect(compiled.value.document[key]).toBeUndefined();
      }
      expect((compiled.value.document.capabilities as Record<string, unknown>).aprsReceive).toBeUndefined();

      const stored = storage.get('ham-radio-driver-draft') ?? '';
      expect(stored).not.toContain('"aprs"');
    });

    scope.stop();
  });

  it('cleared memoryMapPath drops memoryMap but keeps imported codec and unowned keys', () => {
    const draft = reload(importDraft(tmD710Fixture));
    draft.memoryMapPath = '';

    const compiled = compileDriverDraft(draft);
    expect(compiled.document.memoryMap).toBeUndefined();
    expect(compiled.document.codec).toEqual({ type: 'memoryMap' });

    for (const key of UNOWNED_TM) {
      expect(compiled.document[key]).toEqual(tmD710Fixture[key]);
    }

    const withPath = compileDriverDraft(
      reload(
        importDraft({
          ...structuredClone(tmD710Fixture),
          codec: { type: 'custom', x: 1 },
        }),
      ),
    );
    expect(withPath.document.codec).toEqual({ type: 'memoryMap' });
  });

  it('UV-5R import without aprsReceive does not gain aprsReceive', () => {
    const example = compileDriverDraft(exampleDriverDraft()).document;
    const module = {
      id: { manufacturer: 'Baofeng', model: 'baofeng-uv5r', name: 'Baofeng UV-5R' },
      version: '1.0.0',
      description: 'UV-5R',
      capabilities: {
        memoryRead: true,
        memoryWrite: true,
        channelProgramming: true,
        settingsProgramming: false,
        liveControl: false,
      },
      serialConfig: example.serialConfig,
      memoryConfig: example.memoryConfig,
      readMemory: example.readMemory,
      writeMemory: example.writeMemory,
      settingsSchema: {
        model: 'baofeng-uv5r',
        settingsSchema: { type: 'object', additionalProperties: true },
        channelSchema: { $ref: 'channel-schema.json' },
      },
    };

    const draft = importDraft(module);
    expect(draft.passThrough).toBeUndefined();
    expect(draft.channelSchemaPath).toBe('channel-schema.json');

    const compiled = compileDriverDraft(draft);
    const caps = compiled.document.capabilities as Record<string, unknown>;

    expect(caps.aprsReceive).toBeUndefined();
    expect(Object.keys(caps)).toEqual([
      'memoryRead',
      'memoryWrite',
      'channelProgramming',
      'settingsProgramming',
      'liveControl',
    ]);
    expect(compiled.document.settingsSchema).toEqual({
      model: 'baofeng-uv5r',
      settingsSchema: { type: 'object', additionalProperties: true },
      channelSchema: { $ref: 'channel-schema.json' },
    });
  });
});