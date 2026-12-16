/**
 * Shared state while the Sniffer tab runs local capture (virtual vendor port for Read/Write).
 */

import type { ConnectionStatus } from '~/utils/connection-status';
import type { SnifferCaptureMode } from '~/utils/sniffer-settings';

export const WINDOWS_COM_APP_PORT_PLACEHOLDER = 'COM10';
export const WINDOWS_COM_SNIFFER_PORT_PLACEHOLDER = 'COM11';

export const WINDOWS_COM_PAIR_REQUIRED_MESSAGE =
  'Enter both COM port names for your virtual COM pair (Eltima VSPD or com0com).';

export const SNIFFER_LOCAL_VENDOR_PORT_KEY = 'sniffer-local-vendor-port';
export const SNIFFER_LAST_RADIO_PORT_KEY = 'sniffer-last-radio-port';
export const SNIFFER_CAPTURE_SERIAL_KEY = 'sniffer-capture-serial';

export interface SnifferCaptureSerialPrefs {
  baudRate: number;
  rts: boolean;
  dtr: boolean;
}

export const DEFAULT_SNIFFER_CAPTURE_SERIAL: SnifferCaptureSerialPrefs = {
  baudRate: 9600,
  rts: true,
  dtr: true,
};

export function readSnifferCaptureSerialPrefs(): SnifferCaptureSerialPrefs {
  if (!import.meta.client) {
    return { ...DEFAULT_SNIFFER_CAPTURE_SERIAL };
  }

  try {
    const raw = localStorage.getItem(SNIFFER_CAPTURE_SERIAL_KEY);
    if (!raw) {
      return { ...DEFAULT_SNIFFER_CAPTURE_SERIAL };
    }

    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_SNIFFER_CAPTURE_SERIAL };
    }

    const record = parsed as Record<string, unknown>;
    const baudRate =
      typeof record.baudRate === 'number' && Number.isFinite(record.baudRate) && record.baudRate > 0
        ? record.baudRate
        : DEFAULT_SNIFFER_CAPTURE_SERIAL.baudRate;

    return {
      baudRate,
      rts: typeof record.rts === 'boolean' ? record.rts : DEFAULT_SNIFFER_CAPTURE_SERIAL.rts,
      dtr: typeof record.dtr === 'boolean' ? record.dtr : DEFAULT_SNIFFER_CAPTURE_SERIAL.dtr,
    };
  } catch {
    return { ...DEFAULT_SNIFFER_CAPTURE_SERIAL };
  }
}

export function writeSnifferCaptureSerialPrefs(prefs: SnifferCaptureSerialPrefs): void {
  if (!import.meta.client) {
    return;
  }

  localStorage.setItem(SNIFFER_CAPTURE_SERIAL_KEY, JSON.stringify(prefs));
}

export function useSnifferLocalCaptureState() {
  const vendorPort = useState<string | undefined>(SNIFFER_LOCAL_VENDOR_PORT_KEY, () => undefined);
  const capturing = useState('sniffer-local-capturing', () => false);
  return { vendorPort, capturing };
}

const SNIFFER_CAPTURE_PINNED_KEY = 'sniffer-capture-pinned';

export function isSnifferCapturePinned(): boolean {
  const pinned = useState(SNIFFER_CAPTURE_PINNED_KEY, () => false);
  return pinned.value;
}

export function setSnifferCapturePinned(pinned: boolean): void {
  const state = useState(SNIFFER_CAPTURE_PINNED_KEY, () => false);
  state.value = pinned;
}

/**
 * Keep the HTTP/SSE transport alive when the Sniffer page unmounts but capture is running.
 */
export function shouldKeepSnifferTransportAlive(pinned: boolean, watchRefCount: number): boolean {
  return pinned || watchRefCount > 0;
}

export function capturePathForMode(
  mode: SnifferCaptureMode,
  path: string | undefined,
  pathMode: SnifferCaptureMode | undefined,
): string | undefined {
  const trimmed = path?.trim();
  if (!trimmed) {
    return undefined;
  }

  if (pathMode === undefined || pathMode === mode) {
    return trimmed;
  }

  return undefined;
}

export function useSnifferCaptureSession() {
  const appPortPath = useState('sniffer-capture-app-port', () => '');
  const snifferComputerPath = useState('sniffer-capture-sniffer-port', () => '');
  const lastCaptureLogFile = useState<string | undefined>('sniffer-capture-last-log', () => undefined);
  const lastCaptureLogFileMode = useState<SnifferCaptureMode | undefined>(
    'sniffer-capture-last-log-mode',
    () => undefined,
  );
  const lastSnifferProcessLog = useState<string | undefined>('sniffer-capture-process-log', () => undefined);

  return {
    appPortPath,
    snifferComputerPath,
    lastCaptureLogFile,
    lastCaptureLogFileMode,
    lastSnifferProcessLog,
  };
}

export function snifferVirtualPortMenuItem(path: string) {
  return {
    label: 'Sniffer virtual port',
    value: path,
    description: path,
  };
}

export function canStartLocalCapture(input: {
  bridgeRunning: boolean;
  radioPort?: string;
  comAppPort?: string;
  comSnifferPort?: string;
  isWindows: boolean;
}): boolean {
  if (input.bridgeRunning) {
    return true;
  }

  if (!input.radioPort?.trim()) {
    return false;
  }

  if (input.isWindows) {
    return Boolean(input.comAppPort?.trim() && input.comSnifferPort?.trim());
  }

  return true;
}

export function localCaptureStartDisabledReason(input: {
  bridgeRunning: boolean;
  busy: boolean;
  radioPort?: string;
  comAppPort?: string;
  comSnifferPort?: string;
  isWindows: boolean;
}): string | undefined {
  if (input.bridgeRunning) {
    return undefined;
  }

  if (input.busy) {
    return 'Wait for the current action to finish.';
  }

  if (!input.radioPort?.trim()) {
    return 'Select a radio port first.';
  }

  if (input.isWindows && (!input.comAppPort?.trim() || !input.comSnifferPort?.trim())) {
    return WINDOWS_COM_PAIR_REQUIRED_MESSAGE;
  }

  return undefined;
}

export function requireWindowsComPair(input: { comAppPort: string; comSnifferPort: string }): {
  comAppPort: string;
  comSnifferPort: string;
} {
  const comAppPort = input.comAppPort.trim();
  const comSnifferPort = input.comSnifferPort.trim();

  if (!comAppPort || !comSnifferPort) {
    throw new Error(WINDOWS_COM_PAIR_REQUIRED_MESSAGE);
  }

  return { comAppPort, comSnifferPort };
}

export function captureFileOpenState(input: {
  mode: 'local' | 'remote';
  running: boolean;
  logFile?: string;
  localCachedPath?: string;
  localCachedPathMode?: SnifferCaptureMode;
}): { disabled: boolean; hint?: string } {
  const logFile = input.logFile?.trim();
  const localCachedPath = capturePathForMode(
    input.mode,
    input.localCachedPath,
    input.localCachedPathMode,
  );

  if (input.mode === 'local') {
    if (!logFile && !localCachedPath) {
      return { disabled: true };
    }

    return { disabled: false };
  }

  if (input.running) {
    return {
      disabled: true,
      hint: 'Stop the bridge first so the capture file is written on the remote host.',
    };
  }

  if (!logFile) {
    return { disabled: true };
  }

  return { disabled: false };
}

export function localSnifferConnectionBadge(input: {
  bridgeRunning: boolean;
  reachable: boolean;
}): ConnectionStatus {
  if (input.bridgeRunning) {
    return input.reachable
      ? { state: 'connected', label: 'Capturing' }
      : {
          state: 'error',
          label: 'Capture fault',
          tooltip: 'Capture started but the sniffer API is not responding.',
        };
  }

  return { state: 'disconnected' };
}

export type SnifferHeaderMode = 'local' | 'remote';

function appendSnifferVersionTooltip(version: string | undefined, existing?: string): string | undefined {
  const versionPart = version ? `Sniffer v${version}` : undefined;

  if (existing && versionPart) {
    return `${existing} · ${versionPart}`;
  }

  return existing ?? versionPart;
}

export function snifferHeaderSubtitle(input: {
  running: boolean;
  reachable: boolean;
  packetCount: number;
}): string | undefined {
  if (!input.running || !input.reachable) {
    return undefined;
  }

  const count = input.packetCount;

  return count === 1 ? '1 packet' : `${count} packets`;
}

export function snifferHeaderConnection(input: {
  mode: SnifferHeaderMode;
  running: boolean;
  reachable: boolean;
  version?: string;
}): ConnectionStatus {
  if (input.mode === 'local') {
    const base = localSnifferConnectionBadge({
      bridgeRunning: input.running,
      reachable: input.reachable,
    });

    return {
      ...base,
      tooltip: appendSnifferVersionTooltip(input.version, base.tooltip),
    };
  }

  if (input.running && input.reachable) {
    return {
      state: 'connected',
      label: 'Capturing',
      tooltip: appendSnifferVersionTooltip(input.version),
    };
  }

  return {
    state: 'disconnected',
    tooltip: appendSnifferVersionTooltip(input.version),
  };
}

export function localCaptureStatusLine(input: {
  bridgeRunning: boolean;
  reachable: boolean;
  radioPortSelected: boolean;
  localCaptureAttempted: boolean;
}): string {
  if (input.bridgeRunning) {
    return input.reachable
      ? 'Capture is running. Use the app port for HamBench Read/Write.'
      : 'Capture started but the sniffer API is not responding.';
  }

  if (input.localCaptureAttempted && !input.reachable) {
    return 'The local sniffer did not become reachable. Check the process log or try Install under Preferences → Developer.';
  }

  return input.radioPortSelected
    ? 'Capture is off. Turn on Start capture to start the local sniffer.'
    : 'Capture is off. Select a radio port, then turn on Capture to start the local sniffer.';
}

export function shouldShowLocalUnreachableBanner(input: {
  bridgeRunning: boolean;
  reachable: boolean;
  localCaptureAttempted: boolean;
}): boolean {
  if (!input.localCaptureAttempted && !input.bridgeRunning) {
    return false;
  }

  return !input.reachable;
}

export function isUsbProgrammingPort(path: string): boolean {
  const lower = path.toLowerCase();
  return (
    lower.includes('usbmodem') ||
    lower.includes('usbserial') ||
    lower.startsWith('/dev/ttyusb') ||
    lower.startsWith('/dev/ttyacm') ||
    /^com\d+$/i.test(lower)
  );
}

export function pickDefaultSnifferRadioPort(input: {
  portPaths: string[];
  cardPort?: string;
  rememberedPort?: string;
}): string | undefined {
  const card = input.cardPort?.trim();
  if (card && input.portPaths.includes(card)) {
    return card;
  }

  const remembered = input.rememberedPort?.trim();
  if (remembered && input.portPaths.includes(remembered)) {
    return remembered;
  }

  const usbCandidates = input.portPaths.filter(isUsbProgrammingPort);

  if (card) {
    const cardTail = card.split('/').pop()?.toLowerCase() ?? card.toLowerCase();
    const narrowed = usbCandidates.filter((path) => path.toLowerCase().includes(cardTail));
    if (narrowed.length === 1) {
      return narrowed[0];
    }
  }

  if (usbCandidates.length === 1) {
    return usbCandidates[0];
  }

  return undefined;
}

export function readRememberedSnifferRadioPort(): string | undefined {
  if (!import.meta.client) {
    return undefined;
  }

  const raw = localStorage.getItem(SNIFFER_LAST_RADIO_PORT_KEY)?.trim();
  return raw && raw.length > 0 ? raw : undefined;
}

export function writeRememberedSnifferRadioPort(path: string): void {
  if (!import.meta.client) {
    return;
  }

  const trimmed = path.trim();
  if (trimmed.length === 0) {
    return;
  }

  localStorage.setItem(SNIFFER_LAST_RADIO_PORT_KEY, trimmed);
}

export function mergeSnifferVirtualPortItems<T extends { value: string }>(
  items: T[],
  vendorPath: string | undefined,
): T[] {
  const path = vendorPath?.trim();

  const withoutVirtual = items.filter((item) => item.label !== 'Sniffer virtual port');

  if (!path) {
    return withoutVirtual;
  }
  if (withoutVirtual.some((item) => item.value === path)) {
    return withoutVirtual;
  }

  return [...withoutVirtual, snifferVirtualPortMenuItem(path) as T];
}

export function withSnifferVirtualPort<T extends { value: string }>(items: T[]): T[] {
  const { vendorPort } = useSnifferLocalCaptureState();
  return mergeSnifferVirtualPortItems(items, vendorPort.value);
}
