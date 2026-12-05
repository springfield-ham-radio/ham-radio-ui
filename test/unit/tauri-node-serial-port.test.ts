import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SendReceiveOperation } from '@springfield/ham-radio-driver/dist/utils/protocol-operations.js';
import { createLoggingSerialPort, SerialLogger } from '@springfield/ham-radio-driver/dist/utils/serial-logger.js';
import type { ProtocolContext } from '@springfield/ham-radio-driver/dist/protocol-context.js';
import { collectBytesBeforeWatch, TauriNodeSerialPort } from '../../app/utils/tauri-node-serial-port.ts';
import { resetSerialPathCloseTracking } from '../../app/utils/serial-port-path-close.ts';
import { resetSerialPortReconnectHooks } from '../../app/utils/serial-port-reconnect.ts';

const tauriInstances: MockTauriSerialPort[] = [];
const openCalls: string[] = [];
let closeDelayMs = 0;
let listedPorts: string[] = ['/dev/test'];
let openFailUntilAttempt = 0;
let openAttempt = 0;
let startupReads: Uint8Array[] = [];
const portCallOrder: string[] = [];
let unwatchDelayMs = 0;
let capturedWatchHandlers:
  | {
      onData: (incoming: unknown) => void;
      onError: (message: string) => void;
      onDisconnect: (reason: string) => void;
    }
  | undefined;
let capturedWatchOptions: Record<string, unknown> | undefined;
const forceCloseCalls: string[] = [];
const followSnifferBaud = vi.fn(async () => undefined);

class MockTauriSerialPort {
  isOpen = false;
  options: {
    path: string;
    baudRate: number;
    size?: number;
    serialDataFlushIntervalMs?: number;
    timeout?: number;
  };

  constructor(options: { path: string; baudRate: number; size?: number; serialDataFlushIntervalMs?: number; timeout?: number }) {
    this.options = { ...options };
  }

  open = vi.fn(async () => {
    if (!this.options.baudRate) {
      throw new Error('baudRate cannot be empty');
    }

    openAttempt += 1;
    if (openAttempt <= openFailUntilAttempt) {
      throw new Error('No such file or directory');
    }

    openCalls.push(this.options.path);
    this.isOpen = true;
  });
  setBaudRate = vi.fn(async (baudRate: number) => {
    this.options.baudRate = baudRate;
  });
  writeDataTerminalReady = vi.fn(async () => undefined);
  writeRequestToSend = vi.fn(async () => undefined);
  watch = vi.fn(async (handlers: typeof capturedWatchHandlers, options?: Record<string, unknown>) => {
    portCallOrder.push('watch');
    capturedWatchHandlers = handlers;
    capturedWatchOptions = options;
    return {
      unwatch: vi.fn(async () => {
        if (unwatchDelayMs > 0) {
          await new Promise((resolve) => {
            setTimeout(resolve, unwatchDelayMs);
          });
        }
      }),
    };
  });
  readBinary = vi.fn(async () => {
    portCallOrder.push('read');
    const next = startupReads.shift();

    if (!next) {
      throw new Error('no data received within 30 ms');
    }

    return next;
  });
  clearBuffer = vi.fn(async () => undefined);
  writeBinary = vi.fn(async () => 0);
  close = vi.fn(async () => {
    if (closeDelayMs > 0) {
      await new Promise((resolve) => {
        setTimeout(resolve, closeDelayMs);
      });
    }
    this.isOpen = false;
  });
}

vi.mock('../../app/utils/radio-memory-file-io.ts', () => ({
  isTauriRuntime: () => true,
}));

vi.mock('../../app/utils/sniffer-baud-follow.ts', () => ({
  followSnifferBaud: (...args: unknown[]) => {
    const options = args[2] as { reason?: string } | undefined;
    portCallOrder.push(`follow-${options?.reason ?? 'unknown'}`);
    return followSnifferBaud(...args);
  },
}));

vi.mock('../../app/utils/sniffer-local.ts', () => ({
  classifySerialPath: vi.fn(async (path: string) => ({
    virtualPath: path.startsWith('/dev/ttys') || path.startsWith('/dev/pts/'),
    exists: true,
    canonical: path,
  })),
}));

vi.mock('tauri-plugin-serialplugin-api', () => ({
  ClearBuffer: { Input: 'input' },
  DataBits: { Five: 5, Six: 6, Seven: 7, Eight: 8 },
  FlowControl: { Hardware: 'hardware', None: 'none' },
  Parity: { Odd: 'odd', Even: 'even', None: 'none' },
  StopBits: { One: 1, Two: 2 },
  SerialPort: Object.assign(
    vi.fn(function MockSerialPort(options: {
      path: string;
      baudRate: number;
      size?: number;
      serialDataFlushIntervalMs?: number;
      timeout?: number;
    }) {
      const instance = new MockTauriSerialPort(options);
      tauriInstances.push(instance);
      return instance;
    }),
    {
      available_ports: vi.fn(async () =>
        Object.fromEntries(listedPorts.map((path) => [path, 'USB Serial'])),
      ),
      forceClose: vi.fn(async (path: string) => {
        forceCloseCalls.push(path);
      }),
    },
  ),
}));

async function openAdapterPort(options?: { path?: string; dtr?: boolean; rts?: boolean }): Promise<{
  port: TauriNodeSerialPort;
  tauri: MockTauriSerialPort;
}> {
  vi.useFakeTimers();
  tauriInstances.length = 0;
  openCalls.length = 0;
  closeDelayMs = 0;
  listedPorts = [options?.path ?? '/dev/test'];
  openFailUntilAttempt = 0;
  openAttempt = 0;
  startupReads = [];
  const port = new TauriNodeSerialPort({
    path: options?.path ?? '/dev/test',
    baudRate: 9600,
    dtr: options?.dtr ?? true,
    rts: options?.rts ?? true,
  });
  await vi.runAllTimersAsync();
  await Promise.resolve();

  const tauri = tauriInstances[0];
  if (!tauri) {
    throw new Error('Expected mocked Tauri serial port instance');
  }

  await new Promise<void>((resolve) => {
    if (port.isOpen) {
      resolve();
      return;
    }
    port.once('open', () => resolve());
  });

  vi.useRealTimers();
  return { port, tauri };
}

describe('TauriNodeSerialPort sniffer baud follow', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    followSnifferBaud.mockReset();
    followSnifferBaud.mockResolvedValue(undefined);
    tauriInstances.length = 0;
    resetSerialPathCloseTracking();
    resetSerialPortReconnectHooks();
  });

  it('should call follow before setBaudRate on a real serial path', async () => {
    const { port, tauri } = await openAdapterPort({ path: '/dev/cu.usbmodem1' });
    followSnifferBaud.mockClear();
    tauri.setBaudRate.mockClear();

    await port.update({ baudRate: 57600 });

    expect(followSnifferBaud).toHaveBeenCalledWith('/dev/cu.usbmodem1', 57600, { reason: 'update' });
    expect(followSnifferBaud.mock.invocationCallOrder[0]).toBeLessThan(tauri.setBaudRate.mock.invocationCallOrder[0]!);
    expect(tauri.setBaudRate).toHaveBeenCalledWith(57600);
  });

  it('should call follow on virtual PTY paths without setBaudRate', async () => {
    const { port, tauri } = await openAdapterPort({ path: '/dev/ttys000' });
    followSnifferBaud.mockClear();
    tauri.setBaudRate.mockClear();

    await port.update({ baudRate: 57600 });

    expect(followSnifferBaud).toHaveBeenCalledWith('/dev/ttys000', 57600, { reason: 'update' });
    expect(tauri.setBaudRate).not.toHaveBeenCalled();
  });

  it('should sync baud on open before watch and skip setBaudRate on virtual paths', async () => {
    tauriInstances.length = 0;
    portCallOrder.length = 0;
    listedPorts = ['/dev/ttys000'];
    followSnifferBaud.mockClear();

    const port = new TauriNodeSerialPort({ path: '/dev/ttys000', baudRate: 9600, dtr: true, rts: true });
    await vi.waitFor(() => expect(port.isOpen).toBe(true));

    expect(followSnifferBaud).toHaveBeenCalledWith('/dev/ttys000', 9600, { reason: 'open' });
    expect(portCallOrder.indexOf('follow-open')).toBeLessThan(portCallOrder.indexOf('watch'));
  });

  it('should reject open when baud follow fails', async () => {
    tauriInstances.length = 0;
    listedPorts = ['/dev/ttys000'];
    followSnifferBaud.mockRejectedValueOnce(new Error('capture not running'));

    const errors: Error[] = [];
    const port = new TauriNodeSerialPort({ path: '/dev/ttys000', baudRate: 9600, dtr: true, rts: true });
    port.on('error', (error: Error) => errors.push(error));

    await vi.waitFor(() => expect(errors.length).toBeGreaterThan(0));
    expect(port.isOpen).toBe(false);
    const tauri = tauriInstances[0];
    expect(tauri?.close).toHaveBeenCalled();
    expect(errors[0]?.message).toContain('capture not running');
  });

  it('should reject update when baud follow fails and skip setBaudRate', async () => {
    const { port, tauri } = await openAdapterPort({ path: '/dev/cu.usbmodem1' });
    followSnifferBaud.mockRejectedValueOnce(new Error('Start capture'));

    await expect(port.update({ baudRate: 57600 })).rejects.toThrow('Start capture');
    expect(tauri.setBaudRate).not.toHaveBeenCalled();
  });

  it('should run driver setBaudRate through follow on a registered path', async () => {
    const { port, tauri } = await openAdapterPort({ path: '/dev/ttys000' });
    followSnifferBaud.mockClear();
    tauri.setBaudRate.mockClear();

    const context = {
      port: port as ProtocolContext['port'],
      variables: new Map<string, unknown>(),
      memoryConfig: { segments: {} },
      memoryBuffer: new Uint8Array(0),
      bufferOffset: 0,
      logger: { debug: vi.fn() },
      progressIndicator: { isCanceled: false },
    } as ProtocolContext;

    await new SendReceiveOperation().execute({ setBaudRate: 57600 }, context);
    expect(followSnifferBaud).toHaveBeenCalled();
    expect(tauri.setBaudRate).not.toHaveBeenCalled();
  });
});

describe('TauriNodeSerialPort.update', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    followSnifferBaud.mockReset();
    followSnifferBaud.mockResolvedValue(undefined);
    tauriInstances.length = 0;
    openCalls.length = 0;
    closeDelayMs = 0;
    unwatchDelayMs = 0;
    capturedWatchHandlers = undefined;
    capturedWatchOptions = undefined;
    forceCloseCalls.length = 0;
    resetSerialPathCloseTracking();
    resetSerialPortReconnectHooks();
  });

  it('should set baud rate and re-assert DTR/RTS without open-path delays', async () => {
    const { port, tauri } = await openAdapterPort({ dtr: true, rts: false });
    tauri.setBaudRate.mockClear();
    tauri.writeDataTerminalReady.mockClear();
    tauri.writeRequestToSend.mockClear();

    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');
    await port.update({ baudRate: 57600 });
    expect(setTimeoutSpy).not.toHaveBeenCalled();
    setTimeoutSpy.mockRestore();

    expect(tauri.setBaudRate).toHaveBeenCalledWith(57600);
    expect(tauri.options.baudRate).toBe(57600);
    expect(tauri.writeDataTerminalReady).toHaveBeenCalledWith(true);
    expect(tauri.writeRequestToSend).toHaveBeenCalledWith(false);
  });

  it('should invoke the callback with null on success and with an error on failure', async () => {
    const { port, tauri } = await openAdapterPort();

    await new Promise<void>((resolve, reject) => {
      port.update({ baudRate: 57600 }, (error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });

    tauri.setBaudRate.mockRejectedValueOnce(new Error('baud failed'));
    await new Promise<void>((resolve) => {
      port.update({ baudRate: 115200 }, (error) => {
        expect(error).toEqual(expect.objectContaining({ message: 'baud failed' }));
        resolve();
      });
    });
  });
});

describe('ham-radio-driver setBaudRate with TauriNodeSerialPort', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    tauriInstances.length = 0;
    openCalls.length = 0;
    closeDelayMs = 0;
    unwatchDelayMs = 0;
    capturedWatchHandlers = undefined;
    capturedWatchOptions = undefined;
    forceCloseCalls.length = 0;
    resetSerialPathCloseTracking();
    resetSerialPortReconnectHooks();
  });

  it('should run SendReceiveOperation setBaudRate and log the switch', async () => {
    const { port, tauri } = await openAdapterPort();
    tauri.setBaudRate.mockClear();

    const debug = vi.fn();
    const context = {
      port: port as ProtocolContext['port'],
      variables: new Map<string, unknown>(),
      memoryConfig: { segments: {} },
      memoryBuffer: new Uint8Array(0),
      bufferOffset: 0,
      logger: { debug },
      progressIndicator: { isCanceled: false },
    } as ProtocolContext;

    const operation = new SendReceiveOperation();
    await operation.execute({ setBaudRate: 57600 }, context);

    expect(tauri.setBaudRate).toHaveBeenCalledWith(57600);
    expect(debug).toHaveBeenCalledWith('Switching baud rate to 57600');
  });

  it('should still call update after createLoggingSerialPort wraps the port', async () => {
    const { port, tauri } = await openAdapterPort();
    tauri.setBaudRate.mockClear();

    const serialLogger = new SerialLogger('/tmp/test-serial-log.json');
    const loggedPort = createLoggingSerialPort(port as never, serialLogger);

    const debug = vi.fn();
    const context = {
      port: loggedPort as ProtocolContext['port'],
      variables: new Map<string, unknown>(),
      memoryConfig: { segments: {} },
      memoryBuffer: new Uint8Array(0),
      bufferOffset: 0,
      logger: { debug },
      progressIndicator: { isCanceled: false },
    } as ProtocolContext;

    const operation = new SendReceiveOperation();
    await operation.execute({ setBaudRate: 57600 }, context);

    expect(tauri.setBaudRate).toHaveBeenCalledWith(57600);
    serialLogger.close();
  });
});

describe('TauriNodeSerialPort path close ordering', () => {
  beforeEach(() => {
    resetSerialPathCloseTracking();
    tauriInstances.length = 0;
    openCalls.length = 0;
    closeDelayMs = 50;
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    resetSerialPathCloseTracking();
    resetSerialPortReconnectHooks();
    closeDelayMs = 0;
    unwatchDelayMs = 0;
    capturedWatchHandlers = undefined;
    forceCloseCalls.length = 0;
    listedPorts = ['/dev/cu.usbserial-test'];
    openFailUntilAttempt = 0;
    openAttempt = 0;
  });

  it('waits for an in-flight close before opening the same path again', async () => {
    const path = '/dev/cu.usbserial-test';
    listedPorts = [path];

    const first = new TauriNodeSerialPort({ path, baudRate: 9600, dtr: true, rts: false });
    await vi.waitFor(() => expect(first.isOpen).toBe(true));

    first.close();
    const second = new TauriNodeSerialPort({ path, baudRate: 9600, dtr: true, rts: false });

    await vi.advanceTimersByTimeAsync(10);
    expect(openCalls).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(closeDelayMs + 400);
    await vi.waitFor(() => expect(openCalls).toHaveLength(2));
    await vi.waitFor(() => expect(second.isOpen).toBe(true));
  });

  it('waits for two overlapping closes before opening the same path again', async () => {
    const path = '/dev/cu.usbserial-test';
    listedPorts = [path];
    unwatchDelayMs = 50;

    const first = new TauriNodeSerialPort({ path, baudRate: 9600, dtr: true, rts: false });
    await vi.waitFor(() => expect(first.isOpen).toBe(true));

    first.close();
    first.close();
    const second = new TauriNodeSerialPort({ path, baudRate: 9600, dtr: true, rts: false });

    await vi.advanceTimersByTimeAsync(10);
    expect(openCalls).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(unwatchDelayMs + closeDelayMs + 400);
    await vi.waitFor(() => expect(openCalls).toHaveLength(2));
    await vi.waitFor(() => expect(second.isOpen).toBe(true));
  });

  it('waits for disconnect teardown before reopening the path', async () => {
    const path = '/dev/cu.usbserial-test';
    listedPorts = [path];

    const first = new TauriNodeSerialPort({ path, baudRate: 9600, dtr: true, rts: false });
    await vi.waitFor(() => expect(first.isOpen).toBe(true));
    const tauri = tauriInstances[0];
    tauri?.writeDataTerminalReady.mockClear();

    capturedWatchHandlers?.onDisconnect('CDC dropped');
    await Promise.resolve();

    const second = new TauriNodeSerialPort({ path, baudRate: 9600, dtr: true, rts: false });

    await vi.advanceTimersByTimeAsync(10);
    expect(openCalls).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(closeDelayMs + 200);
    await vi.waitFor(() => expect(openCalls).toHaveLength(2));
    expect(tauri?.writeDataTerminalReady).not.toHaveBeenCalled();
  });

  it('waits for the port to reappear after a programming read drops the CDC device', async () => {
    const path = '/dev/cu.usbmodem31101';
    listedPorts = [path];

    const first = new TauriNodeSerialPort({ path, baudRate: 9600, dtr: true, rts: false });
    await vi.waitFor(() => expect(first.isOpen).toBe(true));

    first.close();
    await vi.advanceTimersByTimeAsync(closeDelayMs + 50);

    listedPorts = [];
    const second = new TauriNodeSerialPort({ path, baudRate: 9600, dtr: true, rts: false });

    await vi.advanceTimersByTimeAsync(100);
    expect(openCalls).toHaveLength(1);

    listedPorts = [path];
    await vi.advanceTimersByTimeAsync(400);
    await vi.waitFor(() => expect(openCalls).toHaveLength(2));
    await vi.waitFor(() => expect(second.isOpen).toBe(true));
  });
});

function asciiBytes(text: string): Uint8Array {
  return Uint8Array.from([...text].map((character) => character.charCodeAt(0)));
}

describe('collectBytesBeforeWatch', () => {
  it('joins arbitrary chunks through a trailing colon and keeps bytes after a quiet gap', async () => {
    const banner = asciiBytes('A 110101000000\r\nHB 1200\r\ncmd:');
    const head = banner.slice(0, banner.length - 2);
    const tail = banner.slice(banner.length - 2);
    expect(new TextDecoder().decode(head)).toBe('A 110101000000\r\nHB 1200\r\ncm');
    expect(new TextDecoder().decode(tail)).toBe('d:');

    let clock = 0;
    const queued: Array<Uint8Array | 'quiet'> = [head.slice(0, 1), head.slice(1), 'quiet', tail];
    const read = vi.fn(async () => {
      clock += 30;
      const next = queued.shift();

      if (next === undefined || next === 'quiet') {
        throw new Error('no data received within 30 ms');
      }

      return next;
    });

    const collected = await collectBytesBeforeWatch(read, {
      windowMs: 250,
      quietMs: 30,
      now: () => clock,
    });
    expect(collected).toEqual(banner);
    expect(String.fromCharCode(collected.at(-1) ?? 0)).toBe(':');
    expect(read.mock.calls.length).toBeGreaterThan(queued.length);
  });

  it('returns bytes already read when the caller stops, and rethrows a real read error', async () => {
    let stopped = false;
    const partial = await collectBytesBeforeWatch(
      async () => {
        stopped = true;
        return asciiBytes('cmd');
      },
      {
        windowMs: 10_000,
        quietMs: 30,
        now: () => 0,
        stopped: () => stopped,
      },
    );
    expect(partial).toEqual(asciiBytes('cmd'));

    const halted = await collectBytesBeforeWatch(async () => asciiBytes(':'), {
      windowMs: 10_000,
      now: () => 0,
      stopped: () => true,
    });
    expect(halted).toEqual(new Uint8Array());

    await expect(
      collectBytesBeforeWatch(async () => {
        throw new Error('device disconnected');
      }),
    ).rejects.toThrow('device disconnected');
  });
});

describe('TauriNodeSerialPort host startup capture', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    tauriInstances.length = 0;
    openCalls.length = 0;
    startupReads = [];
    portCallOrder.length = 0;
    resetSerialPathCloseTracking();
    resetSerialPortReconnectHooks();
  });

  it('emits the pre-watch bytes, including the colon, and does not clear the host input buffer', async () => {
    const banner = asciiBytes('9600\r\nHB 1200\r\ncmd:');
    tauriInstances.length = 0;
    portCallOrder.length = 0;
    startupReads = [banner.slice(0, 15), banner.slice(15)];
    listedPorts = ['/dev/cu.pg5g'];
    const received: Buffer[] = [];
    const port = new TauriNodeSerialPort({
      path: '/dev/cu.pg5g',
      baudRate: 9600,
      dtr: false,
      rts: false,
      flowControl: 'none',
      retainIncoming: true,
    });
    port.on('data', (chunk: Buffer) => {
      received.push(chunk);
    });

    await vi.waitFor(() => expect(port.isOpen).toBe(true));

    const tauri = tauriInstances[0];
    expect(tauriInstances).toHaveLength(1);
    expect(tauri?.open).toHaveBeenCalled();
    expect(Buffer.concat(received)).toEqual(Buffer.from(banner));
    expect(portCallOrder.indexOf('read')).toBeGreaterThanOrEqual(0);
    expect(portCallOrder.indexOf('read')).toBeLessThan(portCallOrder.indexOf('watch'));
    expect(tauri?.clearBuffer).not.toHaveBeenCalled();
    expect(tauri?.writeDataTerminalReady).toHaveBeenCalledWith(false);
    expect(tauri?.writeRequestToSend).toHaveBeenCalledWith(false);
  });

  it('does not ioctl RTS when hardware flow control owns the pin', async () => {
    tauriInstances.length = 0;
    portCallOrder.length = 0;
    listedPorts = ['/dev/cu.pg5g'];
    const port = new TauriNodeSerialPort({
      path: '/dev/cu.pg5g',
      baudRate: 9600,
      dtr: false,
      rts: false,
      flowControl: 'hardware',
      rtsManagedByDriver: true,
      retainIncoming: true,
    });
    await vi.waitFor(() => expect(port.isOpen).toBe(true));
    const tauri = tauriInstances[0];
    expect(tauri?.writeDataTerminalReady).toHaveBeenCalledWith(false);
    expect(tauri?.writeRequestToSend).not.toHaveBeenCalled();
    port.close();
    await vi.waitFor(() => expect(port.isOpen).toBe(false));
    expect(tauri?.writeRequestToSend).not.toHaveBeenCalled();
  });

  it('waits for write_binary before reporting the accepted count', async () => {
    const { port, tauri } = await openAdapterPort({ dtr: false, rts: false });
    let release: (count: number) => void = () => undefined;
    tauri.writeBinary.mockImplementation(
      () =>
        new Promise<number>((resolve) => {
          release = resolve;
        }),
    );
    const pending = port.writeCommitted(Uint8Array.from([0x4b, 0x49, 0x53, 0x53, 0x20, 0x4f, 0x4e, 0x0d]));
    let settled = false;
    void pending.then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(settled).toBe(false);
    release(8);
    await expect(pending).resolves.toBe(8);

    tauri.writeBinary.mockResolvedValueOnce(3);
    await expect(port.writeCommitted(Uint8Array.of(1, 2, 3, 4))).rejects.toThrow('accepted 3 of 4');
    tauri.writeBinary.mockRejectedValueOnce(new Error('serial port lock timeout after 250 ms'));
    await expect(port.writeCommitted(Uint8Array.of(1))).rejects.toThrow('lock timeout');
  });
});

describe('TauriNodeSerialPort watch flush options', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    tauriInstances.length = 0;
    capturedWatchOptions = undefined;
    resetSerialPathCloseTracking();
    resetSerialPortReconnectHooks();
  });

  it('requests size 261 and a 1 ms flush on the constructor and watch()', async () => {
    const { tauri } = await openAdapterPort({ dtr: true, rts: true });

    expect(tauri.options.size).toBe(261);
    expect(tauri.options.serialDataFlushIntervalMs).toBe(1);
    expect(tauri.options.timeout).toBeUndefined();
    expect(capturedWatchOptions).toEqual({
      decode: false,
      timeout: 1,
      serialDataFlushIntervalMs: 1,
      size: 261,
    });
  });

  it('passes the same watch options when retainIncoming is true', async () => {
    tauriInstances.length = 0;
    listedPorts = ['/dev/cu.pg5g'];
    const port = new TauriNodeSerialPort({
      path: '/dev/cu.pg5g',
      baudRate: 9600,
      dtr: false,
      rts: false,
      retainIncoming: true,
    });
    await vi.waitFor(() => expect(port.isOpen).toBe(true));

    expect(capturedWatchOptions).toEqual({
      decode: false,
      timeout: 1,
      serialDataFlushIntervalMs: 1,
      size: 261,
    });
  });
});

describe('TauriNodeSerialPort disconnect close tracking', () => {
  beforeEach(() => {
    resetSerialPathCloseTracking();
    resetSerialPortReconnectHooks();
    vi.useFakeTimers();
    tauriInstances.length = 0;
    openCalls.length = 0;
    openAttempt = 0;
    listedPorts = ['/dev/cu.usbserial-test'];
    closeDelayMs = 50;
    forceCloseCalls.length = 0;
    capturedWatchHandlers = undefined;
  });

  afterEach(() => {
    vi.useRealTimers();
    forceCloseCalls.length = 0;
    resetSerialPathCloseTracking();
    resetSerialPortReconnectHooks();
  });

  it('tracks disconnect close before the error event so a same-turn reopen waits', async () => {
    const path = '/dev/cu.usbserial-test';
    const first = new TauriNodeSerialPort({ path, baudRate: 9600, dtr: true, rts: false });
    await vi.waitFor(() => expect(first.isOpen).toBe(true));

    let openedDuringError = false;
    first.on('error', () => {
      openedDuringError = true;
      void new TauriNodeSerialPort({ path, baudRate: 9600, dtr: true, rts: false });
    });

    capturedWatchHandlers?.onDisconnect('CDC dropped');
    expect(openedDuringError).toBe(true);
    expect(openCalls).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(closeDelayMs + 200);
    await vi.waitFor(() => expect(openCalls).toHaveLength(2));
    expect(forceCloseCalls).toEqual([]);
  });

  it('reuses an in-flight disconnect close when error calls close during emit', async () => {
    const path = '/dev/cu.usbserial-test';
    const port = new TauriNodeSerialPort({ path, baudRate: 9600, dtr: true, rts: false });
    await vi.waitFor(() => expect(port.isOpen).toBe(true));
    const tauri = tauriInstances[0];
    let closeCallsDuringError = 0;

    port.on('error', () => {
      closeCallsDuringError += 1;
      port.close();
    });

    capturedWatchHandlers?.onDisconnect('device lost');
    expect(closeCallsDuringError).toBe(1);

    await vi.waitFor(() => expect(tauri?.close).toHaveBeenCalledTimes(1));
    expect(forceCloseCalls).toEqual([]);
  });
});

describe('TauriNodeSerialPort native close fallback', () => {
  beforeEach(() => {
    resetSerialPathCloseTracking();
    resetSerialPortReconnectHooks();
    vi.useFakeTimers();
    tauriInstances.length = 0;
    openCalls.length = 0;
    openAttempt = 0;
    listedPorts = ['/dev/test'];
    closeDelayMs = 0;
    capturedWatchHandlers = undefined;
  });

  afterEach(() => {
    vi.useRealTimers();
    forceCloseCalls.length = 0;
    resetSerialPathCloseTracking();
  });

  it('calls forceClose when native close rejects', async () => {
    const path = '/dev/test';
    const port = new TauriNodeSerialPort({ path, baudRate: 9600, dtr: true, rts: false });
    await vi.waitFor(() => expect(port.isOpen).toBe(true));

    const tauri = tauriInstances[0];
    tauri?.close.mockRejectedValueOnce(new Error('close failed'));

    port.close();
    await vi.waitFor(() => expect(forceCloseCalls).toEqual([path]));
  });
});

describe('TauriNodeSerialPort sniffer virtual PTY', () => {
  beforeEach(() => {
    resetSerialPathCloseTracking();
    resetSerialPortReconnectHooks();
    tauriInstances.length = 0;
    openCalls.length = 0;
    openAttempt = 0;
    listedPorts = ['/dev/ttys000'];
  });

  it('opens virtual PTY paths with a truthy programming baud', async () => {
    const { port, tauri } = await openAdapterPort({ path: '/dev/ttys000', dtr: true, rts: true });

    expect(tauri.open).toHaveBeenCalled();
    expect(tauri.options.baudRate).toBe(9600);
    expect(port.isOpen).toBe(true);
  });

  it('keeps a non-zero baud on ordinary serial paths', async () => {
    const { tauri } = await openAdapterPort({ path: '/dev/cu.usbmodem1' });

    expect(tauri.options.baudRate).toBe(9600);
    expect(tauri.open).toHaveBeenCalled();
  });
});
