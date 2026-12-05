import { snifferFetchErrorMessage } from '~/utils/sniffer-api';
import { SNIFFER_MIN_BAUD_FOLLOW_VERSION, snifferMeetsMinimumVersion } from '~/utils/sniffer-version';

const BAUD_REQUEST_TIMEOUT_MS = 3000;

export interface SnifferBaudFollowRegistration {
  baseUrl: string;
  vendorPath: string;
  canonicalPath?: string;
  startBaudRate: number;
  snifferVersion?: string;
}

interface SnifferBaudFollowState extends SnifferBaudFollowRegistration {
  lastKnownRadioBaudRate?: number;
  baudApiUnsupported?: boolean;
}

let active: SnifferBaudFollowState | undefined;

export function registerSnifferBaudFollow(registration: SnifferBaudFollowRegistration): void {
  active = {
    ...registration,
    lastKnownRadioBaudRate: registration.startBaudRate,
    baudApiUnsupported: registration.snifferVersion
      ? !snifferMeetsMinimumVersion(registration.snifferVersion, SNIFFER_MIN_BAUD_FOLLOW_VERSION)
      : false,
  };
}

export function clearSnifferBaudFollow(): void {
  active = undefined;
}

export function snifferBaudFollowActive(): boolean {
  return active !== undefined;
}

function normalizeSerialPath(path: string): string {
  const trimmed = path.trim();
  const withoutPrefix = trimmed.replace(/^\\\\\.\\/, '');
  return withoutPrefix.toLowerCase();
}

function pathsMatch(left: string, right: string): boolean {
  return normalizeSerialPath(left) === normalizeSerialPath(right);
}

function pathMatchesRegistration(path: string, state: SnifferBaudFollowState): boolean {
  if (pathsMatch(path, state.vendorPath)) {
    return true;
  }

  if (state.canonicalPath && pathsMatch(path, state.canonicalPath)) {
    return true;
  }

  return false;
}

function formatInstalledVersion(version: string | undefined): string {
  return version && version.trim().length > 0 ? version : 'unknown';
}

function baudFollow404Message(state: SnifferBaudFollowState, requestedBaud: number): string {
  return (
    `The local sniffer (v${formatInstalledVersion(state.snifferVersion)}) can't change baud during capture: ` +
    `the radio side stays at ${state.lastKnownRadioBaudRate ?? state.startBaudRate} while HamBench switches to ${requestedBaud}. ` +
    `Stop capture, quit any running sniffer, and run Install under Preferences → Sniffer (needs ${SNIFFER_MIN_BAUD_FOLLOW_VERSION}).`
  );
}

async function postSnifferBaud(baseUrl: string, baudRate: number): Promise<Response> {
  const url = new URL('/api/sniffer/baud', baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), BAUD_REQUEST_TIMEOUT_MS);

  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ port: 'both', baudRate }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function parseBaudResponse(response: Response): Promise<{ radioBaudRate?: number }> {
  try {
    return (await response.json()) as { radioBaudRate?: number };
  } catch {
    return {};
  }
}

function unreachableMessage(baseUrl: string): string {
  return `The local sniffer at ${baseUrl} did not answer the baud change.`;
}

/**
 * Ask the local sniffer bridge to match baud before the app port changes rate.
 */
export async function followSnifferBaud(
  path: string,
  baudRate: number,
  _options?: { reason?: 'open' | 'update' },
): Promise<void> {
  const state = active;

  if (!state || !pathMatchesRegistration(path, state)) {
    return;
  }

  if (state.baudApiUnsupported) {
    if (state.lastKnownRadioBaudRate === baudRate || state.startBaudRate === baudRate) {
      return;
    }

    throw new Error(baudFollow404Message(state, baudRate));
  }

  let response: Response;

  try {
    response = await postSnifferBaud(state.baseUrl, baudRate);
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(unreachableMessage(state.baseUrl));
    }

    throw new Error(unreachableMessage(state.baseUrl));
  }

  if (response.status === 404) {
    state.baudApiUnsupported = true;

    if (state.lastKnownRadioBaudRate === baudRate || state.startBaudRate === baudRate) {
      return;
    }

    throw new Error(baudFollow404Message(state, baudRate));
  }

  if (response.status === 409) {
    throw new Error('Sniffer capture is not running or the radio port is closed. Start capture on the Sniffer tab.');
  }

  if (response.status === 500) {
    const body: unknown = await response.json().catch(() => ({}));
    const detail = snifferFetchErrorMessage({ data: body, statusMessage: response.statusText });
    throw new Error(`Sniffer could not set the radio port to ${baudRate} baud: ${detail}`);
  }

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => ({}));
    throw new Error(snifferFetchErrorMessage({ data: body, statusMessage: response.statusText }));
  }

  const status = await parseBaudResponse(response);

  if (typeof status.radioBaudRate === 'number' && status.radioBaudRate > 0) {
    state.lastKnownRadioBaudRate = status.radioBaudRate;
  } else {
    state.lastKnownRadioBaudRate = baudRate;
  }
}