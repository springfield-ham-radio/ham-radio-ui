// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { compileDriverDraft } from '../../app/utils/driver-compile.ts';
import { DRIVER_DRAFT_STORAGE_KEY, exampleDriverDraft } from '../../app/utils/driver-draft.ts';

describe('useDriverDraft document state', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('useState', (_key: string, init?: () => unknown) => ref(typeof init === 'function' ? init() : undefined));
  });

  it('replaceDraft persists origin and snapshot', async () => {
    const { useDriverDraft } = await import('../../app/composables/useDriverDraft.ts');
    const { draft, document, replaceDraft } = useDriverDraft();
    const next = exampleDriverDraft();

    replaceDraft(next, { origin: 'installed' });

    expect(draft.value.model).toBe(next.model);
    expect(document.value.origin).toBe('installed');
    expect(document.value.savedSnapshot).toBe(compileDriverDraft(next).json);

    const raw = JSON.parse(localStorage.getItem(DRIVER_DRAFT_STORAGE_KEY)!) as { version: number };
    expect(raw.version).toBe(2);
  });

  it('patch makes dirty and markSaved clears it', async () => {
    const { useDriverDraft } = await import('../../app/composables/useDriverDraft.ts');
    const { draft, patch, markSaved, isDirty, replaceDraft } = useDriverDraft();

    replaceDraft(exampleDriverDraft(), { origin: 'example' });
    expect(isDirty()).toBe(false);

    patch({ description: 'changed' });
    expect(isDirty()).toBe(true);

    const json = compileDriverDraft(draft.value).json;
    markSaved('/tmp/a.json', 'a.json', json);
    expect(isDirty()).toBe(false);
  });
});