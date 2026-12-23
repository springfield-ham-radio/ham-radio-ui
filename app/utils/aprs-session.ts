import { parseAx25Ui } from '~/utils/aprs-ax25';
import { decodeAprsMonitorLine, decodeAx25UiAprs, type AprsDecodedPacket } from '~/utils/aprs-decode';
import { consumeAprsBytes, createAprsLineBuffer, takeAprsPartial, type AprsLineBuffer } from '~/utils/aprs-line-buffer';
import { createAprsSessionFoldState, notifyAprsSharedStationsChanged } from '~/utils/aprs-shared-stations';
import {
  foldAprsLine,
  type AprsFoldOrigin,
  type AprsFoldState,
  type AprsLogLine,
  type AprsStation,
} from '~/utils/aprs-stations';

export interface AprsBytePort {
  isOpen: boolean;
  on(event: 'data', handler: (chunk: Uint8Array) => void): void;
  on(event: 'error', handler: (error: Error) => void): void;
  off(event: 'data' | 'error', handler: (payload: Uint8Array | Error) => void): void;
  close(): void | Promise<void>;
}

export interface AprsSessionSnapshot {
  connected: boolean;
  path?: string;
  error?: string;
  stations: AprsStation[];
  log: AprsLogLine[];
}

export interface AprsReceiveSession {
  snapshot(): AprsSessionSnapshot;
  connect(path: string, openPort: () => Promise<AprsBytePort>): Promise<void>;
  /** Record a connect refusal without opening a port or clearing the log. */
  unavailable(message: string): void;
  /** Feed monitor text already received. Does not write to the port. */
  /** `receivedAt` stamps these lines instead of the session clock (dev fixtures). */
  receiveText(text: string, receivedAt?: string): void;
  /** Fold one KISS AX.25 UI payload. Does not open a port or write. */
  ingestAx25Ui(payload: Uint8Array, options?: { origin?: AprsFoldOrigin }): void;
  disconnect(): Promise<void>;
  clear(): void;
  subscribe(listener: () => void): void;
  unsubscribe(listener: () => void): void;
}

/**
 * Receive-only TNC session.
 *
 * The port object is only listened to and closed. This session has no
 * method that writes bytes, and it does not send a TNC command.
 */
export interface AprsReceiveSessionOptions {
  foldState?: AprsFoldState;
  onHeardStation?: (station: AprsStation) => void;
  onDeletedStationKey?: (key: string) => void;
}

export function createAprsReceiveSession(
  now: () => string = () => new Date().toISOString(),
  options?: AprsReceiveSessionOptions,
): AprsReceiveSession {
  const lines: AprsLineBuffer = createAprsLineBuffer();
  const folded: AprsFoldState = options?.foldState ?? createAprsSessionFoldState();
  let port: AprsBytePort | undefined;
  let path: string | undefined;
  let error: string | undefined;
  let generation = 0;
  let receivedAtOverride: string | undefined;
  const listeners = new Set<() => void>();

  function publish(): void {
    notifyAprsSharedStationsChanged();

    for (const listener of listeners) {
      listener();
    }
  }

  const onData = (chunk: Uint8Array): void => {
    const current = generation;

    for (const line of consumeAprsBytes(lines, chunk)) {
      if (current !== generation) {
        return;
      }

      const packet: AprsDecodedPacket = line.truncated
        ? {
            kind: 'unparsed',
            path: [],
            raw: line.text,
            unsupportedReason: 'Line exceeded 4096 bytes without a newline',
          }
        : decodeAprsMonitorLine(line.text);

      const foldResult = foldAprsLine(folded, line.text, packet, receivedAtOverride ?? now());

      for (const heard of foldResult.heard) {
        options?.onHeardStation?.(heard);
      }

      for (const key of foldResult.deletedKeys) {
        options?.onDeletedStationKey?.(key);
      }
    }

    if (current === generation) {
      publish();
    }
  };

  const onError = (cause: Error): void => {
    if (!port) {
      return;
    }

    error = cause.message || 'Serial port disconnected';
    void disconnect();
  };

  function snapshot(): AprsSessionSnapshot {
    return {
      connected: port?.isOpen === true,
      path,
      error,
      stations: folded.stations,
      log: folded.log.map((entry) => ({ ...entry })),
    };
  }

  async function closePort(): Promise<void> {
    const current = port;
    port = undefined;
    path = undefined;
    takeAprsPartial(lines);

    if (!current) {
      return;
    }

    current.off('data', onData as (payload: Uint8Array | Error) => void);
    current.off('error', onError as (payload: Uint8Array | Error) => void);

    try {
      await current.close();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Could not close the COM port';
    }
  }

  async function connect(nextPath: string, openPort: () => Promise<AprsBytePort>): Promise<void> {
    generation += 1;
    const token = generation;
    await closePort();

    if (token !== generation) {
      publish();
      return;
    }

    error = undefined;
    let opened: AprsBytePort;

    try {
      opened = await openPort();
    } catch (cause) {
      if (token !== generation) {
        return;
      }

      error = cause instanceof Error ? cause.message : 'Could not open the COM port';
      path = undefined;
      publish();
      return;
    }

    if (token !== generation) {
      await opened.close();
      publish();
      return;
    }

    port = opened;
    path = nextPath;
    opened.on('data', onData);
    opened.on('error', onError);
    publish();
  }

  function ingestAx25Ui(payload: Uint8Array, foldOptions?: { origin?: AprsFoldOrigin }): void {
    const ax25 = parseAx25Ui(payload);

    if (!ax25) {
      return;
    }

    const packet = decodeAx25UiAprs(ax25);
    const foldResult = foldAprsLine(folded, packet.raw, packet, now(), foldOptions);

    for (const heard of foldResult.heard) {
      options?.onHeardStation?.(heard);
    }

    for (const key of foldResult.deletedKeys) {
      options?.onDeletedStationKey?.(key);
    }

    publish();
  }

  function receiveText(text: string, receivedAt?: string): void {
    const bytes = new Uint8Array(text.length);

    for (let index = 0; index < text.length; index += 1) {
      bytes[index] = text.charCodeAt(index) & 0xff;
    }

    receivedAtOverride = receivedAt;

    try {
      onData(bytes);
    } finally {
      receivedAtOverride = undefined;
    }
  }

  function unavailable(message: string): void {
    if (port?.isOpen) {
      return;
    }

    error = message;
    publish();
  }

  async function disconnect(): Promise<void> {
    generation += 1;
    await closePort();
    publish();
  }

  function clear(): void {
    folded.log = [];
    folded.nextLogId = 1;
    publish();
  }

  return {
    snapshot,
    connect,
    unavailable,
    receiveText,
    ingestAx25Ui,
    disconnect,
    clear,
    subscribe(listener) {
      listeners.add(listener);
    },
    unsubscribe(listener) {
      listeners.delete(listener);
    },
  };
}

/** APRS port holds keyed by radio card, replaced as a group so CAT holds stay. */
/** Ports held by the monitor and the host listener together. */
export function aprsHoldPaths(
  monitor: Readonly<Record<string, string>>,
  host: Readonly<Record<string, string>>,
): string[] {
  return [...new Set([...Object.values(monitor), ...Object.values(host)])];
}

export function nextAprsPortHolds(current: Readonly<Record<string, string>>, cardId: string, path: string | undefined): Record<string, string> {
  const next = { ...current };

  if (path === undefined) {
    delete next[cardId];
  } else {
    next[cardId] = path;
  }

  return next;
}
