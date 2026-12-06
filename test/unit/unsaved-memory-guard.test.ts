import { describe, expect, it } from 'vitest';
import { quitUnsavedMemoryDescription, unsavedMemoryCardNames } from '../../app/utils/unsaved-memory-guard.ts';

const dirtyHistory = {
  index: 1,
  cleanIndex: 0,
  labels: ['Read', 'Edit'],
  timeline: [new Uint8Array(1), new Uint8Array(2)],
};

describe('unsaved memory guard helpers', () => {
  it('unsavedMemoryCardNames lists only dirty open cards', () => {
    const isUnsaved = (id: string) => id === 'saved' || id === 'guest' || id === 'orphan';

    expect(
      unsavedMemoryCardNames(
        [
          { id: 'saved', savedRadioId: 'saved' },
          { id: 'guest', guest: { name: 'Guest HT', manufacturer: 'Test', model: 'ht', serialPort: 'p' } },
          { id: 'clean', savedRadioId: 'clean' },
          { id: 'orphan', savedRadioId: 'missing' },
        ],
        [{ id: 'saved', name: 'Base', manufacturer: 'Test', model: 'ht', serialPort: 'p', createdAt: 0, updatedAt: 0 }],
        isUnsaved,
      ),
    ).toEqual(['Base', 'Guest HT', 'Unnamed radio']);
  });

  it('quitUnsavedMemoryDescription lists card names', () => {
    expect(quitUnsavedMemoryDescription([])).toBe('');
    expect(quitUnsavedMemoryDescription(['UV-5R'])).toBe('Unsaved memory edits on UV-5R.');
    expect(quitUnsavedMemoryDescription(['UV-5R', 'D710'])).toBe('Unsaved memory edits on UV-5R, D710.');
  });
});
