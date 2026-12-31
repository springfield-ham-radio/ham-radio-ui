import { compileDriverDraft, jsonDeepEqual } from '~/utils/driver-compile';
import {
  DRIVER_DRAFT_STORAGE_KEY,
  coerceDriverDraft,
  createDriverDraft,
  type DriverDraft,
} from '~/utils/driver-draft';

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

export function createDriverDocumentState(
  partial: Partial<DriverDocumentState> & Pick<DriverDocumentState, 'origin'>,
): DriverDocumentState {
  return {
    origin: partial.origin,
    filePath: partial.filePath,
    fileName: partial.fileName,
    savedSnapshot: partial.savedSnapshot,
  };
}

export function driverDocumentDirty(currentJson: string, snapshot: string | undefined): boolean {
  if (snapshot === undefined || snapshot.trim().length === 0) {
    return true;
  }

  try {
    return !jsonDeepEqual(JSON.parse(currentJson) as unknown, JSON.parse(snapshot) as unknown);
  } catch {
    return true;
  }
}

export interface DriverDocumentHeaderStatus {
  empty: boolean;
  name?: string;
  line?: string;
  chip: 'unsaved' | 'saved' | undefined;
}

export function driverDocumentStatus(
  draft: DriverDraft,
  document: DriverDocumentState,
  dirty: boolean,
  fileMissing: boolean,
): DriverDocumentHeaderStatus {
  const model = draft.model.trim();
  const name = draft.name.trim() || model;
  const version = draft.version.trim();

  if (!model && !name) {
    return { empty: true, chip: undefined };
  }

  const displayName = name || model;
  let originLabel: string;

  switch (document.origin) {
    case 'installed':
      originLabel = 'Installed driver';
      break;
    case 'file':
      originLabel = document.fileName ? `File ${document.fileName}` : 'File';
      break;
    case 'example':
      originLabel = 'Example';
      break;
    case 'new':
      originLabel = 'New driver';
      break;
    case 'stored':
      originLabel = 'Restored draft';
      break;
    default:
      originLabel = 'New driver';
  }

  let line = version ? `v${version} · ${originLabel}` : originLabel;

  if (fileMissing && document.fileName) {
    line += ' · File not found';
  }

  let chip: DriverDocumentHeaderStatus['chip'];

  if (dirty) {
    chip = 'unsaved';
  } else if (document.filePath) {
    chip = 'saved';
  } else {
    chip = undefined;
  }

  return { empty: false, name: displayName, line, chip };
}

function documentFromStoredDraft(draft: DriverDraft): DriverDocumentState {
  return {
    origin: 'stored',
    savedSnapshot: compileDriverDraft(draft).json,
  };
}

/** Read the in-progress driver and document metadata from localStorage. */
export function readStoredDriverEditor(): StoredDriverEditor {
  if (typeof localStorage === 'undefined') {
    const draft = createDriverDraft();
    return {
      draft,
      document: {
        origin: 'new',
        savedSnapshot: compileDriverDraft(draft).json,
      },
    };
  }

  const raw = localStorage.getItem(DRIVER_DRAFT_STORAGE_KEY);

  if (!raw) {
    const draft = createDriverDraft();
    return {
      draft,
      document: {
        origin: 'new',
        savedSnapshot: compileDriverDraft(draft).json,
      },
    };
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    const record = asStorageRecord(parsed);

    if (!record) {
      const draft = createDriverDraft();
      return { draft, document: documentFromStoredDraft(draft) };
    }

    if (record.version === 2) {
      const draft = coerceDriverDraft(record.draft);
      const document = coerceDocumentState(record.document, draft);
      return { draft, document };
    }

    const draft = coerceDriverDraft(parsed);
    return { draft, document: documentFromStoredDraft(draft) };
  } catch {
    const draft = createDriverDraft();
    return { draft, document: documentFromStoredDraft(draft) };
  }
}

export function writeStoredDriverEditor(editor: StoredDriverEditor): void {
  localStorage.setItem(
    DRIVER_DRAFT_STORAGE_KEY,
    JSON.stringify({
      version: 2,
      draft: editor.draft,
      document: editor.document,
    }),
  );
}

function coerceDocumentState(value: unknown, draft: DriverDraft): DriverDocumentState {
  const record = asStorageRecord(value);

  if (!record || typeof record.origin !== 'string') {
    return documentFromStoredDraft(draft);
  }

  const origin = record.origin as DriverOriginKind;
  const filePath = typeof record.filePath === 'string' ? record.filePath : undefined;
  const fileName = typeof record.fileName === 'string' ? record.fileName : undefined;
  const savedSnapshot =
    typeof record.savedSnapshot === 'string'
      ? record.savedSnapshot
      : record.savedSnapshot === undefined
        ? undefined
        : compileDriverDraft(draft).json;

  return { origin, filePath, fileName, savedSnapshot };
}

function asStorageRecord(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }

  return value as Record<string, unknown>;
}