import { compileDriverDraft, deepEqual } from '~/utils/driver-compile';
import { DRIVER_DRAFT_STORAGE_KEY, coerceDriverDraft, createDriverDraft, type DriverDraft } from '~/utils/driver-draft';

export type DriverOriginKind = 'new' | 'example' | 'file' | 'installed' | 'stored';

export interface DriverDocumentState {
  origin: DriverOriginKind;
  /** Absolute path on desktop. Set for origin `file`, and for any origin after the first Save. */
  filePath?: string;
  /** Display name, e.g. "uv5r.json". */
  fileName?: string;
  /** Compiled export JSON at the last open or successful save. */
  savedSnapshot?: string;
}

export interface StoredDriverEditor {
  draft: DriverDraft;
  document: DriverDocumentState;
}

export interface DriverDocumentHeaderStatus {
  empty: boolean;
  name?: string;
  line?: string;
  chip?: 'unsaved' | 'saved';
}

const ORIGIN_LABELS: Record<Exclude<DriverOriginKind, 'file'>, string> = {
  new: 'New driver',
  example: 'Example',
  installed: 'Installed driver',
  stored: 'Restored draft',
};

/** Semantic compare: key order and spacing are not changes. A missing snapshot is dirty. */
export function driverDocumentDirty(currentJson: string, snapshot: string | undefined): boolean {
  if (snapshot === undefined) {
    return true;
  }

  try {
    return !deepEqual(JSON.parse(currentJson), JSON.parse(snapshot));
  } catch {
    return true;
  }
}

export function driverDocumentStatus(
  draft: DriverDraft,
  document: DriverDocumentState,
  dirty: boolean,
  fileMissing: boolean,
): DriverDocumentHeaderStatus {
  const name = draft.name.trim() || draft.model.trim();

  if (!name) {
    return { empty: true };
  }

  const origin =
    document.origin === 'file'
      ? `File ${document.fileName ?? ''}`.trim()
      : ORIGIN_LABELS[document.origin];
  const version = draft.version.trim();
  const line = [version ? `v${version}` : '', origin, fileMissing ? 'File not found' : '']
    .filter(Boolean)
    .join(' · ');
  const chip = dirty ? 'unsaved' : document.filePath && !fileMissing ? 'saved' : undefined;

  return { empty: false, name, line, chip };
}

function editorFor(draft: DriverDraft, origin: DriverOriginKind): StoredDriverEditor {
  return { draft, document: { origin, savedSnapshot: compileDriverDraft(draft).json } };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function coerceDocument(value: unknown): DriverDocumentState | undefined {
  const record = asRecord(value);
  const origin = record?.origin;

  if (origin !== 'file' && (typeof origin !== 'string' || !(origin in ORIGIN_LABELS))) {
    return undefined;
  }

  const text = (key: string) => (typeof record?.[key] === 'string' ? (record[key] as string) : undefined);
  return {
    origin: origin as DriverOriginKind,
    filePath: text('filePath'),
    fileName: text('fileName'),
    savedSnapshot: text('savedSnapshot'),
  };
}

/**
 * Read `{ version: 2, draft, document }`. Version 1 and bare drafts load as a clean `stored` draft;
 * no or corrupt storage is a clean blank `new` draft.
 */
export function readStoredDriverEditor(): StoredDriverEditor {
  const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(DRIVER_DRAFT_STORAGE_KEY);

  if (!raw) {
    return editorFor(createDriverDraft(), 'new');
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return editorFor(createDriverDraft(), 'new');
  }

  const record = asRecord(parsed);

  if (record?.version === 2) {
    const draft = coerceDriverDraft(record.draft);
    const document = coerceDocument(record.document);
    return document ? { draft, document } : editorFor(draft, 'stored');
  }

  return editorFor(coerceDriverDraft(parsed), 'stored');
}

export function writeStoredDriverEditor(editor: StoredDriverEditor): void {
  localStorage.setItem(
    DRIVER_DRAFT_STORAGE_KEY,
    JSON.stringify({ version: 2, draft: editor.draft, document: editor.document }),
  );
}
