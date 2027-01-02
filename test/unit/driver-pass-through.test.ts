import { readFileSync } from 'node:fs';
import { computed, effectScope, ref } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compileDriverDraft } from '../../app/utils/driver-compile.ts';
import { importDriverModule } from '../../app/utils/driver-import.ts';
import {
  coerceDriverDraft,
  createDriverDraft,
  exampleDriverDraft,
  type DriverDraft,
} from '../../app/utils/driver-draft.ts';

const tmD710Fixture = JSON.parse(
  readFileSync(new URL('../fixtures/kenwood/tm-d710a-driver-config.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;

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

  it('round-trips TM-D710A with the same top-level keys as the import', () => {
    const importResult = importDriverModule(tmD710Fixture);

    expect(importResult.warnings).toEqual([]);

    const { document, compiled } = roundTrip(tmD710Fixture);

    expect(Object.keys(document).sort()).toEqual(Object.keys(tmD710Fixture).sort());
    expect(document.minApiVersion).toBe(tmD710Fixture.minApiVersion);
    expect(document.readMessage).toEqual(tmD710Fixture.readMessage);
    expect(document.bands).toEqual(tmD710Fixture.bands);
    expect(document.cat).toEqual(tmD710Fixture.cat);
    expect(document.metadata).toEqual(tmD710Fixture.metadata);
    expect(document.aprs).toEqual(tmD710Fixture.aprs);
    expect((document.capabilities as Record<string, unknown>).aprsReceive).toBe(true);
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

  it('owned form edits win; hand-edited source cannot override owned keys', () => {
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
        source: {
          ...structuredClone(tmD710Fixture),
          description: 'Hacked',
          readMemory: [],
          memoryMap: { $ref: 'x.json' },
          keep: 1,
          capabilities: {
            ...(tmD710Fixture.capabilities as object),
            liveControl: true,
          },
        },
      },
    });

    expect(coerced.source?.keep).toBe(1);

    const fromCoerced = compileDriverDraft(coerced);
    expect(fromCoerced.document.description).toBe('Edited');
    expect(fromCoerced.document.readMemory.length).toBeGreaterThan(0);
    expect((fromCoerced.document.capabilities as { liveControl: boolean }).liveControl).toBe(false);
    expect(fromCoerced.document.memoryMap).toEqual(tmD710Fixture.memoryMap);
    expect(fromCoerced.document.memoryMap).not.toEqual({ $ref: 'x.json' });

    coerced.memoryMapPath = '';
    expect(compileDriverDraft(coerced).document.memoryMap).toBeUndefined();
  });

  it('strips __proto__, constructor, and prototype from imported and stored source', () => {
    const module = JSON.parse(
      '{"__proto__":{"polluted":true},"constructor":{"x":1},"prototype":{"y":2},"keep":1,' +
        '"capabilities":{"memoryRead":true,"aprsReceive":true,"__proto__":{"polluted":true},"constructor":1}}',
    ) as Record<string, unknown>;

    const draft = importDraft(module);

    expect(Object.keys(draft.source ?? {})).toEqual(['keep', 'capabilities']);
    expect(Object.keys((draft.source?.capabilities as Record<string, unknown>) ?? {}).sort()).toEqual([
      'aprsReceive',
      'memoryRead',
    ]);

    const stored = JSON.parse(
      '{"version":1,"draft":{"source":{"__proto__":{"polluted":true},"constructor":1,"keep":2,"capabilities":{"__proto__":{"polluted":true},"prototype":1,"aprsReceive":true}}}}',
    ) as unknown;
    const coerced = coerceDriverDraft(stored);

    expect(Object.keys(coerced.source ?? {})).toEqual(['keep', 'capabilities']);
    expect(Object.keys((coerced.source?.capabilities as Record<string, unknown>) ?? {}).sort()).toEqual([
      'aprsReceive',
    ]);

    const document = compileDriverDraft(coerced).document;

    expect(Object.prototype.hasOwnProperty.call(document, '__proto__')).toBe(false);
    expect(Object.getPrototypeOf(document)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(document.capabilities)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('reload keeps source; compiled output mutations do not affect the draft', () => {
    const draft = reload(importDraft(tmD710Fixture));
    const twice = reload(draft);
    expect(twice.source).toEqual(draft.source);

    const first = compileDriverDraft(twice);
    const cat = first.document.cat as Record<string, unknown>;
    cat.vfoCount = 99;
    const bands = first.document.bands as unknown[];
    bands.push('extra');
    (first.document.capabilities as Record<string, unknown>).aprsReceive = false;

    expect(twice.source?.cat).toEqual(tmD710Fixture.cat);
    expect(twice.source?.bands).toEqual(tmD710Fixture.bands);
    expect((twice.source?.capabilities as Record<string, unknown>).aprsReceive).toBe(true);

    const again = compileDriverDraft(twice);
    expect(again.document.cat).toEqual(tmD710Fixture.cat);
    expect(again.document.bands).toEqual(tmD710Fixture.bands);
    expect((again.document.capabilities as Record<string, unknown>).aprsReceive).toBe(true);
  });

  it('blank and example drafts have no source; replaceDraft clears an imported source', async () => {
    expect('source' in createDriverDraft()).toBe(false);
    expect('source' in exampleDriverDraft()).toBe(false);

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

      replaceDraft(importDraft(tmD710Fixture), { origin: 'file' });
      expect(draft.value.source).toBeDefined();

      patch({ description: 'still has source' });
      expect(draft.value.source?.aprs).toEqual(tmD710Fixture.aprs);

      replaceDraft(createDriverDraft(), { origin: 'new' });
      expect(draft.value.source).toBeUndefined();

      expect(compiled.value.document.aprs).toBeUndefined();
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

    expect(compiled.document.minApiVersion).toEqual(tmD710Fixture.minApiVersion);
    expect(compiled.document.aprs).toEqual(tmD710Fixture.aprs);

    const withPath = compileDriverDraft(
      reload(
        importDraft({
          ...structuredClone(tmD710Fixture),
          codec: { type: 'custom', x: 1 },
        }),
      ),
    );
    expect(withPath.document.codec).toEqual({ type: 'custom', x: 1 });
  });

  it('UV-5R import without aprsReceive keeps the same capability keys', () => {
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
    expect((draft.source?.capabilities as Record<string, unknown> | undefined)?.aprsReceive).toBeUndefined();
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
