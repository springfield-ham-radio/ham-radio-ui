import { computed, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const stateStore = new Map<string, ReturnType<typeof ref>>();

vi.stubGlobal('computed', computed);
vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
  if (!stateStore.has(key)) {
    stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
  }

  return stateStore.get(key)!;
});

describe('useUnsavedMemoryConfirm', () => {
  beforeEach(() => {
    stateStore.clear();
  });

  it('resolves false on cancel and clears pending', async () => {
    const { useUnsavedMemoryConfirm } = await import('../../app/composables/useUnsavedMemoryConfirm.ts');
    const confirm = useUnsavedMemoryConfirm();
    const pending = confirm.pending;

    const answer = confirm.confirmCloseDiscard();
    expect(pending.value?.title).toBe('Close and discard unsaved changes?');

    confirm.cancel();
    await expect(answer).resolves.toBe(false);
    expect(pending.value).toBeUndefined();
  });

  it('resolves true on discard', async () => {
    const { useUnsavedMemoryConfirm } = await import('../../app/composables/useUnsavedMemoryConfirm.ts');
    const confirm = useUnsavedMemoryConfirm();

    const answer = confirm.confirmReplaceUnsaved();
    confirm.discard();
    await expect(answer).resolves.toBe(true);
  });

  it('cancels the previous prompt when a second ask starts', async () => {
    const { useUnsavedMemoryConfirm } = await import('../../app/composables/useUnsavedMemoryConfirm.ts');
    const confirm = useUnsavedMemoryConfirm();

    const first = confirm.confirmCloseDiscard();
    const second = confirm.confirmReplaceUnsaved();
    confirm.discard();

    await expect(Promise.all([first, second])).resolves.toEqual([false, true]);
  });

  it('builds a quit description that names each card', async () => {
    const { useUnsavedMemoryConfirm } = await import('../../app/composables/useUnsavedMemoryConfirm.ts');
    const confirm = useUnsavedMemoryConfirm();

    const answer = confirm.confirmQuitUnsaved({ cardNames: ['UV-5R', 'D710'] });
    expect(confirm.pending.value?.description).toBe('Unsaved memory edits on UV-5R, D710.');

    confirm.discard();
    await expect(answer).resolves.toBe(true);
  });
});
