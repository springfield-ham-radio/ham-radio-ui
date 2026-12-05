import type {
  SnifferBaudMarker,
  SnifferEvent,
  SnifferHealth,
  SnifferLogResponse,
  SnifferPacket,
  SnifferPortsResponse,
  SnifferStatus,
} from '~/utils/sniffer-api';
import {
  mergeSnifferPackets,
  parseSnifferBaudChange,
  snifferBaudMarkersFromLog,
  snifferEventSourceErrorAction,
  snifferFetchErrorMessage,
  snifferPacketsNeedReload,
} from '~/utils/sniffer-api';
import {
  defaultSnifferCaptureFileName,
  serializeSnifferCaptureFile,
  snifferCaptureEntryCount,
} from '~/utils/sniffer-capture';
import { memoryFileDisplayName } from '~/utils/radio-memory-file';
import { saveJsonFileWithPicker } from '~/utils/radio-memory-file-io';
import { serialPortSelectItems, type SerialPortOption } from '~/utils/serial-port-list';
import { readSerialPortSettings } from '~/utils/serial-port-settings';
import { readSnifferSettings, snifferApiUrl, snifferHttpUrl, type SnifferCaptureMode } from '~/utils/sniffer-settings';
import type { SnifferBridgeStartBody } from '~/utils/sniffer-local';
import { shouldKeepSnifferTransportAlive } from '~/utils/sniffer-local-capture';

const MAX_LIVE_PACKETS = 2000;
const HEALTH_POLL_MS = 3000;

let sharedEventSource: EventSource | undefined;
let sharedHealthTimer: ReturnType<typeof setInterval> | undefined;
let sharedPacketSync: Promise<void> | undefined;
let sharedHealthReconnectSuspended = 0;

/**
 * Pause health-poll reconnects (SSE) while a remote sniffer stop runs over SSH.
 */
export function suspendSnifferHealthReconnect(): void {
  sharedHealthReconnectSuspended += 1;
}

export function resumeSnifferHealthReconnect(): void {
  sharedHealthReconnectSuspended = Math.max(0, sharedHealthReconnectSuspended - 1);
}

/**
 * Close the shared sniffer SSE stream so a remote sniffer process can exit on SIGTERM.
 *
 * Call this before SSH stop when HamBench may still be subscribed to `/api/sniffer/events`.
 */
export function disconnectSharedSnifferEventSource(): void {
  const source = sharedEventSource;
  sharedEventSource = undefined;

  if (!source) {
    return;
  }

  source.onerror = null;
  source.onmessage = null;
  source.close();
}

/**
 * Talks to the headless ham-radio-sniffer HTTP API.
 *
 * Reachability is polled so the page can recover when the sidecar starts after
 * the UI. Live frames arrive over SSE; control uses ordinary JSON fetches.
 */
export interface UseSnifferOptions {
  captureMode?: () => SnifferCaptureMode;
  localPort?: () => number;
}

export function useSniffer(options: UseSnifferOptions = {}) {
  const toast = useToast();

  function resolveBaseUrl(): string {
    const settings = readSnifferSettings();
    const mode = options.captureMode?.() ?? settings.captureMode;

    if (mode === 'local') {
      const port = options.localPort?.() ?? settings.port;
      return `http://127.0.0.1:${port}`;
    }

    return snifferHttpUrl(settings);
  }

  const baseUrl = useState('sniffer-base-url', () => resolveBaseUrl());
  const reachable = useState('sniffer-reachable', () => false);
  const snifferVersion = useState<string | undefined>('sniffer-version', () => undefined);
  const status = useState<SnifferStatus>('sniffer-status', () => ({ running: false, packetCount: 0 }));
  const ports = useState<SerialPortOption[]>('sniffer-ports', () => []);
  const portsPending = useState('sniffer-ports-pending', () => false);
  const packets = useState<SnifferPacket[]>('sniffer-packets', () => []);
  const clearedThroughPacketId = useState('sniffer-cleared-through-packet-id', () => 0);
  const baudMarkers = useState<SnifferBaudMarker[]>('sniffer-baud-markers', () => []);
  const clearedThroughBaudElapsedMs = useState('sniffer-cleared-through-baud-elapsed', () => -1);
  const nextBaudMarkerId = useState('sniffer-next-baud-marker-id', () => 1);
  const errorMessage = useState('sniffer-error', () => '');
  const starting = useState('sniffer-starting', () => false);
  const stopping = useState('sniffer-stopping', () => false);
  const saving = useState('sniffer-saving', () => false);
  const snifferWatchRefs = useState('sniffer-watch-refs', () => 0);
  const capturePinned = useState('sniffer-capture-pinned', () => false);

  async function request<T>(path: string, options: Parameters<typeof $fetch<T>>[1] = {}): Promise<T> {
    return await $fetch<T>(snifferApiUrl(baseUrl.value, path), options);
  }

  function applyStatus(nextStatus: SnifferStatus): void {
    status.value = nextStatus;
  }

  function replacePackets(incoming: SnifferPacket[]): void {
    const merged = mergeSnifferPackets(packets.value, incoming, clearedThroughPacketId.value);
    packets.value = merged.length > MAX_LIVE_PACKETS ? merged.slice(-MAX_LIVE_PACKETS) : merged;
  }

  function appendBaudMarker(change: SnifferBaudMarker['change']): void {
    if (change.elapsedMs <= clearedThroughBaudElapsedMs.value) {
      return;
    }

    const duplicate = baudMarkers.value.some(
      (marker) =>
        marker.elapsedMs === change.elapsedMs &&
        marker.change.port === change.port &&
        marker.change.baudRate === change.baudRate,
    );

    if (duplicate) {
      return;
    }

    const markerId = nextBaudMarkerId.value;
    nextBaudMarkerId.value = markerId + 1;

    baudMarkers.value = [
      ...baudMarkers.value,
      {
        id: markerId,
        timestamp: change.timestamp,
        elapsedMs: change.elapsedMs,
        change,
      },
    ];
  }

  function replaceBaudMarkersFromLog(log: unknown): void {
    const parsed = snifferBaudMarkersFromLog(log);
    const filtered = parsed.filter((marker) => marker.elapsedMs > clearedThroughBaudElapsedMs.value);
    nextBaudMarkerId.value = filtered.reduce((max, marker) => Math.max(max, marker.id), 0) + 1;
    baudMarkers.value = filtered;
  }

  function resetBaudMarkersForSession(): void {
    clearedThroughBaudElapsedMs.value = -1;
    baudMarkers.value = [];
    nextBaudMarkerId.value = 1;
  }

  function noteStatus(nextStatus: SnifferStatus): void {
    applyStatus(nextStatus);

    if (nextStatus.packetCount === 0) {
      clearedThroughPacketId.value = 0;
    }

    if (snifferPacketsNeedReload(packets.value.length, nextStatus.packetCount, clearedThroughPacketId.value)) {
      void syncPacketsFromServer();
    }
  }

  function syncPacketsFromServer(): Promise<void> {
    if (sharedPacketSync) {
      return sharedPacketSync;
    }

    sharedPacketSync = request<SnifferLogResponse>('/api/sniffer/log')
      .then((response) => {
        applyStatus(response.status);
        replacePackets(response.packets);
        replaceBaudMarkersFromLog(response.file.data);
      })
      .catch(() => undefined)
      .finally(() => {
        sharedPacketSync = undefined;
      });

    return sharedPacketSync;
  }

  function disconnectEvents(): void {
    disconnectSharedSnifferEventSource();
  }

  function markUnreachable(): void {
    reachable.value = false;
    snifferVersion.value = undefined;
    disconnectEvents();

    // Drop "running" so a stale useState value cannot disagree with the
    // connection badge after the API drops offline.
    if (status.value.running) {
      applyStatus({
        ...status.value,
        running: false,
      });
    }
  }

  async function refreshPorts(): Promise<void> {
    portsPending.value = true;

    try {
      const response = await request<SnifferPortsResponse>('/api/ports');
      ports.value = serialPortSelectItems(
        response.ports.map((port) => port.path),
        readSerialPortSettings(),
      );
      reachable.value = true;
    } catch (error) {
      markUnreachable();
      ports.value = [];
      errorMessage.value = snifferFetchErrorMessage(error);
    } finally {
      portsPending.value = false;
    }
  }

  async function checkHealth(): Promise<boolean> {
    try {
      const health = await request<SnifferHealth>('/api/health');
      reachable.value = health.ok !== false;
      snifferVersion.value = typeof health.version === 'string' && health.version.length > 0 ? health.version : undefined;
      return reachable.value;
    } catch {
      markUnreachable();
      return false;
    }
  }

  function handleEvent(event: SnifferEvent): void {
    if (event.type === 'status') {
      noteStatus(event.status);
      return;
    }

    if (event.type === 'packet') {
      replacePackets([event.packet]);
      return;
    }

    if (event.type === 'error') {
      errorMessage.value = event.message;
      return;
    }

    if (event.type === 'baud') {
      const change = parseSnifferBaudChange(event.change);
      if (change) {
        appendBaudMarker(change);
      }
    }
  }

  function connectEvents(): void {
    if (!import.meta.client || sharedHealthReconnectSuspended > 0) {
      return;
    }

    disconnectEvents();
    const source = new EventSource(snifferApiUrl(baseUrl.value, '/api/sniffer/events'));
    sharedEventSource = source;

    source.onmessage = (message) => {
      handleEvent(JSON.parse(message.data) as SnifferEvent);
    };

    source.onerror = () => {
      if (snifferEventSourceErrorAction({ current: sharedEventSource, source, readyState: source.readyState }) === 'ignore') {
        return;
      }

      if (sharedEventSource === source) {
        sharedEventSource = undefined;
      }
    };
  }

  async function start(
    computerPort: string | undefined,
    radioPort: string | undefined,
    baudRate: number,
    bridgeOptions?: Partial<Pick<SnifferBridgeStartBody, 'logFile' | 'rts' | 'dtr'>>,
  ): Promise<void> {
    errorMessage.value = '';
    starting.value = true;

    try {
      const body: SnifferBridgeStartBody = {
        computerPort: computerPort ?? '',
        radioPort: radioPort ?? '',
        baudRate,
        ...bridgeOptions,
      };

      const nextStatus = await request<SnifferStatus>('/api/sniffer/start', {
        method: 'POST',
        body,
      });

      packets.value = [];
      clearedThroughPacketId.value = 0;
      resetBaudMarkersForSession();
      noteStatus(nextStatus);

      if (!sharedEventSource) {
        connectEvents();
      }
    } catch (error) {
      errorMessage.value = snifferFetchErrorMessage(error);
      throw error;
    } finally {
      starting.value = false;
    }
  }

  async function stop(): Promise<void> {
    errorMessage.value = '';
    stopping.value = true;

    try {
      applyStatus(await request<SnifferStatus>('/api/sniffer/stop', { method: 'POST' }));
    } catch (error) {
      errorMessage.value = snifferFetchErrorMessage(error);
    } finally {
      stopping.value = false;
    }
  }

  function clearPackets(): void {
    const maxId = packets.value.reduce((max, packet) => Math.max(max, packet.id), clearedThroughPacketId.value);
    clearedThroughPacketId.value = maxId;

    const packetElapsedMax = packets.value.reduce((max, packet) => Math.max(max, packet.elapsedMs), clearedThroughBaudElapsedMs.value);
    const markerMax = baudMarkers.value.reduce((max, marker) => Math.max(max, marker.elapsedMs), packetElapsedMax);
    clearedThroughBaudElapsedMs.value = markerMax;

    packets.value = [];
    baudMarkers.value = [];
  }

  /**
   * Save the current capture as JSON for offline review or driver verification.
   *
   * Prefers the sniffer API SerialLogger payload (SEND/RECV) and includes the
   * coalesced UI packets so agents can compare against a driver serial log.
   */
  async function saveCapture(): Promise<void> {
    if (!reachable.value) {
      toast.add({
        title: 'Sniffer is offline',
        description: 'Start ham-radio-sniffer before saving a capture.',
        color: 'warning',
        icon: 'i-lucide-unplug',
      });
      return;
    }

    saving.value = true;

    try {
      const response = await request<SnifferLogResponse>('/api/sniffer/log');
      applyStatus(response.status);
      const capturePackets = response.packets.length > 0 ? response.packets : packets.value;
      const entryCount = snifferCaptureEntryCount(response.file.data, capturePackets);

      if (entryCount === 0) {
        toast.add({
          title: 'Nothing to save',
          description: 'Capture some serial traffic first.',
          color: 'warning',
          icon: 'i-lucide-triangle-alert',
        });
        return;
      }

      const contents = serializeSnifferCaptureFile({
        status: response.status,
        packets: capturePackets,
        log: response.file.data,
      });

      const destination = await saveJsonFileWithPicker(contents, defaultSnifferCaptureFileName(), {
        title: 'Save Sniffer Capture',
        filterName: 'Sniffer Capture',
      });

      if (destination === undefined) {
        return;
      }

      toast.add({
        title: 'Sniffer capture saved',
        description: `${memoryFileDisplayName(destination)} · ${entryCount} frames`,
        color: 'success',
        icon: 'i-lucide-file-text',
      });
    } catch (error) {
      toast.add({
        title: 'Could not save capture',
        description: snifferFetchErrorMessage(error),
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
    } finally {
      saving.value = false;
    }
  }

  async function connect(): Promise<void> {
    baseUrl.value = resolveBaseUrl();
    const isReachable = await checkHealth();

    if (!isReachable) {
      return;
    }

    errorMessage.value = '';
    await refreshPorts();

    try {
      noteStatus(await request<SnifferStatus>('/api/sniffer'));
    } catch {
      // Health succeeded; status sync is best-effort until SSE connects.
    }

    connectEvents();
  }

  function ensureHealthTimer(): void {
    if (sharedHealthTimer) {
      return;
    }

    sharedHealthTimer = setInterval(() => {
      if (sharedHealthReconnectSuspended > 0) {
        return;
      }

      const storedUrl = resolveBaseUrl();
      const needsEvents = !sharedEventSource;

      if (storedUrl !== baseUrl.value || !reachable.value || needsEvents) {
        void connect();
      } else if (reachable.value) {
        void checkHealth().then((isReachable) => {
          if (!isReachable) {
            return;
          }

          void request<SnifferStatus>('/api/sniffer')
            .then(noteStatus)
            .catch(() => undefined);
        });
      }
    }, HEALTH_POLL_MS);
  }

  function startWatching(): void {
    snifferWatchRefs.value++;
    if (!import.meta.client) {
      return;
    }

    void connect();
    ensureHealthTimer();
  }

  function releasePageWatch(): void {
    snifferWatchRefs.value = Math.max(0, snifferWatchRefs.value - 1);
    maybeStopTransport();
  }

  function maybeStopTransport(): void {
    if (shouldKeepSnifferTransportAlive(capturePinned.value, snifferWatchRefs.value)) {
      return;
    }

    stopTransport();
  }

  function stopTransport(): void {
    if (sharedHealthTimer) {
      clearInterval(sharedHealthTimer);
      sharedHealthTimer = undefined;
    }

    disconnectEvents();
  }

  function stopWatching(): void {
    snifferWatchRefs.value = 0;
    stopTransport();
  }

  return {
    baseUrl,
    reachable,
    snifferVersion,
    status,
    ports,
    portsPending,
    packets,
    baudMarkers,
    errorMessage,
    starting,
    stopping,
    saving,
    refreshPorts,
    start,
    stop,
    clearPackets,
    saveCapture,
    startWatching,
    stopWatching,
    releasePageWatch,
    connect,
  };
}
