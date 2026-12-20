import { describe, expect, it } from 'vitest';
import type { RadioChannel, RadioMemoryMap } from '@springfield/ham-radio-api';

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
    {
      id: 'channels',
      seek: 0,
      count: 8,
      stride: 16,
      fields: [],
    },
    {
      id: 'names',
      seek: '0x100',
      count: 8,
      stride: 16,
      fields: [{ id: 'name', type: 'u8', value: { kind: 'ascii', length: 7 } }],
    },
  ],
};
import {
  acceptedProgrammedFromPlan,
  buildCrossPaneDropPlan,
  sourceNumbersForCommittedCount,
} from '../../app/utils/channel-cross-pane-drop.ts';
const portable: RadioChannel[] = [
  {
    name: 'Portable',
    receiveFrequency: 146_520_000,
    transmitFrequency: 146_520_000,
  },
];

describe('channel cross-pane drop', () => {
  it('marks validation issues for fit dialog', () => {
    const plan = buildCrossPaneDropPlan(
      portable,
      [],
      { memoryMap: sampleMap, channelSchema: undefined, bands: undefined },
      { active: false, label: 'Technician', privilege: undefined },
      { kind: 'append' },
      {
        sourceCardId: 'a',
        targetCardId: 'b',
        mode: 'copy',
        channelCount: 1,
        targetReady: true,
        targetOnChannelsTab: true,
        targetTransferBusy: false,
        sourceTransferBusy: false,
        freeRegularSlotCount: 3,
        insert: { kind: 'append' },
      },
    );

    expect('unavailable' in plan).toBe(false);
    if (!('unavailable' in plan)) {
      expect(plan.targetSlots.length).toBe(1);
    }
  });

  it('limits move source removal to committed count', () => {
    expect(sourceNumbersForCommittedCount([3, 5, 7], 2)).toEqual([3, 5]);
  });

  it('accepts programmed rows from fit plan', () => {
    const built = buildCrossPaneDropPlan(
      portable,
      [],
      { memoryMap: sampleMap, channelSchema: undefined, bands: undefined },
      { active: false, label: 'Technician', privilege: undefined },
      { kind: 'append' },
      {
        sourceCardId: 'a',
        targetCardId: 'b',
        mode: 'copy',
        channelCount: 1,
        targetReady: true,
        targetOnChannelsTab: true,
        targetTransferBusy: false,
        sourceTransferBusy: false,
        freeRegularSlotCount: 3,
        insert: { kind: 'append' },
      },
    );

    if ('unavailable' in built) {
      throw new Error('unexpected unavailable');
    }

    const programmed = acceptedProgrammedFromPlan(built, undefined, 'all');
    expect(programmed).toHaveLength(1);
    expect(programmed[0]!.channelNumber).toBe(0);
  });
});
