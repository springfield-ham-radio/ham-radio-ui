import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import {
  decodeUtf8DelimitedText,
  DELIMITED_LIBRARY_FILE_FILTER,
  prepareDelimitedText,
  UTF16_BOM_ERROR,
  type DelimitedImportIssue,
} from '~/utils/delimited-text';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';

const CSV_FILTER = { name: 'CSV', extensions: ['csv'] as string[] };

const CSV_SAVE_ACCEPT = {
  description: 'CSV',
  accept: { 'text/csv': ['.csv'] },
} as const;

const DELIMITED_ACCEPT = {
  description: DELIMITED_LIBRARY_FILE_FILTER.name,
  accept: {
    'text/csv': ['.csv'],
    'text/tab-separated-values': ['.tab', '.tsv'],
    'text/plain': ['.txt'],
  },
} as const;

/**
 * Prompt for a destination and write channel-library CSV contents.
 */
export async function saveChannelLibraryCsvWithPicker(contents: string): Promise<string | undefined> {
  const defaultPath = 'channel-library.csv';

  if (!isTauriRuntime()) {
    return saveCsvInBrowser(contents, defaultPath);
  }

  const path = await save({
    title: 'Export Channel Library',
    defaultPath,
    filters: [CSV_FILTER],
  });

  if (path == null) {
    return undefined;
  }

  const destination = path.toLowerCase().endsWith('.csv') ? path : `${path}.csv`;
  await invoke('save_text_file', { path: destination, contents });
  return destination;
}

export interface DelimitedFilePayload {
  name?: string;
  text: string;
  bytes: Uint8Array;
}

/**
 * Prompt for a delimited channel-library file and return decoded UTF-8 text.
 */
export async function readChannelLibraryCsvWithPicker(): Promise<DelimitedFilePayload | undefined> {
  return readDelimitedFileWithPicker('Import Channel Library');
}

/**
 * Prompt for a delimited file using a caller-supplied dialog title.
 */
export async function readDelimitedFileWithPicker(title: string): Promise<DelimitedFilePayload | undefined> {
  if (!isTauriRuntime()) {
    return readDelimitedFileInBrowser();
  }

  const path = await open({
    title,
    multiple: false,
    directory: false,
    filters: [{ name: DELIMITED_LIBRARY_FILE_FILTER.name, extensions: [...DELIMITED_LIBRARY_FILE_FILTER.extensions] }],
  });

  if (typeof path !== 'string') {
    return undefined;
  }

  return readDelimitedTextFromPath(path);
}

/** @deprecated Use {@link readDelimitedFileWithPicker}. */
export async function readCsvWithPicker(title: string): Promise<string | undefined> {
  const picked = await readDelimitedFileWithPicker(title);
  return picked?.text;
}

function isInvalidUtf8LoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /valid utf-8|invalid utf-8/i.test(message);
}

async function readDelimitedTextFromPath(path: string): Promise<DelimitedFilePayload> {
  try {
    const text = await invoke<string>('load_text_file', { path });
    const prepared = prepareDelimitedText(text);

    return {
      text: prepared,
      bytes: new Uint8Array(new TextEncoder().encode(prepared)),
      name: path,
    };
  } catch (error) {
    if (isInvalidUtf8LoadError(error)) {
      throw new Error(UTF16_BOM_ERROR);
    }

    throw error;
  }
}

async function saveCsvInBrowser(contents: string, defaultPath: string): Promise<string | undefined> {
  const picker = window as Window & {
    showSaveFilePicker?: (options?: unknown) => Promise<FileSystemFileHandle>;
  };

  if (picker.showSaveFilePicker) {
    try {
      const handle = await picker.showSaveFilePicker({
        suggestedName: defaultPath,
        types: [CSV_SAVE_ACCEPT],
      });

      const writable = await handle.createWritable();
      await writable.write(contents);
      await writable.close();
      return handle.name;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return undefined;
      }

      throw error;
    }
  }

  const blob = new Blob([contents], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = defaultPath;
  link.click();
  URL.revokeObjectURL(url);
  return defaultPath;
}

async function readDelimitedFileInBrowser(): Promise<DelimitedFilePayload | undefined> {
  const picker = window as Window & {
    showOpenFilePicker?: (options?: unknown) => Promise<FileSystemFileHandle[]>;
  };

  if (picker.showOpenFilePicker) {
    try {
      const [handle] = await picker.showOpenFilePicker({
        types: [DELIMITED_ACCEPT],
      });

      if (!handle) {
        return undefined;
      }

      const file = await handle.getFile();
      const bytes = new Uint8Array(await file.arrayBuffer());
      return {
        name: file.name,
        bytes,
        text: decodeUtf8DelimitedText(bytes),
      };
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return undefined;
      }

      throw error;
    }
  }

  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,.tab,.tsv,.txt,text/csv,text/tab-separated-values,text/plain';

    input.addEventListener('change', () => {
      const file = input.files?.[0];

      if (!file) {
        resolve(undefined);
        return;
      }

      void file.arrayBuffer().then((buffer) => {
        const bytes = new Uint8Array(buffer);

        try {
          resolve({
            name: file.name,
            bytes,
            text: decodeUtf8DelimitedText(bytes),
          });
        } catch (error) {
          resolve(Promise.reject(error));
        }
      });
    });

    input.addEventListener('cancel', () => {
      resolve(undefined);
    });

    input.click();
  });
}

export type { DelimitedImportIssue };
