import { describe, expect, it } from 'vitest';
import {
  createRadioMemoryHistory,
  radioMemoryUnsavedStepCount,
  recordRadioMemoryEdit,
} from '../../app/utils/radio-memory-history.ts';
import type { RadioProgram } from '@springfield/ham-radio-api';

describe('radioMemoryUnsavedStepCount', () => {
  it('returns steps since the clean index', () => {
  const base = { channels: [{ channelNumber: 1 }], settings: {} } as unknown as RadioProgram;
    const edited = { channels: [{ channelNumber: 1, name: 'A' }], settings: {} } as unknown as RadioProgram;
    let history = createRadioMemoryHistory(base);
    history = recordRadioMemoryEdit(history, edited);

    expect(radioMemoryUnsavedStepCount(history)).toBe(1);
  });
});
