/** When true (default), each write block is read back for verification. */
export const RADIO_WRITE_VERIFY_KEY = 'ham-radio-write-verify';

/** Missing value defaults to on. Only an explicit `false` turns verify off. */
export function parseWriteVerifyPreference(raw: string | null): boolean {
  if (raw === null) {
    return true;
  }

  return raw !== 'false';
}

export function readWriteVerifyEnabled(): boolean {
  if (!import.meta.client) {
    return true;
  }

  try {
    return parseWriteVerifyPreference(localStorage.getItem(RADIO_WRITE_VERIFY_KEY));
  } catch {
    return true;
  }
}

export function writeWriteVerifyEnabled(enabled: boolean): void {
  if (!import.meta.client) {
    return;
  }

  localStorage.setItem(RADIO_WRITE_VERIFY_KEY, enabled ? 'true' : 'false');
}
