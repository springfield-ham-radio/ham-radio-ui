import type { MemoryMapScope } from '~/utils/codec-display';

const STORAGE_KEY = 'ham-radio-driver-codec-view';

interface StoredDriverCodecView {
  settings?: Record<string, string>;
  channels?: Record<string, string>;
}

function readStore(): StoredDriverCodecView {
  if (!import.meta.client) {
    return {};
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return {};
    }

    const parsed: unknown = JSON.parse(raw);

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }

    return parsed as StoredDriverCodecView;
  } catch {
    return {};
  }
}

function writeStore(store: StoredDriverCodecView): void {
  if (!import.meta.client) {
    return;
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export function rememberedDriverStructId(
  modelId: string | undefined,
  scope: MemoryMapScope,
): string | undefined {
  if (!modelId) {
    return undefined;
  }

  const bucket = scope === 'channels' ? readStore().channels : readStore().settings;

  return bucket?.[modelId];
}

export function rememberDriverStructId(
  modelId: string | undefined,
  scope: MemoryMapScope,
  structId: string,
): void {
  if (!modelId) {
    return;
  }

  const store = readStore();
  const key = scope === 'channels' ? 'channels' : 'settings';
  const bucket = { ...(store[key] ?? {}), [modelId]: structId };

  writeStore({ ...store, [key]: bucket });
}