import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MockLogLayer } from 'loglayer';
import { RadioDriver, ReadOnlyDriverError } from '@springfield/ham-radio-driver';
import { driverWriteSupport } from '../../app/utils/driver-write-capability.ts';
import { hydrateRadioConfigFromDocuments } from '../../app/utils/radio-catalog-db.ts';

const fixtureRoot = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/baofeng');
const config = JSON.parse(readFileSync(join(fixtureRoot, 'baofeng-dm32uv.json'), 'utf8'));
const dm32ChannelMap = JSON.parse(readFileSync(join(fixtureRoot, 'dm32uv-channels.json'), 'utf8'));

const ascii = (text: string) => [...text].map((character) => character.charCodeAt(0));
const hexKey = (bytes: Uint8Array | number[]) => Buffer.from(bytes).toString('hex');

const RANGE_OK = [0x56, 0x0a, 0x08, 0x00, 0x10, 0x00, 0x00, 0xff, 0x8f, 0x0c, 0x00];

const FAKE_TIMER_TICK_MS = 100;
const FAKE_TIMER_MAX_STEPS = 500;

class Dm32MockPort extends EventEmitter {
  isOpen = true;
  readonly writes: number[][] = [];
  psearchMisses = 1;
  rangeReply = [...RANGE_OK];

  constructor() {
    super();
    queueMicrotask(() => this.emit('open'));
  }

  update(_options: unknown, callback?: () => void): void {
    callback?.();
  }

  close(): void {
    this.isOpen = false;
  }

  write(data: Uint8Array, callback?: (error?: Error | null) => void): boolean {
    const sent = [...data];
    this.writes.push(sent);
    const reply = this.replyFor(sent);
    callback?.(null);
    if (reply !== undefined) {
      queueMicrotask(() => this.emit('data', Buffer.from(reply)));
    }
    return true;
  }

  private replyFor(sent: number[]): number[] | undefined {
    const key = hexKey(sent);

    if (key === hexKey(ascii('PSEARCH'))) {
      if (this.psearchMisses > 0) {
        this.psearchMisses -= 1;
        return undefined;
      }
      return [0x06, ...ascii('DP570UV')];
    }

    if (key === hexKey(ascii('PASSSTA'))) {
      return [0x50, 0x00, 0x00];
    }

    if (key === hexKey(ascii('SYSINFO'))) {
      return [0x06];
    }

    if (key === '5600000001') {
      return [0x56, 0x01, 0x10, ...ascii('DM32.NRFB.01.050')];
    }

    if (key === '560000000a') {
      return this.rangeReply;
    }

    if (key === '560000000f') {
      return [0x56, 0x0f, 0x08, 0, 0, 0, 0, 0, 0, 0, 0];
    }

    if (sent[0] === 0xff && sent.length === 12) {
      return [0x06];
    }

    if (key === '02') {
      return Array(8).fill(0xff);
    }

    if (key === '06') {
      return [0x06];
    }

    if (sent[0] === 0x52 && sent.length === 6) {
      const page = Array(4096).fill(sent[2]);
      return [0x57, sent[1], sent[2], sent[3], 0x00, 0x10, ...page];
    }

    return undefined;
  }
}

class Dm32MockDriver extends RadioDriver {
  readonly port = new Dm32MockPort();

  protected override createSerialPort(): Dm32MockPort {
    return this.port;
  }
}

function progressIndicator() {
  return { setValue: vi.fn(), isCancelled: () => false } as import('@springfield/ham-radio-api').RadioProgressIndicator;
}

async function runWithFakeTimers<T>(work: Promise<T>): Promise<T> {
  let settled = false;
  const tracked = work.finally(() => {
    settled = true;
  });
  tracked.catch(() => undefined);

  for (let step = 0; step < FAKE_TIMER_MAX_STEPS && !settled; step += 1) {
    await vi.advanceTimersByTimeAsync(FAKE_TIMER_TICK_MS);
  }

  if (!settled) {
    throw new Error(`Timed out advancing fake timers after ${FAKE_TIMER_MAX_STEPS * FAKE_TIMER_TICK_MS}ms`);
  }

  return tracked;
}

describe('Baofeng DM-32UV read-only config', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads 819200 bytes with PSEARCH retry and firmware extract', async () => {
    vi.useFakeTimers();

    const driver = new Dm32MockDriver(config, new MockLogLayer() as never);
    const data = await runWithFakeTimers(driver.readRadio('/dev/mock-dm32', progressIndicator()));

    expect(data.length).toBe(819_200);
    expect(data[0]).toBe(0x10);
    expect(data[0x1000]).toBe(0x20);
    expect(data[819_199]).toBe(0x80);

    const psearchSends = driver.port.writes.filter((frame) => hexKey(frame) === hexKey(ascii('PSEARCH')));
    expect(psearchSends).toHaveLength(2);

    const readSends = driver.port.writes.filter((frame) => frame[0] === 0x52);
    expect(readSends).toHaveLength(200);
    expect(driver.port.writes.some((frame) => frame[0] === 0x57)).toBe(false);

    const session = driver.getLastSessionInfo();
    expect(session?.extracts?.firmwareVersion).toBe('DM32.NRFB.01.050');
    expect(session?.firmware).toMatchObject({
      variable: 'firmwareVersion',
      value: 'DM32.NRFB.01.050',
      matched: true,
      action: 'pass',
    });
  });

  it('aborts on V 0x0A mismatch before PROGRAM', async () => {
    vi.useFakeTimers();

    const driver = new Dm32MockDriver(config, new MockLogLayer() as never);
    driver.port.rangeReply = [...RANGE_OK.slice(0, 8), 0x9f, 0x0c, 0x00];

    await expect(runWithFakeTimers(driver.readRadio('/dev/mock-dm32', progressIndicator()))).rejects.toThrow(
      /Invalid response pattern/,
    );

    expect(hexKey(driver.port.writes.at(-1) ?? [])).toBe('560000000a');
    expect(driver.port.writes.some((frame) => frame[0] === 0xff)).toBe(false);
    expect(driver.port.writes.some((frame) => frame[0] === 0x52)).toBe(false);
  });

  it('writeRadio throws ReadOnlyDriverError without sending bytes', async () => {
    const driver = new Dm32MockDriver(config, new MockLogLayer() as never);

    await expect(
      driver.writeRadio('/dev/mock-dm32', new Uint8Array(819_200), progressIndicator()),
    ).rejects.toBeInstanceOf(ReadOnlyDriverError);

    expect(driver.port.writes).toEqual([]);
  });

  it('hydrateRadioConfigFromDocuments accepts the fixture', () => {
    const radio = hydrateRadioConfigFromDocuments(config, { '../src/shared/memory-maps/dm32uv-channels.json': dm32ChannelMap });
    expect(radio.id.model).toBe('baofeng-dm32uv');
    expect(radio.writeMemory).toEqual([]);
    expect(radio.codec).toEqual({ type: 'memoryMap' });
  });

  it('driverWriteSupport returns read-only', () => {
    const radio = hydrateRadioConfigFromDocuments(config, { '../src/shared/memory-maps/dm32uv-channels.json': dm32ChannelMap });
    expect(driverWriteSupport(radio)).toEqual({ supported: false, reason: 'read-only' });
  });
});
