import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  anyCardMemoryUnsaved,
  cardMemoryUnsavedFromSessions,
  guardUnsavedMemoryDiscard,
  quitUnsavedMemoryDescription,
  unsavedMemoryCardNames,
} from '../../app/utils/unsaved-memory-guard.ts';

const dirtyHistory = {
  index: 1,
  cleanIndex: 0,
  labels: ['Read', 'Edit'],
  timeline: [new Uint8Array(1), new Uint8Array(2)],
};

describe('unsaved memory guard helpers', () => {
  it('cardMemoryUnsavedFromSessions follows memory history', () => {
    const sessions = {
      a: { memoryHistory: dirtyHistory },
      b: { memoryHistory: { ...dirtyHistory, cleanIndex: 1 } },
    };

    expect(cardMemoryUnsavedFromSessions(sessions, 'a')).toBe(true);
    expect(cardMemoryUnsavedFromSessions(sessions, 'b')).toBe(false);
    expect(cardMemoryUnsavedFromSessions(sessions, 'missing')).toBe(false);
  });

  it('anyCardMemoryUnsaved is true when any session is dirty', () => {
    expect(anyCardMemoryUnsaved({})).toBe(false);
    expect(anyCardMemoryUnsaved({ a: { memoryHistory: dirtyHistory } })).toBe(true);
  });

  it('unsavedMemoryCardNames lists only dirty open cards', () => {
    const sessions = {
      saved: { memoryHistory: dirtyHistory },
      guest: { memoryHistory: dirtyHistory },
      clean: { memoryHistory: { ...dirtyHistory, cleanIndex: 1 } },
    };

    expect(
      unsavedMemoryCardNames(
        sessions,
        [
          { id: 'saved', savedRadioId: 'saved' },
          { id: 'guest', guest: { name: 'Guest HT', manufacturer: 'Test', model: 'ht', serialPort: 'p' } },
          { id: 'clean', savedRadioId: 'clean' },
        ],
        [{ id: 'saved', name: 'Base', manufacturer: 'Test', model: 'ht', serialPort: 'p', createdAt: 0, updatedAt: 0 }],
      ),
    ).toEqual(['Base', 'Guest HT']);
  });

  it('quitUnsavedMemoryDescription lists card names', () => {
    expect(quitUnsavedMemoryDescription([])).toBe('');
    expect(quitUnsavedMemoryDescription(['UV-5R'])).toBe('Unsaved memory edits on UV-5R.');
    expect(quitUnsavedMemoryDescription(['UV-5R', 'D710'])).toBe('Unsaved memory edits on UV-5R, D710.');
  });

  it('guardUnsavedMemoryDiscard proceeds without a prompt when clean', async () => {
    const proceed = vi.fn();

    await guardUnsavedMemoryDiscard({
      unsaved: false,
      confirm: vi.fn(async () => false),
      proceed,
    });

    expect(proceed).toHaveBeenCalledOnce();
  });

  it('guardUnsavedMemoryDiscard keeps work when confirm is canceled', async () => {
    const proceed = vi.fn();

    await guardUnsavedMemoryDiscard({
      unsaved: true,
      confirm: vi.fn(async () => false),
      proceed,
    });

    expect(proceed).not.toHaveBeenCalled();
  });

  it('RadioBoard closeRadio wires the close discard confirm', () => {
    const boardSource = readFileSync(new URL('../../app/components/RadioBoard.vue', import.meta.url), 'utf8');
    const closeBlock = boardSource.slice(
      boardSource.indexOf('async function closeRadio'),
      boardSource.indexOf('async function closeRadio') + 320,
    );

    expect(closeBlock).toContain('cardMemoryUnsaved(id)');
    expect(closeBlock).toContain('await confirmCloseDiscard()');
  });

  it('guardUnsavedMemoryDiscard proceeds when confirm discards', async () => {
    const proceed = vi.fn();

    await guardUnsavedMemoryDiscard({
      unsaved: true,
      confirm: vi.fn(async () => true),
      proceed,
    });

    expect(proceed).toHaveBeenCalledOnce();
  });
});
