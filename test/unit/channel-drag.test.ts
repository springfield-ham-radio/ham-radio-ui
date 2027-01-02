// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  channelDragModeFromEvent,
  channelDragMoveModifierPressed,
  channelNumbersForDrag,
  planCrossPaneDropAssignment,
  rowInsertIndexFromPointer,
} from '../../app/utils/channel-drag.ts';
import type { RadioMemoryMap, RadioProgrammedChannel } from '@springfield/ham-radio-api';
import { createProgrammedChannel } from '../../app/utils/channel-edit.ts';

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

function programmed(slot: number): RadioProgrammedChannel {
  return createProgrammedChannel({
    channelNumber: slot,
    source: { name: `Ch ${slot}` },
  });
}

describe('channel drag modifiers', () => {
  it('uses Meta on macOS and Shift elsewhere for move mode', () => {
    expect(channelDragMoveModifierPressed(true, { metaKey: true, shiftKey: false })).toBe(true);
    expect(channelDragMoveModifierPressed(false, { metaKey: false, shiftKey: true })).toBe(true);
    expect(channelDragModeFromEvent(true, { metaKey: true, shiftKey: false })).toBe('move');
    expect(channelDragModeFromEvent(false, { metaKey: false, shiftKey: true })).toBe('move');
    expect(channelDragModeFromEvent(true, { metaKey: false, shiftKey: false })).toBe('copy');
  });
});

describe('channelNumbersForDrag', () => {
  it('drags the selected set when handle row is selected', () => {
    expect(channelNumbersForDrag(2, [1, 2, 3], [1, 2, 3, 4])).toEqual([1, 2, 3]);
  });

  it('drags only the handle row when it is not selected', () => {
    expect(channelNumbersForDrag(4, [1, 2], [1, 2, 3, 4])).toEqual([4]);
  });
});

describe('planCrossPaneDropAssignment', () => {
  it('appends into free slots when insert kind is append', () => {
    const channels = [programmed(0), programmed(2)];
    const result = planCrossPaneDropAssignment(channels, sampleMap, 2, { kind: 'append' });

    expect(result.refused).toBeUndefined();
    expect(result.targetSlots).toEqual([3, 4]);
  });

  it('inserts before a row and shifts occupied slots upward', () => {
    const channels = [programmed(0), programmed(2), programmed(3)];
    const result = planCrossPaneDropAssignment(channels, sampleMap, 1, {
      kind: 'before-row',
      channelNumber: 2,
    });

    expect(result.refused).toBeUndefined();
    expect(result.targetSlots).toEqual([2]);
    expect(result.channelsAfterShift.map((channel) => channel.channelNumber).sort()).toEqual([0, 3, 4]);
  });
});

describe('rowInsertIndexFromPointer', () => {
  it('maps pointer Y to tbody insert index', () => {
    const tbody = document.createElement('tbody');
    const rowA = document.createElement('tr');
    rowA.className = 'channel-row-live';
    rowA.getBoundingClientRect = () => ({
      top: 0,
      bottom: 40,
      left: 0,
      right: 100,
      width: 100,
      height: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const rowB = document.createElement('tr');
    rowB.className = 'channel-row-live';
    rowB.getBoundingClientRect = () => ({
      top: 40,
      bottom: 80,
      left: 0,
      right: 100,
      width: 100,
      height: 40,
      x: 0,
      y: 40,
      toJSON: () => ({}),
    });
    tbody.append(rowA, rowB);

    expect(rowInsertIndexFromPointer(tbody, 10)).toBe(0);
    expect(rowInsertIndexFromPointer(tbody, 50)).toBe(1);
    expect(rowInsertIndexFromPointer(tbody, 90)).toBe(2);
  });
});
