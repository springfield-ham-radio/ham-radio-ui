import { readFileSync } from 'node:fs';
import type { Radio } from '@springfield/ham-radio-api';
import { RadioModelId } from '@springfield/ham-radio-api';
import { describe, expect, it } from 'vitest';
import { compileDriverDraft } from '../../app/utils/driver-compile.ts';
import { importDriverModule } from '../../app/utils/driver-import.ts';
import {
  cloneDriverStep,
  coerceDriverDraft,
  createDriverDraft,
  exampleDriverDraft,
  type DriverDraft,
} from '../../app/utils/driver-draft.ts';

const dm32uvFixture = JSON.parse(
  readFileSync(new URL('../fixtures/baofeng/baofeng-dm32uv.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;

const newDraftExpected = readFileSync(
  new URL('../fixtures/driver-editor/new-draft.compiled.json', import.meta.url),
  'utf8',
);
const exampleDraftExpected = readFileSync(
  new URL('../fixtures/driver-editor/example-draft.compiled.json', import.meta.url),
  'utf8',
);

type RegistryModuleExtras = {
  $schema: string;
  minApiVersion: string;
  capabilities: {
    memoryRead: boolean;
    memoryWrite: boolean;
    channelProgramming: boolean;
    settingsProgramming: boolean;
    liveControl: boolean;
  };
  aprs: { profile: string };
  cat: { protocol: string };
  codec: { type: 'memoryMap' };
};

const acmeRoundTripFixture = {
  id: {
    manufacturer: 'Acme',
    model: RadioModelId('acme-test-1'),
    name: 'Acme Test 1',
    family: 'acme-handheld',
  },
  version: '1.0.0',
  description: 'Synthetic round-trip fixture',
  readMessage: { title: 'Read title', body: 'Read body', severity: 'info' as const },
  writeMessage: { title: 'Write title', body: 'Write body', severity: 'warning' as const },
  catMessage: { title: 'CAT title' },
  settingsSchema: {
    model: RadioModelId('acme-test-1'),
    settingsSchema: { type: 'object', additionalProperties: true },
    channelSchema: { $ref: 'channel-schema.json' },
  },
  memoryConfig: {
    chunkSize: 16,
    addressSize: 2,
    addressEndianness: 'big' as const,
    segments: { main: { startAddress: 0, endAddress: 255 } },
    protect: [{ startAddress: 0, endAddress: 15, reason: 'calibration' }],
  },
  serialConfig: {
    baudRate: 9600,
    baudRates: [9600],
    dataBits: 8 as const,
    stopBits: 1 as const,
    parity: 'none' as const,
    rtscts: false,
  },
  readMemory: [
    { send: ['0x50'], expect: ['0x06'], timeout: 1000 },
    { read: { segments: ['main'], send: ['R'], expect: { bytes: 20 } } },
  ],
  writeMemory: [
    { send: ['0x50'], expect: ['0x06'] },
    { write: { segments: ['main'], send: ['W'], expect: ['0x06'] } },
  ],
  onError: { readMemory: [{ send: ['E'] }] },
  memoryMap: { $ref: 'memory-map.json' },
  framing: {
    layout: [{ id: 'payload', type: 'payload' as const }],
  },
  session: { token: { length: 4, value: 'random' as const } },
  firmware: {
    variable: 'fw',
    label: 'Firmware',
    match: { equals: '1' },
  },
  $schema: 'https://example.test/radio-module.schema.json',
  minApiVersion: '18.15.0',
  capabilities: {
    memoryRead: true,
    memoryWrite: true,
    channelProgramming: true,
    settingsProgramming: false,
    liveControl: true,
  },
  aprs: { profile: 'test' },
  cat: { protocol: 'kenwood' },
  codec: { type: 'memoryMap' as const },
} satisfies Required<Radio> & RegistryModuleExtras;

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

function compileJson(draft: DriverDraft): Record<string, unknown> {
  return JSON.parse(compileDriverDraft(draft).json) as Record<string, unknown>;
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }

  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map((key) => [key, sortKeys(record[key])]),
    );
  }

  return value;
}

function loadDm32(): DriverDraft {
  return reload(importDraft(structuredClone(dm32uvFixture)));
}

describe('driver editor round-trip (#402)', () => {
  it('a. DM-32UV import then compile with no edits matches input after key sort', () => {
    const output = compileJson(loadDm32());

    expect(sortKeys(output)).toEqual(sortKeys(dm32uvFixture));

    const settings = output.settingsSchema as Record<string, unknown>;
    const channelSchema = settings.channelSchema as Record<string, unknown>;
    expect(channelSchema.type).toBe('object');
    expect(settings.settingsSchema).toEqual({ type: 'object', properties: {} });

    const readMemory = output.readMemory as Record<string, unknown>[];
    const inputRead = dm32uvFixture.readMemory as Record<string, unknown>[];
    expect(readMemory[1]).toEqual(inputRead[1]);
    expect(readMemory[10]).toEqual(inputRead[10]);

    const serial = output.serialConfig as Record<string, unknown>;
    expect(serial.rtscts).toBe(false);
    expect(serial.baudRates).toBeUndefined();

    const capabilities = output.capabilities as Record<string, unknown>;
    expect(capabilities.liveControl).toBeUndefined();
    expect(Object.keys(output)).toEqual(Object.keys(dm32uvFixture));
  });

  it('b. DM-32UV changes only the default baud rate', () => {
    const draft = loadDm32();
    draft.baudRate = '57600';

    const output = compileJson(draft);
    const expected = structuredClone(dm32uvFixture) as Record<string, unknown>;
    (expected.serialConfig as Record<string, unknown>).baudRate = 57600;

    expect(sortKeys(output)).toEqual(sortKeys(expected));
  });

  it('c. DM-32UV deleting one read step removes only that step', () => {
    const draft = loadDm32();
    draft.readSteps.splice(2, 1);

    const output = compileJson(draft);
    const expected = structuredClone(dm32uvFixture) as Record<string, unknown>;
    expected.readMemory = (dm32uvFixture.readMemory as unknown[]).filter((_, index) => index !== 2);

    expect(output.readMemory).toEqual(expected.readMemory);
    expect(sortKeys({ ...output, readMemory: [] })).toEqual(sortKeys({ ...expected, readMemory: [] }));
  });

  it('d. New and Example drafts match the v4 compiled snapshots byte for byte', () => {
    expect(compileDriverDraft(createDriverDraft()).json + '\n').toBe(newDraftExpected);
    expect(compileDriverDraft(exampleDriverDraft()).json + '\n').toBe(exampleDraftExpected);
  });

  it('e. hand-written all-fields module round-trips with only description edited', () => {
    const input = structuredClone(acmeRoundTripFixture) as Record<string, unknown>;
    const draft = reload(importDraft(input));
    draft.description = 'Edited description only';

    const output = compileJson(draft);

    expect(output.description).toBe('Edited description only');
    expect(Object.keys(output)).toEqual(Object.keys(input));

    for (const key of Object.keys(input)) {
      if (key === 'description') {
        continue;
      }

      expect(output[key]).toEqual(input[key]);
    }
  });

  it('does not leak sourceIndex into compiled JSON', () => {
    const compiled = compileDriverDraft(loadDm32());
    expect(compiled.json).not.toContain('sourceIndex');
  });

  it('treats a duplicated step as a new step', () => {
    const draft = loadDm32();
    const copy = cloneDriverStep(draft.readSteps[0]!);
    draft.readSteps.push(copy);

    const output = compileJson(draft);
    const readMemory = output.readMemory as unknown[];

    expect(readMemory.length).toBe((dm32uvFixture.readMemory as unknown[]).length + 1);
  });

  it('compiles a duplicated step fresh instead of copying source-only keys', () => {
    const draft = loadDm32();
    const sourceStep = (dm32uvFixture.readMemory as Record<string, unknown>[])[1]!;
    draft.readSteps.push(cloneDriverStep(draft.readSteps[1]!));

    const readMemory = compileJson(draft).readMemory as Record<string, unknown>[];

    expect(sourceStep.retry).toBeDefined();
    expect(readMemory[1]).toEqual(sourceStep);
    expect(readMemory.at(-1)?.retry).toBeUndefined();
  });

  it('compiles a step whose kind changed like the editor does', () => {
    const draft = loadDm32();
    draft.readSteps[1]!.kind = 'catRead';
    draft.readSteps[1]!.catSegment = 'mainConfig';

    const output = compileJson(draft);
    const editorOutput = compileJson({ ...draft, source: undefined });

    expect((output.readMemory as unknown[])[1]).toEqual((editorOutput.readMemory as unknown[])[1]);
  });

  it('updates settingsSchema.model in an inline schema when the model id changes', () => {
    const draft = loadDm32();
    draft.model = 'renamed-model';

    const output = compileJson(draft);
    const expected = structuredClone(dm32uvFixture) as Record<string, unknown>;
    (expected.id as Record<string, unknown>).model = 'renamed-model';
    (expected.settingsSchema as Record<string, unknown>).model = 'renamed-model';

    expect(sortKeys(output)).toEqual(sortKeys(expected));
  });

  it('keeps onError keys the editor does not render', () => {
    const input = structuredClone(acmeRoundTripFixture) as Record<string, unknown>;
    input.onError = { ...(input.onError as Record<string, unknown>), note: 'kept' };
    const draft = reload(importDraft(input));
    draft.description = 'Edited';

    expect(compileJson(draft).onError).toEqual(input.onError);
  });

  it('strips __proto__, constructor and prototype at every depth', () => {
    const input = JSON.parse(
      JSON.stringify(acmeRoundTripFixture).replace(
        '"aprs":{',
        '"aprs":{"__proto__":{"polluted":1},"constructor":{"x":1},"nested":{"prototype":{"y":1}},',
      ),
    ) as Record<string, unknown>;
    (input.readMemory as Record<string, unknown>[])[0] = JSON.parse(
      '{"send":["0x50"],"expect":["0x06"],"timeout":1000,"__proto__":{"polluted":1}}',
    ) as Record<string, unknown>;

    const json = compileDriverDraft(reload(importDraft(input))).json;

    expect(json).not.toMatch(/__proto__|"constructor"|"prototype"/);
    expect(JSON.parse(json).aprs).toEqual({ profile: 'test', nested: {} });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('loads an older stored draft without source and compiles it like the editor', () => {
    const { source: _source, ...withoutSource } = importDraft(structuredClone(dm32uvFixture));
    const stored = { version: 1, draft: { ...withoutSource, passThrough: { aprs: { profile: 'old' } } } };

    const draft = coerceDriverDraft(JSON.parse(JSON.stringify(stored)));

    expect(draft?.source).toBeUndefined();
    expect(compileDriverDraft(draft!).json).toBe(compileDriverDraft(withoutSource as DriverDraft).json);
    expect(compileDriverDraft(draft!).json).not.toContain('"aprs"');
  });

  it('clears a step timeout when the user empties it', () => {
    const draft = loadDm32();
    draft.readSteps[1]!.timeout = '';

    const output = compileJson(draft);
    const step = (output.readMemory as Record<string, unknown>[])[1];
    expect(step?.timeout).toBeUndefined();
    expect(step?.retry).toEqual((dm32uvFixture.readMemory as Record<string, unknown>[])[1]?.retry);
  });
});