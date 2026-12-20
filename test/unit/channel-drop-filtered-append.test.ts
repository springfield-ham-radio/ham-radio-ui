import { describe, expect, it } from 'vitest';
import type { RadioMemoryMap } from '@springfield/ham-radio-api';
import { createProgrammedChannel } from '../../app/utils/channel-edit.ts';
import { buildCrossPaneDropPlan } from '../../app/utils/channel-cross-pane-drop.ts';
import { channelDropInsertForTarget, planCrossPaneDropAssignment } from '../../app/utils/channel-drag.ts';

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

const portable = [
  {
    name: 'Portable',
    receiveFrequency: 146_520_000,
    transmitFrequency: 146_520_000,
  },
];

describe('channelDropInsertForTarget', () => {
  it('forces append when the target pane channel table is filtered', () => {
    const hoverInsert = { kind: 'before-row' as const, channelNumber: 1 };

    expect(
      channelDropInsertForTarget('target-card', hoverInsert, (cardId) => cardId === 'target-card'),
    ).toEqual({ kind: 'append' });

    expect(channelDropInsertForTarget('target-card', hoverInsert, () => false)).toEqual(hoverInsert);
  });
});

describe('filtered target cross-pane commit', () => {
  it('commits as append slots, not insert-before-row', () => {
    const channels = [
      createProgrammedChannel({ channelNumber: 0, memoryMap: sampleMap, source: { name: 'A' } }),
      createProgrammedChannel({ channelNumber: 2, memoryMap: sampleMap, source: { name: 'B' } }),
    ];

    const insertAtRow = planCrossPaneDropAssignment(channels, sampleMap, 1, {
      kind: 'before-row',
      channelNumber: 1,
    });
    const append = planCrossPaneDropAssignment(channels, sampleMap, 1, { kind: 'append' });

    expect(insertAtRow.targetSlots).toEqual([1]);
    expect(append.targetSlots).toEqual([3]);

    const insert = channelDropInsertForTarget('target', { kind: 'before-row', channelNumber: 1 }, () => true);

    const plan = buildCrossPaneDropPlan(
      portable,
      channels,
      { memoryMap: sampleMap, channelSchema: undefined, bands: undefined },
      { active: false, label: 'Technician', privilege: undefined },
      insert,
      {
        sourceCardId: 'source',
        targetCardId: 'target',
        mode: 'copy',
        channelCount: 1,
        targetReady: true,
        targetOnChannelsTab: true,
        targetTransferBusy: false,
        sourceTransferBusy: false,
        freeRegularSlotCount: 4,
        insert,
      },
    );

    expect('unavailable' in plan).toBe(false);
    if (!('unavailable' in plan)) {
      expect(insert).toEqual({ kind: 'append' });
      expect(plan.targetSlots).toEqual([3]);
    }
  });
});
