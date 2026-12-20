import { describe, expect, it } from 'vitest';
import type { RadioMemoryMap, RadioProgrammedChannel } from '@springfield/ham-radio-api';
import { createProgrammedChannel } from '../../app/utils/channel-edit.ts';
import {
  appendSlotsForCount,
  channelAppendBoxLabel,
  channelDropHeaderPillText,
  channelDropScrimPill,
  channelDropScrimReason,
  channelInsertShiftTag,
  evaluateChannelDropPaneFeedback,
} from '../../app/utils/channel-drag-feedback.ts';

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
    memoryMap: sampleMap,
    source: { name: `Ch ${slot}` },
  });
}

describe('channel drop header pill', () => {
  it('uses singular channel copy when count is 1', () => {
    expect(channelDropHeaderPillText('copy', 1)).toBe('Drop to copy 1 channel');
    expect(channelDropHeaderPillText('move', 2)).toBe('Drop to move 2 channels');
  });
});

describe('insert line tag', () => {
  it('formats insert at and shift suffix', () => {
    expect(channelInsertShiftTag(5)).toBe('Insert at Ch 5 · shifts Ch 5+');
  });
});

describe('append dashed box label', () => {
  it('shows single slot and range labels', () => {
    expect(channelAppendBoxLabel(1, [3])).toBe('+ Append 1 channel at Ch 3');
    expect(channelAppendBoxLabel(2, [3, 4])).toBe('+ Append 2 channels at Ch 3–4');
  });

  it('computes next free regular slots for append', () => {
    expect(appendSlotsForCount([0, 2], sampleMap, 2)).toEqual([3, 4]);
  });
});

describe('unavailable scrim', () => {
  it('uses lowercase scrim reasons in the pill', () => {
    expect(channelDropScrimReason('no-memory')).toBe('no memory loaded');
    expect(channelDropScrimPill('busy')).toBe("⊘ Can't drop — radio busy");
  });
});

describe('evaluateChannelDropPaneFeedback', () => {
  const baseContext = {
    sourceCardId: 'a',
    targetCardId: 'b',
    mode: 'copy' as const,
    channelCount: 1,
    targetReady: true,
    targetOnChannelsTab: true,
    targetTransferBusy: false,
    sourceTransferBusy: false,
    freeRegularSlotCount: 4,
    insert: { kind: 'before-row' as const, channelNumber: 2 },
  };

  it('returns insert-line feedback for row hover on an unfiltered pane', () => {
    const feedback = evaluateChannelDropPaneFeedback(baseContext, {
      channelFilterActive: false,
      targetOccupiedSlots: [0, 2],
      targetChannels: [programmed(0), programmed(2)],
      memoryMap: sampleMap,
    });

    expect(feedback.kind).toBe('insert-line');
    expect(feedback.insertTag).toBe('Insert at Ch 2 · shifts Ch 2+');
    expect(feedback.headerPill).toBe('Drop to copy 1 channel');
  });

  it('returns append-box feedback when the target pane is filtered', () => {
    const feedback = evaluateChannelDropPaneFeedback(
      { ...baseContext, insert: { kind: 'append' } },
      {
        channelFilterActive: true,
        targetOccupiedSlots: [0],
        targetChannels: [programmed(0)],
        memoryMap: sampleMap,
      },
    );

    expect(feedback.kind).toBe('append-box');
    expect(feedback.appendLabel).toBe('+ Append 1 channel at Ch 1');
  });

  it('returns unavailable scrim when the target is on a non-Channels tab', () => {
    const feedback = evaluateChannelDropPaneFeedback(
      { ...baseContext, targetOnChannelsTab: false },
      {
        channelFilterActive: false,
        targetOccupiedSlots: [0],
        targetChannels: [programmed(0)],
        memoryMap: sampleMap,
      },
    );

    expect(feedback.kind).toBe('unavailable');
    expect(feedback.scrimText).toBe("⊘ Can't drop — switch to Channels tab");
  });

  it('returns unavailable scrim when the target card is busy', () => {
    const feedback = evaluateChannelDropPaneFeedback(
      { ...baseContext, targetTransferBusy: true },
      {
        channelFilterActive: false,
        targetOccupiedSlots: [0],
        targetChannels: [programmed(0)],
        memoryMap: sampleMap,
      },
    );

    expect(feedback.kind).toBe('unavailable');
    expect(feedback.scrimText).toBe("⊘ Can't drop — radio busy");
  });

  it('returns unavailable scrim when the target has no memory', () => {
    const feedback = evaluateChannelDropPaneFeedback(
      { ...baseContext, targetReady: false },
      {
        channelFilterActive: false,
        targetOccupiedSlots: [],
        targetChannels: [],
        memoryMap: sampleMap,
      },
    );

    expect(feedback.kind).toBe('unavailable');
    expect(feedback.scrimText).toBe("⊘ Can't drop — no memory loaded");
  });
});
