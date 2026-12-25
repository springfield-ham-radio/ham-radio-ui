import type { RadioId } from '@springfield/ham-radio-api';
import { ConsoleTransport, LogLayer } from 'loglayer';
import { CAT_POLL_INTERVAL_MS } from '~/utils/cat-tuning';
import { radioSupportsLiveCat } from '~/utils/cat-capability';
import { createCatSerialLog, type CatSerialLogSnapshot } from '~/utils/cat-serial-log';
import { aprsKissOnHandshakeSupplement } from '~/utils/aprs-connection';
import { kenwoodCatProfileFromConfig } from '~/utils/kenwood-cat-profile';
import { openKenwoodCatSerialTransport } from '~/utils/kenwood-cat-serial';
import {
  KenwoodCatSession,
  type CatStatus,
  type CatTransport,
  type CatVfo,
} from '~/utils/kenwood-cat-session';
import type { LoadedRadioConfig } from '~/utils/radio-catalog-db';
import { memoryFileDisplayName } from '~/utils/radio-memory-file';
import { isTauriRuntime, saveJsonFileWithPicker } from '~/utils/radio-memory-file-io';
import { releaseSerialPortHold } from '~/utils/serial-idle-hold';
import {
  defaultSerialLogFileName,
  serializeSerialLogFile,
  serialLogEntryCount,
} from '~/utils/serial-log-file';
import { showRadioErrorToast } from '~/composables/useRadioErrorToast';
import { radioErrorContextFromRadio } from '~/utils/radio-error-context';
import { createRadioErrorReport, type RadioErrorReport } from '~/utils/radio-error-report';

const logger = new LogLayer({
  transport: [
    new ConsoleTransport({
      logger: console,
      level: 'debug',
    }),
  ],
});

interface CatRuntime {
  session: KenwoodCatSession;
  traffic: ReturnType<typeof createCatSerialLog>;
  commandQueue: Promise<void>;
  pollTimer?: ReturnType<typeof setInterval>;
}

const runtimes = new Map<string, CatRuntime>();

/** UI copy of one live CAT radio. The Kenwood session object stays in `runtimes`. */
export interface CatLiveRadio {
  port: string;
  radio: RadioId;
  status: CatStatus;
  busy: boolean;
  error: string | null;
  serialLog: CatSerialLogSnapshot;
}

export function useCat() {
  const toast = useToast();
  const { lockedPorts, setLockedPorts } = useCatPortLock();
  const liveRadios = useState<CatLiveRadio[]>('cat-live-radios', () => []);
  const connecting = useState('cat-connecting', () => false);
  const error = useState<string | null>('cat-error', () => null);
  const failedConnectLog = useState<CatSerialLogSnapshot | undefined>('cat-failed-log', () => undefined);
  const failedConnectRadio = useState<RadioId | undefined>('cat-failed-radio', () => undefined);
  const failedConnectPort = useState<string | undefined>('cat-failed-port', () => undefined);
  const failedConnectReport = useState<RadioErrorReport | undefined>('cat-failed-report', () => undefined);
  const debugLogging = useState('cat-debug-logging', () => false);

  const connected = computed(() => liveRadios.value.length > 0);

  function syncLockedPorts(): void {
    setLockedPorts(liveRadios.value.map((radio) => radio.port));
  }

  function patchLiveRadio(port: string, patch: Partial<CatLiveRadio>): void {
    liveRadios.value = liveRadios.value.map((radio) => (radio.port === port ? { ...radio, ...patch } : radio));
  }

  function startPolling(port: string): void {
    const runtime = runtimes.get(port);

    if (!runtime) {
      return;
    }

    stopPolling(port);
    runtime.pollTimer = setInterval(() => {
      void poll(port);
    }, CAT_POLL_INTERVAL_MS);
  }

  function stopPolling(port: string): void {
    const runtime = runtimes.get(port);

    if (runtime?.pollTimer !== undefined) {
      clearInterval(runtime.pollTimer);
      runtime.pollTimer = undefined;
    }
  }

  async function connect(path: string, radio: LoadedRadioConfig, baudRate: number): Promise<void> {
    if (!isTauriRuntime()) {
      error.value = 'CAT control requires the HamBench desktop app.';
      return;
    }

    if (!radioSupportsLiveCat(radio)) {
      error.value = `${radio.id.name} does not declare live control. Clone-only radios stay on the Radio page.`;
      return;
    }

    if (runtimes.has(path)) {
      await disconnect(path);
    }

    connecting.value = true;
    error.value = null;
    failedConnectRadio.value = radio.id;
    failedConnectPort.value = path;
    const publishTraffic = (): void => {
      if (!traffic.isEnabled()) {
        return;
      }

      const snapshot = traffic.snapshot({ commitPending: false });
      const live = liveRadios.value.find((item) => item.port === path);

      if (live) {
        patchLiveRadio(path, { serialLog: snapshot });
      } else {
        failedConnectLog.value = snapshot;
      }
    };

    const traffic = createCatSerialLog(undefined, { onFlushed: publishTraffic });
    failedConnectLog.value = traffic.snapshot();

    let transport: CatTransport | undefined;

    try {
      const profile = kenwoodCatProfileFromConfig(radio.cat);
      await releaseSerialPortHold();
      transport = await openKenwoodCatSerialTransport(path, radio.serialConfig, baudRate, (direction, data) => {
        if (!traffic.isEnabled()) {
          return;
        }

        traffic.append(direction, data);
      });
      const nextSession = new KenwoodCatSession({
        transport,
        profile,
      });

      const status = await nextSession.connect();

      runtimes.set(path, {
        session: nextSession,
        traffic,
        commandQueue: Promise.resolve(),
      });
      liveRadios.value = [
        ...liveRadios.value.filter((item) => item.port !== path),
        {
          port: path,
          radio: radio.id,
          status,
          busy: false,
          error: null,
          serialLog: traffic.snapshot(),
        },
      ];
      syncLockedPorts();
      failedConnectLog.value = undefined;
      failedConnectRadio.value = undefined;
      failedConnectPort.value = undefined;
      failedConnectReport.value = undefined;
      traffic.setEnabled(debugLogging.value);
      startPolling(path);
      toast.add({
        title: 'CAT connected',
        description: status.radioIdentity || radio.id.name,
        color: 'success',
        icon: 'i-lucide-cable',
      });
    } catch (cause) {
      if (transport) {
        await transport.close().catch(() => undefined);
      }

      const message = cause instanceof Error ? cause.message : 'Failed to open CAT session';
      error.value = message;
      let report = await createRadioErrorReport(
        radioErrorContextFromRadio('cat', 'connect', {
          radioId: radio.id,
          config: radio,
          port: path,
        }),
        cause,
      );
      const supplement = aprsKissOnHandshakeSupplement(radio, cause);

      if (supplement) {
        report = { ...report, summary: `${report.summary} ${supplement}` };
      }

      failedConnectReport.value = report;

      showRadioErrorToast(toast, logger, {
        title: 'Could not connect CAT',
        report,
        logMessage: 'CAT connect failed',
      });
    } finally {
      connecting.value = false;
    }
  }

  /**
   * Close one CAT session, or every session when `port` is omitted.
   */
  async function disconnect(port?: string): Promise<void> {
    const ports = port === undefined ? [...runtimes.keys()] : [port];

    for (const path of ports) {
      stopPolling(path);
      const runtime = runtimes.get(path);
      const live = liveRadios.value.find((radio) => radio.port === path);

      if (runtime) {
        runtime.traffic.finalize();
        if (live) {
          patchLiveRadio(path, { serialLog: runtime.traffic.snapshot() });
        }
      }

      runtimes.delete(path);
      liveRadios.value = liveRadios.value.filter((radio) => radio.port !== path);

      if (!runtime) {
        continue;
      }

      try {
        await runtime.session.disconnect();
      } catch (cause) {
        logger.withError(cause).warn('CAT disconnect failed');
      }
    }

    syncLockedPorts();
    error.value = null;
  }

  async function poll(port: string): Promise<void> {
    const runtime = runtimes.get(port);
    const live = liveRadios.value.find((radio) => radio.port === port);

    if (!runtime || !live || live.busy || runtime.session.status?.transmitting) {
      return;
    }

    try {
      const status = await runtime.session.poll();
      patchLiveRadio(port, { status, error: null });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'CAT poll failed';
      patchLiveRadio(port, { error: message });
      logger.withError(cause).warn('CAT poll failed');
    }
  }

  async function setFrequency(port: string, band: CatVfo['band'], frequencyHz: number): Promise<void> {
    await runCommand(port, (session) => session.setFrequency(band, frequencyHz));
  }

  async function setMode(port: string, band: CatVfo['band'], mode: string): Promise<void> {
    await runCommand(port, (session) => session.setMode(band, mode));
  }

  async function setPower(port: string, band: CatVfo['band'], power: string): Promise<void> {
    await runCommand(port, (session) => session.setPower(band, power));
  }

  async function setTransmit(port: string, transmit: boolean): Promise<void> {
    await runCommand(port, (session) => session.setTransmit(transmit));
  }

  async function setControlBand(port: string, band: CatVfo['band']): Promise<void> {
    await runCommand(port, (session) => session.setControlBand(band));
  }

  async function swapVfos(port: string): Promise<void> {
    const radio = liveRadios.value.find((entry) => entry.port === port);

    if (!radio || radio.status.vfos.length < 2) {
      return;
    }

    const [a, b] = radio.status.vfos;

    if (!a || !b) {
      return;
    }

    await setFrequency(port, a.band, b.frequencyHz);
    await setFrequency(port, b.band, a.frequencyHz);

    if (a.mode !== b.mode) {
      if ((a.modes ?? radio.status.modes).includes(b.mode)) {
        await setMode(port, a.band, b.mode);
      }

      if ((b.modes ?? radio.status.modes).includes(a.mode)) {
        await setMode(port, b.band, a.mode);
      }
    }

    await poll(port);
  }

  async function runCommand(
    port: string,
    action: (session: KenwoodCatSession) => Promise<CatStatus>,
  ): Promise<void> {
    const runtime = runtimes.get(port);

    if (!runtime) {
      return;
    }

    const work = runtime.commandQueue.then(async () => {
      patchLiveRadio(port, { busy: true });

      try {
        const status = await action(runtime.session);
        patchLiveRadio(port, { status, busy: false, error: null });
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : 'CAT command failed';
        patchLiveRadio(port, { busy: false, error: message });
        logger.withError(cause).error('CAT command failed');
        toast.add({
          title: 'CAT command failed',
          description: message,
          color: 'error',
          icon: 'i-lucide-circle-alert',
        });
      }
    });

    runtime.commandQueue = work.catch(() => undefined);
    await work;
  }

  /**
   * Turn live serial capture on or off for every CAT session.
   *
   * Connect always records the handshake. After that, frames are stored only
   * while capture is on so a long session does not grow without bound.
   */
  function setDebugLogging(enabled: boolean): void {
    debugLogging.value = enabled;

    for (const runtime of runtimes.values()) {
      runtime.traffic.setEnabled(enabled);
    }
  }

  /**
   * Drop the Debug tab buffer for one session without disconnecting.
   */
  function clearSerialLog(port?: string): void {
    if (port === 'failed' || (!port && liveRadios.value.length === 0)) {
      failedConnectLog.value = undefined;
      return;
    }

    const path = port ?? liveRadios.value[0]?.port;

    if (!path) {
      failedConnectLog.value = undefined;
      return;
    }

    const runtime = runtimes.get(path);

    if (!runtime) {
      return;
    }

    runtime.traffic.clear();
    patchLiveRadio(path, { serialLog: runtime.traffic.snapshot() });
  }

  async function saveSerialLog(port?: string): Promise<void> {
    const failed = port === 'failed' || (!port && liveRadios.value.length === 0);
    const live = failed ? undefined : port ? liveRadios.value.find((radio) => radio.port === port) : liveRadios.value[0];
    const captured = live?.serialLog ?? failedConnectLog.value;
    const radioId = live?.radio ?? failedConnectRadio.value;
    const serialPortPath = live?.port ?? failedConnectPort.value;
    const entryCount = serialLogEntryCount(captured);

    if (!captured || entryCount === 0) {
      toast.add({
        title: 'No serial log',
        description: 'Connect CAT to capture serial traffic.',
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
      return;
    }

    try {
      const contents = serializeSerialLogFile({
        operation: 'cat',
        radioId,
        serialPortPath,
        log: captured,
      });
      const destination = await saveJsonFileWithPicker(contents, defaultSerialLogFileName('cat', radioId), {
        title: 'Save Serial Log',
        filterName: 'Serial Log',
      });

      if (destination === undefined) {
        return;
      }

      toast.add({
        title: 'Serial log saved',
        description: `${memoryFileDisplayName(destination)} · ${entryCount} frames`,
        color: 'success',
        icon: 'i-lucide-file-text',
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to save serial log';
      logger.withError(cause).error('Failed to save CAT serial log');
      toast.add({
        title: 'Could not save serial log',
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
    }
  }

  function seedDevFixture(radio: CatLiveRadio): void {
    if (!import.meta.dev) {
      return;
    }

    const rest = liveRadios.value.filter((entry) => entry.port !== radio.port);
    liveRadios.value = [...rest, radio];
  }

  return {
    liveRadios,
    connecting,
    error,
    connected,
    lockedPorts,
    failedConnectLog,
    failedConnectRadio,
    failedConnectPort,
    failedConnectReport,
    debugLogging,
    connect,
    disconnect,
    poll,
    setFrequency,
    setMode,
    setPower,
    setTransmit,
    setControlBand,
    swapVfos,
    setDebugLogging,
    clearSerialLog,
    saveSerialLog,
    seedDevFixture,
  };
}
