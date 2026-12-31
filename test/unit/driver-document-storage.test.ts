// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { compileDriverDraft } from '../../app/utils/driver-compile.ts';
import { DRIVER_DRAFT_STORAGE_KEY, exampleDriverDraft } from '../../app/utils/driver-draft.ts';
import { readStoredDriverEditor, writeStoredDriverEditor } from '../../app/utils/driver-document-state.ts';

describe('driver document storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('round-trips version 2 with document metadata', () => {
    const draft = exampleDriverDraft();
    const document = {
      origin: 'file' as const,
      filePath: '/tmp/uv5r.json',
      fileName: 'uv5r.json',
      savedSnapshot: compileDriverDraft(draft).json,
    };

    writeStoredDriverEditor({ draft, document });
    const stored = readStoredDriverEditor();

    expect(stored.document).toEqual(document);
    expect(stored.draft.model).toBe(draft.model);
  });

  it('loads version 1 storage as stored origin and clean snapshot', () => {
    const draft = exampleDriverDraft();
    localStorage.setItem(DRIVER_DRAFT_STORAGE_KEY, JSON.stringify({ version: 1, draft }));

    const stored = readStoredDriverEditor();
    expect(stored.document.origin).toBe('stored');
    expect(stored.document.savedSnapshot).toBe(compileDriverDraft(stored.draft).json);
  });

  it('loads bare drafts like version 1', () => {
    const draft = exampleDriverDraft();
    localStorage.setItem(DRIVER_DRAFT_STORAGE_KEY, JSON.stringify(draft));

    const stored = readStoredDriverEditor();
    expect(stored.document.origin).toBe('stored');
  });

  it('treats a version 2 record without savedSnapshot as dirty', () => {
    const draft = exampleDriverDraft();
    localStorage.setItem(
      DRIVER_DRAFT_STORAGE_KEY,
      JSON.stringify({ version: 2, draft, document: { origin: 'file', fileName: 'x.json' } }),
    );

    expect(readStoredDriverEditor().document.savedSnapshot).toBeUndefined();
  });

  it('starts a clean blank new driver on first launch and when storage is corrupt', () => {
    const blank = readStoredDriverEditor();
    expect(blank.document).toEqual({ origin: 'new', savedSnapshot: compileDriverDraft(blank.draft).json });

    localStorage.setItem(DRIVER_DRAFT_STORAGE_KEY, '{not json');
    const corrupt = readStoredDriverEditor();
    expect(corrupt.document).toEqual({ origin: 'new', savedSnapshot: compileDriverDraft(corrupt.draft).json });
    expect(corrupt.draft.model).toBe('');
  });

  it('loads a version 2 record with an unknown origin as a clean stored draft', () => {
    localStorage.setItem(
      DRIVER_DRAFT_STORAGE_KEY,
      JSON.stringify({ version: 2, draft: exampleDriverDraft(), document: { origin: 'bogus' } }),
    );

    const stored = readStoredDriverEditor();
    expect(stored.document).toEqual({ origin: 'stored', savedSnapshot: compileDriverDraft(stored.draft).json });
  });
});
