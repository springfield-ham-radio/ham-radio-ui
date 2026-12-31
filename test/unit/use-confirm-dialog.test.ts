// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('useConfirmDialog', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('useState', (_key: string, init?: () => unknown) => ref(typeof init === 'function' ? init() : undefined));
  });

  it('resolves the chosen action and cancels overlapping calls', async () => {
    const { useConfirmDialog } = await import('../../app/composables/useConfirmDialog.ts');
    const { confirmDialog, cancel, choose } = useConfirmDialog();

    const first = confirmDialog({
      title: 'First',
      actions: [{ id: 'ok', label: 'OK', color: 'primary' }],
    });
    const second = confirmDialog({
      title: 'Second',
      actions: [{ id: 'yes', label: 'Yes', color: 'primary' }],
    });

    expect(await first).toBe('cancel');
    choose('yes');
    expect(await second).toBe('yes');

    const third = confirmDialog({
      title: 'Third',
      actions: [{ id: 'done', label: 'Done', color: 'primary' }],
    });
    cancel();
    expect(await third).toBe('cancel');
  });
});
