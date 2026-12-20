import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { RadioMemoryMap, RadioProgrammedChannel } from '@springfield/ham-radio-api';
import { createProgrammedChannel } from '../../app/utils/channel-edit.ts';
import {
  channelDropHeaderPillText,
  evaluateChannelDropPaneFeedback,
} from '../../app/utils/channel-drag-feedback.ts';
import { radioCardHasLoadedMemory } from '../../app/utils/radio-card-memory.ts';

const sampleMap: RadioMemoryMap = {
  version: '1.0.0',
  channelBindings: {
    records: 'channels',
    names: 'names',
    nameField: 'name',
    receiveFrequency: 'rxfreq',
    transmitFrequency: 'txfreq',
    receiveTone: 'rxtone',
    transmitTone: 'txtone',
  },
  structs: [
    { id: 'channels', seek: 0, count: 8, stride: 16, fields: [] },
    {
      id: 'names',
      seek: '0x100',
      count: 8,
      stride: 16,
      fields: [{ id: 'name', type: 'u8', value: { kind: 'ascii', length: 7 } }],
    },
  ],
};

describe('radioCardHasLoadedMemory', () => {
  it('is true when memory and activeRadioId are present (not compared to card id string)', () => {
    expect(
      radioCardHasLoadedMemory({ blocks: [] }, { model: 'uv5r', name: 'BaoFeng UV-5R' }),
    ).toBe(true);
    expect(radioCardHasLoadedMemory(undefined, { model: 'uv5r', name: 'BaoFeng UV-5R' })).toBe(false);
    expect(radioCardHasLoadedMemory({ blocks: [] }, undefined)).toBe(false);
  });

  it('lets loaded target cards show drop chrome instead of no-memory scrim', () => {
    const memory = { blocks: [] };
    const activeRadioId = { model: 'uv5r', name: 'BaoFeng UV-5R' };
    const channels: RadioProgrammedChannel[] = [
      createProgrammedChannel({ channelNumber: 0, memoryMap: sampleMap, source: { name: 'A' } }),
    ];

    const feedback = evaluateChannelDropPaneFeedback(
      {
        sourceCardId: 'source',
        targetCardId: 'target',
        mode: 'copy',
        channelCount: 1,
        targetReady: radioCardHasLoadedMemory(memory, activeRadioId),
        targetOnChannelsTab: true,
        targetTransferBusy: false,
        sourceTransferBusy: false,
        freeRegularSlotCount: 4,
        insert: { kind: 'before-row', channelNumber: 1 },
      },
      {
        channelFilterActive: false,
        targetOccupiedSlots: [0],
        targetChannels: channels,
        memoryMap: sampleMap,
      },
    );

    expect(feedback.kind).not.toBe('unavailable');
    expect(feedback.scrimText).not.toBe("⊘ Can't drop — no memory loaded");
    expect(feedback.headerPill).toBe(channelDropHeaderPillText('copy', 1));
  });
});

describe('RadioCard drop memory wiring', () => {
  it('uses radioCardHasLoadedMemory instead of comparing activeRadioId to card id', () => {
    const source = readFileSync(join(process.cwd(), 'app/components/RadioCard.vue'), 'utf8');

    expect(source).toContain('radioCardHasLoadedMemory(memory.value, activeRadioId.value)');
    expect(source).not.toContain('activeRadioId.value === cardId.value');
  });
});
