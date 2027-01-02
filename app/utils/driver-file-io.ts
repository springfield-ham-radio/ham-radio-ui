import { getRadioCatalogRecord } from '~/utils/radio-catalog-db';
import { parseModuleInstallPath } from '~/utils/radio-module-install';
import {
  type PickedTextFile,
  saveJsonFileWithPicker,
  isTauriRuntime,
} from '~/utils/radio-memory-file-io';

/**
 * The installed config file for a catalog model, as written: `$ref`s and `metadata` unchanged.
 * The catalog keeps a hydrated copy with refs inlined and runtime metadata, which must not be exported.
 * Undefined outside the desktop app or when the file cannot be found.
 */
export async function readInstalledDriverJson(modelId: string): Promise<Record<string, unknown> | undefined> {
  if (!isTauriRuntime()) {
    return undefined;
  }

  const sourcePath = (await getRadioCatalogRecord(modelId))?.sourcePath;

  if (!sourcePath) {
    return undefined;
  }

  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const module = parseModuleInstallPath(sourcePath);
    const paths = module
      ? await invoke<string[]>('list_installed_radio_module_configs', module)
      : sourcePath.toLowerCase().endsWith('.json')
        ? [sourcePath]
        : [];

    for (const path of paths) {
      const parsed: unknown = JSON.parse(await invoke<string>('load_text_file', { path }));

      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        const id = (parsed as { id?: { model?: unknown } }).id;

        if (id && String(id.model) === modelId) {
          return parsed as Record<string, unknown>;
        }
      }
    }

    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Open a driver JSON file without touching the radio-memory file handle.
 */
export async function openDriverJsonFile(): Promise<PickedTextFile | undefined> {
  if (!isTauriRuntime()) {
    return openDriverJsonInBrowser();
  }

  const { open } = await import('@tauri-apps/plugin-dialog');
  const { invoke } = await import('@tauri-apps/api/core');
  const path = await open({
    title: 'Open Driver',
    multiple: false,
    directory: false,
    filters: [{ name: 'Radio driver', extensions: ['json'] }],
  });

  if (typeof path !== 'string') {
    return undefined;
  }

  const text = await invoke<string>('load_text_file', { path });
  return { text, path };
}

/**
 * Save driver JSON. Uses the shared picker so a driver save does not replace the open memory file.
 */
export async function saveDriverJsonFile(contents: string, defaultPath: string): Promise<string | undefined> {
  return saveJsonFileWithPicker(contents, defaultPath, {
    title: 'Save Driver',
    filterName: 'Radio driver',
  });
}

function openDriverJsonInBrowser(): Promise<PickedTextFile | undefined> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';

    input.addEventListener('change', () => {
      const file = input.files?.[0];

      if (!file) {
        resolve(undefined);
        return;
      }

      void file.text().then((text) => {
        resolve({ text, path: file.name });
      });
    });

    input.addEventListener('cancel', () => {
      resolve(undefined);
    });

    input.click();
  });
}
