import { describe, expect, it } from 'vitest';
import { compileDriverDraft } from '../../app/utils/driver-compile.ts';
import { createDriverDraft, exampleDriverDraft, type DriverDraft } from '../../app/utils/driver-draft.ts';
import {
  driverDocumentDirty,
  driverDocumentStatus,
} from '../../app/utils/driver-document-state.ts';

describe('driverDocumentDirty', () => {
  it('treats key order differences as clean', () => {
    const a = '{"b":1,"a":2}';
    const b = '{"a":2,"b":1}';
    expect(driverDocumentDirty(a, b)).toBe(false);
  });

  it('detects a value change', () => {
    const snapshot = compileDriverDraft(exampleDriverDraft()).json;
    const draft = exampleDriverDraft();
    draft.baudRate = '19200';
    const current = compileDriverDraft(draft).json;
    expect(driverDocumentDirty(current, snapshot)).toBe(true);
  });

  it('is dirty when the snapshot is missing', () => {
    expect(driverDocumentDirty('{"a":1}', undefined)).toBe(true);
  });

  it('returns to clean after undoing an edit', () => {
    const base = exampleDriverDraft();
    const snapshot = compileDriverDraft(base).json;
    const edited = exampleDriverDraft();
    edited.description = 'changed';
    expect(driverDocumentDirty(compileDriverDraft(edited).json, snapshot)).toBe(true);
    edited.description = base.description;
    expect(driverDocumentDirty(compileDriverDraft(edited).json, snapshot)).toBe(false);
  });

  it('counts a compiled output change as dirty and clean after undo', () => {
    const base = exampleDriverDraft();
    const snapshot = compileDriverDraft(base).json;
    const edited = exampleDriverDraft();
    edited.description = 'Edited for dirty check';
    expect(driverDocumentDirty(compileDriverDraft(edited).json, snapshot)).toBe(true);
    edited.description = base.description;
    expect(driverDocumentDirty(compileDriverDraft(edited).json, snapshot)).toBe(false);
  });
});

describe('driverDocumentStatus', () => {
  const baseDraft = exampleDriverDraft();

  it('describes each origin line and chip state', () => {
    expect(driverDocumentStatus(createDriverDraft(), { origin: 'new', savedSnapshot: '{}' }, false, false)).toMatchObject({
      empty: true,
    });

    expect(
      driverDocumentStatus(baseDraft, { origin: 'installed', savedSnapshot: '{}' }, false, false),
    ).toMatchObject({ line: 'v0.1.0 · Installed driver', chip: undefined });

    expect(
      driverDocumentStatus(
        baseDraft,
        { origin: 'file', filePath: '/x/uv5r.json', fileName: 'uv5r.json', savedSnapshot: '{}' },
        false,
        false,
      ),
    ).toMatchObject({ line: 'v0.1.0 · File uv5r.json', chip: 'saved' });

    expect(driverDocumentStatus(baseDraft, { origin: 'example', savedSnapshot: '{}' }, false, false)).toMatchObject({
      line: 'v0.1.0 · Example',
      chip: undefined,
    });

    expect(driverDocumentStatus(baseDraft, { origin: 'new', savedSnapshot: '{}' }, false, false).empty).toBe(false);

    expect(
      driverDocumentStatus(baseDraft, { origin: 'stored', savedSnapshot: '{}' }, false, false),
    ).toMatchObject({ line: 'v0.1.0 · Restored draft' });

    expect(
      driverDocumentStatus(
        baseDraft,
        { origin: 'file', fileName: 'uv5r.json', savedSnapshot: '{}' },
        false,
        true,
      ).line,
    ).toContain('File not found');

    expect(
      driverDocumentStatus(
        baseDraft,
        { origin: 'file', filePath: '/x/a.json', fileName: 'a.json', savedSnapshot: '{}' },
        true,
        false,
      ).chip,
    ).toBe('unsaved');
  });
});