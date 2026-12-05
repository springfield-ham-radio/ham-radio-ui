import { EventEmitter } from './event-emitter';
import {
  ClearBuffer,
  DataBits,
  FlowControl,
  Parity,
  SerialPort as TauriSerialPort,
  StopBits,
  type SerialportOptions,
  type WatchHandle,
} from 'tauri-plugin-serialplugin-api';
import { trackSerialPathClose, waitForSerialPathClose } from '~/utils/serial-port-path-close';
import {
  formatSerialPortOpenError,
  isPortMissingError,
  isSerialPortPathAvailable,
  waitForSerialPortPathAvailable,
} from '~/utils/serial-port-reconnect';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import { followSnifferBaud } from '~/utils/sniffer-baud-follow';

type WriteCallback = (error?: Error | null) => void;
type PipedDestination = { write: (chunk: Buffer) => unknown };
type UpdateOptions = { baudRate?: number };

/**
 * Batch coalescing window for `watch` (`serialDataFlushIntervalMs` / `timeout`).
 * The plugin default is 20 ms; we request 1 ms.
 */
const SERIAL_LISTENER_FLUSH_MS = 1;

/**
 * `WatchOptions.size` is both the hub read chunk and the flush threshold
 * (`buffer.len() >= read_size`). The plugin default is 1024. Kenwood TH-D74
 * clone blocks return a 261-byte `W`; match that frame so each block is one
 * hub read and one Tauri event batch instead of one event per byte.
 */
const SERIAL_WATCH_READ_SIZE = 261;

/**
 * Programming cables power the radio interface from DTR/RTS. The first Windows
 * open often frames that edge as a 0x00, which a UV-5R handshake will treat as
 * its ACK. Wait for the edge to finish, then drop anything already received.
 */
const SERIAL_OPEN_SETTLE_MS = 300;
const SERIAL_OPEN_DRAIN_MS = 20;

/**
 * Host open reads before `watch`. Plugin 3.0.7 `attach_watch` clears the hub
 * idle buffer (`attach_watch_clears_idle`). `read_binary` fills until its
 * timeout, so one call returns about one timeout of bytes and a timeout with
 * no bytes is not the end of a sign-on. Stopping there and then calling
 * `watch` deletes the bytes that arrive in the handoff. Read for the whole
 * window. The passive monitor does not use this path.
 */
export const HOST_STARTUP_READ_WINDOW_MS = 250;
export const HOST_STARTUP_QUIET_MS = 30;
const HOST_STARTUP_READ_SIZE = 4096;

function isQuietRead(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /no data|timed out|timeout/i.test(message);
}

/**
 * Read bytes the serial hub has already taken, for the whole window.
 * A quiet read is the plugin timeout and does not end the read: the next
 * bytes would otherwise sit in the idle buffer and be deleted when `watch`
 * attaches. Any other failure is rethrown.
 */
export async function collectBytesBeforeWatch(
  readBinary: (options: { timeout: number; size: number }) => Promise<Uint8Array | number[]>,
  options?: {
    windowMs?: number;
    quietMs?: number;
    size?: number;
    now?: () => number;
    stopped?: () => boolean;
  },
): Promise<Uint8Array> {
  const windowMs = options?.windowMs ?? HOST_STARTUP_READ_WINDOW_MS;
  const quietMs = options?.quietMs ?? HOST_STARTUP_QUIET_MS;
  const size = options?.size ?? HOST_STARTUP_READ_SIZE;
  const now = options?.now ?? Date.now;
  const started = now();
  const parts: Uint8Array[] = [];

  while (!options?.stopped?.() && now() - started < windowMs) {
    let chunk: Uint8Array;

    try {
      const raw = await readBinary({ timeout: quietMs, size });
      chunk = raw instanceof Uint8Array ? raw : Uint8Array.from(raw);
    } catch (error) {
      if (!isQuietRead(error)) {
        throw error;
      }

      continue;
    }

    if (chunk.length === 0) {
      continue;
    }

    parts.push(chunk);
  }

  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const merged = new Uint8Array(total);
  let offset = 0;

  for (const part of parts) {
    merged.set(part, offset);
    offset += part.length;
  }

  return merged;
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function toDataBits(value: number | undefined): DataBits {
  switch (value) {
    case 5:
      return DataBits.Five;
    case 6:
      return DataBits.Six;
    case 7:
      return DataBits.Seven;
    default:
      return DataBits.Eight;
  }
}

function toStopBits(value: number | undefined): StopBits {
  return value === 2 ? StopBits.Two : StopBits.One;
}

function toParity(value: string | undefined): Parity {
  if (value === 'odd') {
    return Parity.Odd;
  }

  if (value === 'even') {
    return Parity.Even;
  }

  return Parity.None;
}

function toBytes(data: Uint8Array | Buffer | number[] | string): Uint8Array {
  if (typeof data === 'string') {
    return new TextEncoder().encode(data);
  }

  if (data instanceof Uint8Array) {
    return data;
  }

  return Uint8Array.from(data);
}

/**
 * Node-serialport compatible wrapper around tauri-plugin-serialplugin.
 *
 * ham-radio-driver expects an EventEmitter with pipe/write/close/isOpen/update.
 */
export class TauriNodeSerialPort extends EventEmitter {
  isOpen = false;

  private readonly path: string;
  private readonly tauriPort: TauriSerialPort;
  private readonly rts: boolean;
  private readonly dtr: boolean;
  private readonly rtsManagedByDriver: boolean;
  private watchHandle: WatchHandle | undefined;
  private pipedDestination: PipedDestination | undefined;
  private pipedHandler: ((chunk: Buffer) => void) | undefined;
  private discardRx = false;
  private readonly retainIncoming: boolean;
  private readonly requestedBaudRate: number;
  private virtualOpen = false;
  private openGeneration = 0;
  private closingPromise: Promise<void> | undefined;

  constructor(options: {
    path: string;
    baudRate: number;
    dataBits?: number;
    stopBits?: number;
    parity?: string;
    rtscts?: boolean;
    /** Overrides `rtscts` when the TNC command `XFLOW` calls for software or hardware flow control. */
    flowControl?: 'none' | 'software' | 'hardware';
    rts?: boolean;
    dtr?: boolean;
    /**
     * Hardware RTS/CTS owns the RTS pin. Do not ioctl it low after open:
     * on the TM-D710 panel MPU, PC CTS is the UART inhibit input.
     */
    rtsManagedByDriver?: boolean;
    /**
     * Keep bytes that arrive while the port is opening.
     * The passive monitor leaves this off. That path drops the first fraction
     * of a second and clears the input buffer, which is the programming-cable
     * behavior already verified for menu 604. The host listener sets it so a
     * TNC banner is read out of the hub before `watch` clears that buffer.
     */
    retainIncoming?: boolean;
  }) {
    super();

    this.path = options.path;
    this.requestedBaudRate = options.baudRate;
    this.rts = options.rts ?? true;
    this.dtr = options.dtr ?? true;
    this.rtsManagedByDriver = options.rtsManagedByDriver === true;
    this.retainIncoming = options.retainIncoming === true;

    const serialOptions: SerialportOptions = {
      path: options.path,
      baudRate: options.baudRate,
      dataBits: toDataBits(options.dataBits),
      stopBits: toStopBits(options.stopBits),
      parity: toParity(options.parity),
      flowControl:
        options.flowControl === 'software'
          ? FlowControl.Software
          : options.flowControl === 'hardware' || options.rtscts
            ? FlowControl.Hardware
            : FlowControl.None,
      serialDataFlushIntervalMs: SERIAL_LISTENER_FLUSH_MS,
      size: SERIAL_WATCH_READ_SIZE,
    };

    this.tauriPort = new TauriSerialPort(serialOptions);
    void this.openPort();
  }

  pipe<T extends PipedDestination>(destination: T): T {
    this.unpipe();

    const handler = (chunk: Buffer) => {
      destination.write(chunk);
    };

    this.pipedDestination = destination;
    this.pipedHandler = handler;
    this.on('data', handler);
    return destination;
  }

  unpipe<T extends PipedDestination>(destination?: T): this {
    if (!this.pipedHandler) {
      return this;
    }

    if (destination !== undefined && destination !== this.pipedDestination) {
      return this;
    }

    this.off('data', this.pipedHandler);
    this.pipedHandler = undefined;
    this.pipedDestination = undefined;
    return this;
  }

  write(data: Uint8Array | Buffer | number[] | string, encodingOrCallback?: BufferEncoding | WriteCallback, callback?: WriteCallback): boolean {
    const done = typeof encodingOrCallback === 'function' ? encodingOrCallback : callback;

    void this.writeCommitted(data)
      .then(() => done?.(null))
      .catch((error: unknown) => {
        const writeError = error instanceof Error ? error : new Error(String(error));
        this.emit('error', writeError);
        done?.(writeError);
      });

    return true;
  }

  /**
   * Wait until `write_binary` returns.
   *
   * `write()` above returns true before that IPC finishes, which is the
   * node-serialport shape the radio driver uses. The host session has to wait:
   * plugin 3.0.9 `write_all` reports the buffer length after the kernel
   * `write()` accepts it, and it does not call `tcdrain`. A returned count is
   * not a radio echo.
   */
  writeCommitted(data: Uint8Array | Buffer | number[] | string): Promise<number> {
    const bytes = toBytes(data);

    return this.tauriPort.writeBinary(bytes).then((accepted) => {
      if (accepted !== bytes.length) {
        throw new Error(`Serial plugin accepted ${accepted} of ${bytes.length} bytes.`);
      }

      return accepted;
    });
  }

  close(callback?: WriteCallback): void {
    const closing = this.startClose();
    void closing
      .then(() => callback?.(null))
      .catch((error: unknown) => {
        const closeError = error instanceof Error ? error : new Error(String(error));
        callback?.(closeError);
      });
  }

  /**
   * node-serialport `update({ baudRate })` — switches rate on the open handle without close/reopen.
   */
  update(options: UpdateOptions, callback?: WriteCallback): void | Promise<void> {
    const promise = this.applyBaudUpdate(options);

    if (callback) {
      void promise
        .then(() => callback(null))
        .catch((error: unknown) => {
          const updateError = error instanceof Error ? error : new Error(String(error));
          this.emit('error', updateError);
          callback(updateError);
        });
      return;
    }

    return promise.catch((error: unknown) => {
      const updateError = error instanceof Error ? error : new Error(String(error));
      this.emit('error', updateError);
      throw updateError;
    });
  }

  private async applyBaudUpdate(options: UpdateOptions): Promise<void> {
    if (!this.isOpen) {
      throw new Error('Port is not open');
    }

    if (options.baudRate === undefined) {
      throw new Error('baudRate is required');
    }

    const baudRate = options.baudRate;
    await followSnifferBaud(this.path, baudRate, { reason: 'update' });

    if (this.virtualOpen) {
      return;
    }

    await this.tauriPort.setBaudRate(baudRate);
    this.tauriPort.options.baudRate = baudRate;
    await this.applyControlLines();
  }

  private async resolveVirtualOpen(): Promise<boolean> {
    if (!isTauriRuntime()) {
      return false;
    }

    try {
      const { classifySerialPath } = await import('~/utils/sniffer-local');
      const classified = await classifySerialPath(this.path);
      return classified.virtualPath;
    } catch {
      return false;
    }
  }

  private async applyControlLines(): Promise<void> {
    try {
      await this.tauriPort.writeDataTerminalReady(this.dtr);
    } catch (error) {
      if (!this.virtualOpen) {
        throw error;
      }
    }

    if (this.rtsManagedByDriver) {
      return;
    }

    try {
      await this.tauriPort.writeRequestToSend(this.rts);
    } catch (error) {
      if (!this.virtualOpen) {
        throw error;
      }
    }
  }

  private async openPort(): Promise<void> {
    const generation = ++this.openGeneration;

    try {
      this.virtualOpen = await this.resolveVirtualOpen();

      await waitForSerialPathClose(this.path);
      await this.waitForPathThenOpen(generation);
      await this.applyControlLines();

      if (generation !== this.openGeneration) {
        return;
      }

      try {
        await followSnifferBaud(this.path, this.requestedBaudRate, { reason: 'open' });
      } catch (error) {
        if (generation !== this.openGeneration) {
          return;
        }

        await this.startClose();
        const openError = error instanceof Error ? error : new Error(String(error));
        this.discardRx = false;
        this.emit(
          'error',
          isPortMissingError(openError) ? formatSerialPortOpenError(this.path, openError) : openError,
        );
        return;
      }

      if (generation !== this.openGeneration) {
        return;
      }

      let startup = new Uint8Array();

      if (this.retainIncoming) {
        startup = await collectBytesBeforeWatch((readOptions) => this.tauriPort.readBinary(readOptions), {
          stopped: () => generation !== this.openGeneration,
        });
      }

      if (generation !== this.openGeneration) {
        return;
      }

      this.discardRx = !this.retainIncoming;
      this.watchHandle = await this.tauriPort.watch(
        {
          onData: (incoming) => {
            if (this.discardRx) {
              return;
            }

            this.emit('data', toBuffer(incoming));
          },
          onError: (message) => {
            this.emit('error', new Error(message));
          },
          onDisconnect: (reason) => {
            this.handleDisconnect(reason);
          },
        },
        {
          decode: false,
          timeout: SERIAL_LISTENER_FLUSH_MS,
          serialDataFlushIntervalMs: SERIAL_LISTENER_FLUSH_MS,
          size: SERIAL_WATCH_READ_SIZE,
        },
      );
      if (!this.retainIncoming) {
        await delay(SERIAL_OPEN_SETTLE_MS);

        if (generation !== this.openGeneration) {
          return;
        }

        await this.tauriPort.clearBuffer(ClearBuffer.Input).catch(() => undefined);
        await delay(SERIAL_OPEN_DRAIN_MS);

        if (generation !== this.openGeneration) {
          return;
        }
      }

      this.discardRx = false;

      if (startup.length > 0 && generation === this.openGeneration) {
        this.emit('data', Buffer.from(startup));
      }

      this.isOpen = true;
      this.emit('open');
    } catch (error) {
      if (generation !== this.openGeneration) {
        return;
      }

      const openError = error instanceof Error ? error : new Error(String(error));
      this.discardRx = false;
      this.emit(
        'error',
        isPortMissingError(openError) ? formatSerialPortOpenError(this.path, openError) : openError,
      );
    }
  }

  private async waitForPathThenOpen(generation: number): Promise<void> {
    if (!(await isSerialPortPathAvailable(this.path))) {
      await waitForSerialPortPathAvailable(this.path);
    }

    if (generation !== this.openGeneration) {
      return;
    }

    try {
      await this.tauriPort.open();
    } catch (error) {
      if (!isPortMissingError(error)) {
        throw error;
      }

      await waitForSerialPortPathAvailable(this.path);

      if (generation !== this.openGeneration) {
        return;
      }

      await this.tauriPort.open();
    }
  }

  private handleDisconnect(reason: string): void {
    this.watchHandle = undefined;
    this.unpipe();

    if (!this.isOpen && !this.closingPromise) {
      return;
    }

    this.isOpen = false;
    this.startClose({ omitControlLines: true });
    this.emit('error', new Error(reason || 'Serial port disconnected'));
  }

  private startClose(options?: { omitControlLines?: boolean }): Promise<void> {
    if (this.closingPromise) {
      return this.closingPromise;
    }

    this.closingPromise = this.closePort(options).finally(() => {
      this.closingPromise = undefined;
    });
    trackSerialPathClose(this.path, this.closingPromise);
    return this.closingPromise;
  }

  private async closePort(options?: { omitControlLines?: boolean }): Promise<void> {
    this.openGeneration += 1;
    this.discardRx = false;
    this.unpipe();
    const handle = this.watchHandle;
    this.watchHandle = undefined;

    if (handle) {
      await handle.unwatch().catch(() => undefined);
    }

    if (!options?.omitControlLines) {
      await this.tauriPort.writeDataTerminalReady(false).catch(() => undefined);

      if (!this.rtsManagedByDriver) {
        await this.tauriPort.writeRequestToSend(false).catch(() => undefined);
      }
    }

    try {
      await this.tauriPort.close();
    } catch {
      await TauriSerialPort.forceClose(this.path).catch(() => undefined);
    }

    this.isOpen = false;
  }
}

function toBuffer(incoming: unknown): Buffer {
  if (incoming instanceof Uint8Array) {
    return Buffer.from(incoming);
  }

  if (Array.isArray(incoming)) {
    return Buffer.from(incoming as number[]);
  }

  if (typeof incoming === 'string') {
    return Buffer.from(incoming, 'binary');
  }

  if (incoming && typeof incoming === 'object' && 'data' in incoming) {
    return toBuffer((incoming as { data: unknown }).data);
  }

  return Buffer.from([]);
}
