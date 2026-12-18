import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canonicalAx25Call, encodeAx25Ui, formatAx25Call, parseAx25Ui } from '../../app/utils/aprs-ax25.ts';
import { createKissDecoderState, encodeKissData, pushKissBytes } from '../../app/utils/aprs-kiss.ts';
import { createAprsHostSession, hostListenNote, type AprsHostBytePort } from '../../app/utils/aprs-host-session.ts';
import { APRS_COMMAND_INTERRUPT, APRS_KISS_ON_COMMAND, APRS_RESTART_COMMAND, d710AprsHostLink } from '../../app/utils/aprs-d710-host.ts';
import { aprsHostSerialOpenOptions, aprsOpenKeepsIncoming, aprsSerialOpenOptions } from '../../app/utils/aprs-serial-options.ts';
import { APRS_TRACE_CAP, escapeSerialText, formatTrace, APRS_HOST_TRACE_FIXTURE } from '../../app/utils/aprs-serial-trace.ts';
import { defaultSavedRadioAprsBeacon, type SavedRadioAprsBeacon } from '../../app/utils/aprs-beacon.ts';
import { resolveBeaconForSend } from '../../app/utils/aprs-beacon-location.ts';
import { decodeAx25UiAprs } from '../../app/utils/aprs-decode.ts';
import { AX25_CALLSIGN_HINT, APRS_MESSAGE_RETRY_MS, destinationCallsignError, encodeAprsMessageFrame } from '../../app/utils/aprs-message.ts';
import { aprsHoldPaths } from '../../app/utils/aprs-session.ts';
import { APRS_HOST_BOOT_QUIET_MS } from '../../app/utils/aprs-host-boot.ts';

function fakePort(): {
  port: AprsHostBytePort;
  writes: Uint8Array[];
  push: (chunk: Uint8Array) => void;
  emitError: (message: string) => void;
} {
  const writes: Uint8Array[] = [];
  let onData: ((chunk: Uint8Array) => void) | undefined;
  let onError: ((cause: Error) => void) | undefined;
  const port: AprsHostBytePort = {
    isOpen: true,
    on(event, handler) {
      if (event === 'data') {
        onData = handler as (chunk: Uint8Array) => void;
        return;
      }

      if (event === 'error') {
        onError = handler as (cause: Error) => void;
      }
    },
    off() {
      onData = undefined;
      onError = undefined;
    },
    close() {
      port.isOpen = false;
    },
    write(bytes) {
      writes.push(bytes);
    },
  };

  return {
    port,
    writes,
    push(chunk) {
      onData?.(chunk);
    },
    emitError(message) {
      port.isOpen = false;
      onError?.(new Error(message));
    },
  };
}

function hexBytes(text: string): Uint8Array {
  return Uint8Array.from(text.trim().split(/\s+/u).map((byte) => Number.parseInt(byte, 16)));
}

async function settle(): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

const draft = { mine: 'N0TST', to: 'K5KTF-4', text: 'Hello' };

const DETECT_POLL_MS = 250;

function createD710HostSession(options?: Parameters<typeof createAprsHostSession>[0]) {
  return createAprsHostSession({ ...options, host: options?.host ?? d710AprsHostLink() });
}

async function advanceHostRetryClock(
  session: ReturnType<typeof createAprsHostSession>,
  time: { t: number },
  ms: number,
): Promise<void> {
  time.t += ms;
  session.runDetectClock();
  await settle();
}

/** Advance injectable wall time and the session retry clock together for interval tests. */
async function advanceHostBeaconSchedule(
  session: ReturnType<typeof createAprsHostSession>,
  wall: { t: number },
  ms: number,
): Promise<void> {
  wall.t += ms;
  await session.advance(ms);
}

/** Fire the 250 ms detect poll callback the session registered via armDetectPoll. */
async function fireDetectPollInterval(
  pollSpy: ReturnType<typeof vi.spyOn<typeof globalThis, 'setInterval'>>,
  time: { t: number },
  ms: number,
): Promise<void> {
  const ticks = Math.max(1, Math.ceil(ms / DETECT_POLL_MS));
  const callback = pollSpy.mock.calls
    .map((call) => call[0])
    .findLast((fn): fn is () => void => typeof fn === 'function' && callIntervalMs(pollSpy, fn) === DETECT_POLL_MS);

  if (!callback) {
    throw new Error('Detect poll interval was not armed.');
  }

  for (let tick = 0; tick < ticks; tick += 1) {
    time.t += DETECT_POLL_MS;
    callback();
    await settle();
  }
}

function callIntervalMs(
  pollSpy: ReturnType<typeof vi.spyOn<typeof globalThis, 'setInterval'>>,
  fn: () => void,
): number | undefined {
  const index = pollSpy.mock.calls.findIndex((call) => call[0] === fn);
  const ms = pollSpy.mock.calls[index]?.[1];
  return typeof ms === 'number' ? ms : undefined;
}

async function confirmKiss(session: ReturnType<typeof createAprsHostSession>, fake: ReturnType<typeof fakePort>): Promise<void> {
  const heard = canonicalAx25Call('N0HRD');
  const ax25 = heard ? encodeAx25Ui(heard, '>Heard') : undefined;
  const frame = ax25 ? encodeKissData(ax25) : undefined;

  if (!frame) {
    throw new Error('confirm frame');
  }

  fake.push(frame);
  await settle();
  expect(session.snapshot().kissConfirmed).toBe(true);
}

describe('APRS host session', () => {
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('keeps coalesced rx provisional across snapshots until idle commits', async () => {
    vi.useFakeTimers();
    const fake = fakePort();
    const session = createD710HostSession();
    await session.connect('/dev/cu.test-coalesce', async () => fake.port);

    fake.push(Uint8Array.of(0x41));
    fake.push(Uint8Array.of(0x42));

    const beforeIdle = session.snapshot();
    expect(beforeIdle.trace.filter((line) => line.direction === 'rx' && !line.provisional)).toHaveLength(0);
    const provisional = beforeIdle.trace.find((line) => line.provisional);
    expect(provisional?.byteLength).toBe(2);

    const again = session.snapshot();
    expect(again.trace.filter((line) => line.direction === 'rx' && !line.provisional)).toHaveLength(0);
    expect(again.trace.filter((line) => line.provisional)).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(20);
    const afterIdle = session.snapshot();
    expect(afterIdle.trace.filter((line) => line.direction === 'rx' && !line.provisional)).toHaveLength(1);
    expect(afterIdle.trace.some((line) => line.provisional)).toBe(false);
    expect(afterIdle.trace.find((line) => line.direction === 'rx')?.byteLength).toBe(2);
  });

  it('commits pending rx trace on disconnect', async () => {
    const fake = fakePort();
    const session = createD710HostSession();
    await session.connect('/dev/cu.test-coalesce', async () => fake.port);
    fake.push(Uint8Array.of(0x55));

    await session.disconnect();
    const snap = session.snapshot();
    const rx = snap.trace.filter((line) => line.direction === 'rx' && !line.provisional);
    expect(rx).toHaveLength(1);
    expect(rx[0]?.byteLength).toBe(1);
    expect(snap.trace.some((line) => line.provisional)).toBe(false);
  });

  it('keeps the passive port without flow control and uses software flow for the host', () => {
    expect(aprsHoldPaths({ a: '/dev/monitor' }, { b: '/dev/host' })).toEqual(['/dev/monitor', '/dev/host']);
    expect(aprsSerialOpenOptions('/dev/cu.pg5g', 9600).flowControl).toBe('none');
    expect(aprsHostSerialOpenOptions('/dev/cu.pg5g', 9600).flowControl).toBe('software');
    expect(aprsHostSerialOpenOptions('/dev/cu.pg5g', 9600).rts).toBe(false);
    expect(aprsHostSerialOpenOptions('/dev/cu.pg5g', 9600).dtr).toBe(false);
    expect(aprsHostSerialOpenOptions('/dev/cu.pg5g', 9600).rtsManagedByDriver).toBe(false);
    expect(aprsHostSerialOpenOptions('/dev/cu.pg5g', 9600, 'none')).toMatchObject({
      flowControl: 'none',
      rts: false,
      dtr: false,
      rtsManagedByDriver: false,
    });
    const hardware = aprsHostSerialOpenOptions('/dev/cu.pg5g', 9600, 'hardware');
    expect(hardware.flowControl).toBe('hardware');
    expect(hardware.dtr).toBe(false);
    expect(hardware.rtsManagedByDriver).toBe(true);
    expect(aprsHostSerialOpenOptions('/dev/cu.usbmodem0', 9600, 'none', { dtr: true, rts: true })).toMatchObject({
      flowControl: 'none',
      dtr: true,
      rts: true,
      rtsManagedByDriver: false,
    });
    expect(aprsOpenKeepsIncoming('monitor')).toBe(false);
    expect(aprsOpenKeepsIncoming('host')).toBe(true);
  });

  it('opens and closes without writing until transmit is requested', async () => {
    const session = createD710HostSession();
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);

    expect(session.snapshot().connected).toBe(true);
    expect(session.snapshot().bytesWritten).toBe(0);
    expect(session.snapshot().hostEnterRequested).toBe(false);
    expect(fake.writes).toEqual([]);

    const held = await session.send({ ...draft });

    expect(held.status).toBe('blocked');
    expect(held.detail).toMatch(/no AX.25 UI frame/);
    expect(fake.writes).toEqual([]);
    expect(session.setAckOptIn(false)).toBeUndefined();
    expect(session.snapshot().ackOptIn).toBe(false);

    fake.push(Uint8Array.from([...'K5KTF-4>APRS,WIDE1-1:Hi\r'].map((character) => character.charCodeAt(0))));
    await settle();
    expect(session.snapshot().messages.filter((message) => message.direction === 'in')).toEqual([]);
    expect(session.snapshot().commandTextBytes).toBeGreaterThan(0);
    expect(session.snapshot().trace.some((line) => line.direction === 'rx' && line.text.includes('K5KTF-4'))).toBe(true);
    expect(fake.writes).toEqual([]);

    await session.disconnect();
    expect(session.snapshot().connected).toBe(false);
    expect(fake.writes).toEqual([]);
    expect(fake.port.isOpen).toBe(false);
  });

  it('sends only after the transmit opt-in, then stops on cancel, timeout, and disconnect', async () => {
    const session = createD710HostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    await session.send({ ...draft });
    expect(fake.writes).toEqual([]);
    const blocked = await session.send({ ...draft });
    expect(blocked.status).toBe('blocked');
    expect(fake.writes).toEqual([]);
    await confirmKiss(session, fake);

    const sent = await session.send({ ...draft });

    expect(sent.status).toBe('waiting-ack');
    expect(sent.messageId).toBe('3');
    expect(fake.writes).toHaveLength(1);

    await session.advance(APRS_MESSAGE_RETRY_MS - 1);
    expect(fake.writes).toHaveLength(1);
    await session.advance(1);
    expect(fake.writes).toHaveLength(2);
    session.cancel(sent.key);
    await session.advance(APRS_MESSAGE_RETRY_MS);
    expect(fake.writes).toHaveLength(2);
    expect(session.snapshot().messages.find((message) => message.key === sent.key)?.status).toBe('cancelled');

    const again = await session.send({ ...draft, text: 'Second' });
    expect(fake.writes).toHaveLength(3);
    await session.advance(APRS_MESSAGE_RETRY_MS);
    await session.advance(APRS_MESSAGE_RETRY_MS);
    await session.advance(APRS_MESSAGE_RETRY_MS);
    expect(fake.writes).toHaveLength(5);
    expect(session.snapshot().messages.find((message) => message.key === again.key)?.status).toBe('timed-out');

    const live = await session.send({ ...draft, text: 'Third' });
    const written = fake.writes.length;
    await session.disconnect();
    expect(session.snapshot().messages.find((message) => message.key === live.key)?.status).toBe('cancelled');
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    await session.advance(APRS_MESSAGE_RETRY_MS * 4);
    expect(fake.writes).toHaveLength(written);
  });

  it('accepts only a matching ack and does not ack unless that opt-in is on', async () => {
    const session = createD710HostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    const source = canonicalAx25Call('K5KTF-4');
    const spoof = canonicalAx25Call('N0BAD');
    const incoming = source
      ? encodeAprsMessageFrame(source, { addressee: 'N0TST', kind: 'text', text: 'Ping', id: '9' })
      : undefined;

    expect(incoming).toBeDefined();

    if (!incoming || !source || !spoof) {
      return;
    }

    fake.push(incoming);
    await settle();
    expect(session.snapshot().messages.find((message) => message.text === 'Ping')?.addressee).toBe('N0TST');
    expect(session.snapshot().kissConfirmed).toBe(true);
    expect(fake.writes).toEqual([]);

    fake.push(incoming);
    await settle();
    expect(session.snapshot().messages.filter((message) => message.text === 'Ping')).toHaveLength(1);

    session.setIdentity('N0TST');
    expect(session.setAckOptIn(true)).toBeUndefined();
    const second = encodeAprsMessageFrame(source, { addressee: 'N0TST', kind: 'text', text: 'Again', id: '8' });
    const other = encodeAprsMessageFrame(source, { addressee: 'N0ELSE', kind: 'text', text: 'Nope', id: '7' });

    if (!second || !other) {
      return;
    }

    expect(fake.writes).toEqual([]);
    fake.push(second);
    fake.push(other);
    await settle();
    expect(fake.writes).toHaveLength(1);

    const sent = await session.send({ ...draft });
    const before = fake.writes.length;
    const wrong = encodeAprsMessageFrame(spoof, { addressee: 'N0TST', kind: 'ack', id: sent.messageId ?? '', text: '1' });
    const right = encodeAprsMessageFrame(source, { addressee: 'N0TST', kind: 'ack', id: sent.messageId ?? '', text: '1' });

    if (!wrong || !right || !sent.messageId) {
      return;
    }

    fake.push(wrong);
    await settle();
    expect(session.snapshot().messages.find((message) => message.key === sent.key)?.status).toBe('waiting-ack');
    const beforeAck = session.snapshot().messages.length;
    fake.push(right);
    await settle();
    expect(session.snapshot().messages.find((message) => message.key === sent.key)?.status).toBe('acked');
    expect(session.snapshot().messages).toHaveLength(beforeAck);
    await session.advance(APRS_MESSAGE_RETRY_MS);
    expect(fake.writes).toHaveLength(before);

    const rejected = await session.send({ ...draft, text: 'Reject me' });
    const rej = encodeAprsMessageFrame(source, {
      addressee: 'N0TST',
      kind: 'rej',
      id: rejected.messageId ?? '',
      text: '1',
    });

    if (!rej) {
      return;
    }

    fake.push(rej);
    await settle();
    expect(session.snapshot().messages.find((message) => message.key === rejected.key)?.status).toBe('rejected');
  });

  const d74Ack7Fragments = [
    'c0 00 82 a0 96 60 60 68 60 96 8c',
    '6a aa 8c 94 ee ae 92 88 8a 62 40 62 ae 92 88',
    '8a 64 40 63 03 f0 3a 4b 46 35 55 46 4a 2d 31 20',
    '3a 61 63 6b 37 0d c0',
  ].map(hexBytes);
  const d74Ack7 = hexBytes(d74Ack7Fragments.map((chunk) => [...chunk].map((byte) => byte.toString(16).padStart(2, '0')).join(' ')).join(' '));

  it('acks message 7 from the captured TH-D74 frame and does not retry', async () => {
    const session = createD710HostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    expect(session.snapshot().ackOptIn).toBe(false);

    for (let count = 0; count < 6; count += 1) {
      await session.send({ mine: 'KF5UFJ-1', to: 'KF5UFJ-7', text: 'skip' });
    }

    await confirmKiss(session, fake);
    const sent = await session.send({
      mine: 'KF5UFJ-1',
      to: 'KF5UFJ-7',
      text: 'Hello.  Testing transmit from HamBench.',
    });

    expect(sent.messageId).toBe('7');
    expect(sent.status).toBe('waiting-ack');
    expect(fake.writes).toHaveLength(1);

    for (const chunk of d74Ack7Fragments) {
      fake.push(chunk);
    }

    await settle();
    expect(session.snapshot().kissConfirmed).toBe(true);
    expect(session.snapshot().frames).toBe(2);
    expect(session.snapshot().trace.some((line) => line.note?.includes('AX.25 UI'))).toBe(true);
    expect(session.snapshot().messages.find((message) => message.key === sent.key)?.status).toBe('acked');
    await session.advance(APRS_MESSAGE_RETRY_MS);
    expect(fake.writes).toHaveLength(1);

    for (const chunk of d74Ack7Fragments) {
      fake.push(chunk);
    }

    await settle();
    expect(session.snapshot().messages.find((message) => message.key === sent.key)?.status).toBe('acked');
    expect(fake.writes).toHaveLength(1);
  });

  it('does not ack message 7 for the wrong sender, addressee, or id', async () => {
    const session = createD710HostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);

    for (let count = 0; count < 6; count += 1) {
      await session.send({ mine: 'KF5UFJ-1', to: 'KF5UFJ-7', text: 'skip' });
    }

    await confirmKiss(session, fake);
    const sent = await session.send({
      mine: 'KF5UFJ-1',
      to: 'KF5UFJ-7',
      text: 'Hello.  Testing transmit from HamBench.',
    });
    const wrongSender = Uint8Array.from(d74Ack7);
    wrongSender[wrongSender.indexOf(0xee)] = 0xf0;
    const wrongAddressee = Uint8Array.from(d74Ack7);
    const addresseeSsid = wrongAddressee.lastIndexOf(0x31);
    wrongAddressee[addresseeSsid] = 0x32;
    const wrongId = Uint8Array.from(d74Ack7);
    const idByte = wrongId.lastIndexOf(0x37);
    wrongId[idByte] = 0x38;

    fake.push(wrongSender);
    fake.push(wrongAddressee);
    fake.push(wrongId);
    await settle();
    expect(session.snapshot().messages.find((message) => message.key === sent.key)?.status).toBe('waiting-ack');
    await session.advance(APRS_MESSAGE_RETRY_MS);
    expect(fake.writes).toHaveLength(2);
  });

  const ownTxWithoutControl = hexBytes(
    'c0 00 82 a0 a4 a6 40 40 e0 96 8c 6a aa 8c 94 63 f0 3a 4b 46 35 55 46 4a 2d 37 20 3a 54 65 73 74 7b 31 c0',
  );

  it('does not send or retry when the only KISS frame is not an AX.25 UI frame', async () => {
    const session = createD710HostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    fake.push(ownTxWithoutControl.subarray(0, 14));
    fake.push(ownTxWithoutControl.subarray(14, 28));
    fake.push(ownTxWithoutControl.subarray(28));
    await settle();
    expect(session.snapshot().frames).toBe(1);
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(session.snapshot().trace.some((line) => line.note.includes('AX.25 UI'))).toBe(false);

    const sent = await session.send({ ...draft });
    expect(sent.status).toBe('blocked');
    expect(sent.detail).toMatch(/no AX.25 UI frame/);
    await session.advance(APRS_MESSAGE_RETRY_MS * 3);
    expect(fake.writes).toEqual([]);
  });

  it('acknowledges only a later message addressed to the current callsign', async () => {
    const session = createD710HostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    expect(session.snapshot().ackOptIn).toBe(false);
    await confirmKiss(session, fake);
    const sent = await session.send({ ...draft });
    expect(fake.writes).toHaveLength(1);
    expect(session.setAckOptIn(false)).toBeUndefined();
    expect(session.snapshot().messages.find((message) => message.key === sent.key)?.status).toBe('waiting-ack');

    const heard = canonicalAx25Call('K5KTF-4');
    const early = heard
      ? encodeAprsMessageFrame(heard, { addressee: 'N0TST', kind: 'text', text: 'Ping', id: '3' })
      : undefined;
    const later = heard
      ? encodeAprsMessageFrame(heard, { addressee: 'N0TST', kind: 'text', text: 'Next', id: '4' })
      : undefined;
    const elsewhere = heard
      ? encodeAprsMessageFrame(heard, { addressee: 'N0ELSE', kind: 'text', text: 'Other', id: '5' })
      : undefined;
    const theirAck = heard
      ? encodeAprsMessageFrame(heard, { addressee: 'N0TST', kind: 'ack', id: '4', text: '4' })
      : undefined;

    if (!early || !later || !elsewhere || !theirAck) {
      return;
    }

    session.setIdentity('N0TST');
    fake.push(early);
    await settle();
    expect(fake.writes).toHaveLength(1);
    expect(session.setAckOptIn(true)).toBeUndefined();
    await settle();
    expect(fake.writes).toHaveLength(1);
    fake.push(later);
    fake.push(elsewhere);
    fake.push(theirAck);
    await settle();
    expect(fake.writes).toHaveLength(2);
    expect(session.setAckOptIn(false)).toBeUndefined();
    expect(session.snapshot().messages.find((message) => message.key === sent.key)?.status).toBe('waiting-ack');
    await session.advance(APRS_MESSAGE_RETRY_MS);
    expect(fake.writes).toHaveLength(3);
    await session.disconnect();
    expect(session.snapshot().ackOptIn).toBe(false);
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    expect(session.snapshot().ackOptIn).toBe(false);
  });

  it('stops the queue when cmd: arrives after a UI frame', async () => {
    const session = createD710HostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    await confirmKiss(session, fake);
    const sent = await session.send({ ...draft });
    expect(fake.writes).toHaveLength(1);
    fake.push(Uint8Array.from([...'cmd:\r\n'].map((character) => character.charCodeAt(0))));
    await settle();
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(session.snapshot().messages.find((message) => message.key === sent.key)?.status).toBe('cancelled');
    expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    await session.advance(APRS_MESSAGE_RETRY_MS);
    expect(fake.writes).toHaveLength(2);
    const again = await session.send({ ...draft, text: 'Next' });
    expect(again.status).toBe('blocked');
    expect(fake.writes).toHaveLength(2);
    expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).not.toContain('RESTART');
  });

  it('feeds a split KISS position to the station callback and does not write', async () => {
    const seen: Uint8Array[] = [];
    const session = createD710HostSession({
      allowHardwareTransmit: true,
      onAx25Ui(payload) {
        seen.push(payload);
      },
    });
    const fake = fakePort();
    const source = canonicalAx25Call('K5KTF-4');
    const via = canonicalAx25Call('WIDE1-1');
    const ax25 = source && via ? encodeAx25Ui(source, '!3031.12NI09752.74W&K5KTF TX/RX-iGate', [via]) : undefined;
    const kiss = ax25 ? encodeKissData(ax25) : undefined;

    await session.connect('/dev/cu.pg5g', async () => fake.port);
    expect(kiss).toBeDefined();
    fake.push(kiss!.subarray(0, 8));
    fake.push(kiss!.subarray(8));
    await settle();

    expect(seen).toHaveLength(1);
    expect(session.snapshot().kissConfirmed).toBe(true);
    expect(fake.writes).toEqual([]);
    const again = await session.send({ ...draft });
    expect(again.status).toBe('waiting-ack');
    expect(fake.writes).toHaveLength(1);
  });

  it('does not queue a message when My callsign is empty or invalid', async () => {
    const session = createD710HostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    session.setIdentity('N0TST');

    for (const mine of ['', '   ', '1BAD', 'K5']) {
      const result = await session.send({ mine, to: 'K5KTF-4', text: 'Hello' });
      expect(result).toBeUndefined();
    }

    expect(session.snapshot().messages).toEqual([]);
    expect(fake.writes).toEqual([]);

    await confirmKiss(session, fake);
    expect(session.setAckOptIn(true)).toBeUndefined();

    const heard = canonicalAx25Call('K5KTF-4');
    const incoming = heard
      ? encodeAprsMessageFrame(heard, { addressee: 'N0TST', kind: 'text', text: 'Ping', id: '9' })
      : undefined;

    expect(incoming).toBeDefined();

    if (!incoming) {
      return;
    }

    fake.push(incoming);
    await settle();
    expect(fake.writes).toHaveLength(1);

    const ackPayload = pushKissBytes(createKissDecoderState(), fake.writes[0] ?? new Uint8Array()).frames[0]?.data;
    const ackFrame = ackPayload ? parseAx25Ui(ackPayload) : undefined;
    expect(ackFrame ? formatAx25Call(ackFrame.source) : undefined).toBe('N0TST');

    const destinationOnly = await session.send({ mine: 'N0TST', to: '1BAD', text: 'Hi' });
    expect(destinationOnly?.status).toBe('blocked');
    expect(destinationOnly?.detail).toBe(destinationCallsignError('1BAD'));
    expect(session.snapshot().messages.filter((message) => message.status === 'blocked')).toHaveLength(1);
    expect(session.snapshot().messages.find((message) => message.text === 'Ping')).toBeDefined();
  });

  it('queues Not sent for a bad destination and empty text without writing', async () => {
    const session = createD710HostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);

    for (const to of ['1BAD', 'K5KTF-16']) {
      const blocked = await session.send({ mine: 'N0TST', to, text: 'Hi' });
      expect(blocked?.status).toBe('blocked');
      expect(blocked?.detail).toBe(`Destination callsign: ${AX25_CALLSIGN_HINT}`);
    }

    const badDestinationAndText = await session.send({ mine: 'N0TST', to: '1BAD', text: '' });
    expect(badDestinationAndText?.status).toBe('blocked');
    expect(badDestinationAndText?.detail).toBe(`Destination callsign: ${AX25_CALLSIGN_HINT}`);

    const emptyText = await session.send({ mine: 'N0TST', to: 'K5KTF', text: '' });
    expect(emptyText?.status).toBe('blocked');
    expect(emptyText?.detail).toBe('Enter a message');
    expect(fake.writes).toEqual([]);
  });

  it('writes the documented KISS enter command only when asked', async () => {
    let time = 1_000;
    const session = createD710HostSession({ now: () => time });
    const fake = fakePort();

    expect(await session.enterHostKiss()).toMatch(/not open/);
    expect(await session.requestCommandPrompt()).toMatch(/not open/);
    expect(fake.writes).toEqual([]);

    await session.connect('/dev/cu.pg5g', async () => fake.port);
    expect(await session.enterHostKiss()).toMatch(/No cmd:/);
    expect(fake.writes).toEqual([]);

    fake.push(Uint8Array.from([...'cm'].map((character) => character.charCodeAt(0))));
    await settle();
    expect(session.snapshot().commandPhase).toBe('idle');
    expect(await session.enterHostKiss()).toMatch(/No cmd:/);

    expect(await session.requestCommandPrompt()).toBeUndefined();
    expect(fake.writes).toEqual([APRS_COMMAND_INTERRUPT]);
    expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).not.toContain('\r');
    expect(await session.requestCommandPrompt()).toMatch(/Already waiting/);
    expect(fake.writes).toHaveLength(1);
    expect(session.snapshot().commandPhase).toBe('waiting-prompt');

    fake.push(Uint8Array.from([...'d:'].map((character) => character.charCodeAt(0))));
    await settle();
    expect(session.snapshot().commandPhase).toBe('prompt');

    expect(await session.enterHostKiss()).toBeUndefined();
    expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    expect(fake.writes).toHaveLength(2);

    fake.push(Uint8Array.from([...'?EH\r\n'].map((character) => character.charCodeAt(0))));
    await settle();
    expect(session.snapshot().commandPhase).toBe('rejected');
    expect(fake.writes).toHaveLength(2);
    expect(session.snapshot().kissConfirmed).toBe(false);
  });

  it('stamps listen notes from the wall clock and does not freeze them', async () => {
    let time = 1_000;
    const session = createD710HostSession({ now: () => time });
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    time = 31_000;
    await session.disconnect();
    const lines = session.snapshot().trace.filter((line) => line.direction === 'note');

    expect(lines[0]?.at).toBe(1_000);
    expect(lines.at(-1)?.at).toBe(31_000);
    const utcTrace = { timeZone: 'UTC', timeDisplay: { zone: 'utc' as const, clock: '24h' as const } };
    expect(formatTrace(lines, utcTrace)).toContain('00:00:01 UTC');
    expect(formatTrace(lines, utcTrace)).toContain('00:00:31 UTC');
  });

  it('times out a quiet port without a second write, and drops a prompt on reconnect', async () => {
    let time = 10_000;
    const session = createD710HostSession({ now: () => time });
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    await session.requestCommandPrompt();
    time += 4_999;
    session.poll();
    expect(session.snapshot().commandPhase).toBe('waiting-prompt');
    time += 1;
    session.poll();
    expect(session.snapshot().commandPhase).toBe('timed-out');
    expect(fake.writes).toHaveLength(1);

    await session.requestCommandPrompt();
    fake.push(Uint8Array.from([...'cmd:'].map((character) => character.charCodeAt(0))));
    await settle();
    expect(session.snapshot().commandPhase).toBe('prompt');
    await session.disconnect();
    expect(session.snapshot().commandDetail).toMatch(/not kept/);
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    expect(session.snapshot().commandPhase).toBe('idle');
    expect(await session.enterHostKiss()).toMatch(/Nothing was sent/);
    expect(fake.writes).toHaveLength(2);
  });

  it('does not answer a KISS frame with a carriage return, and sends RESTART only after a second prompt', async () => {
    const session = createD710HostSession();
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    await session.requestCommandPrompt();
    fake.push(encodeKissData(Uint8Array.from([1, 2, 3])));
    await settle();
    expect(session.snapshot().commandPhase).toBe('kiss-framed');
    expect(fake.writes).toHaveLength(1);
    expect(fake.writes[0]?.includes(0x0d)).toBe(false);

    session.cancelCommand();
    await session.requestCommandPrompt();
    fake.push(Uint8Array.from([...'cmd:'].map((character) => character.charCodeAt(0))));
    await settle();
    await session.enterHostKiss();
    fake.push(Uint8Array.from([...'KISS ON\r\ncmd:'].map((character) => character.charCodeAt(0))));
    await settle();
    await settle();
    expect(new TextDecoder().decode(fake.writes.at(-1) ?? new Uint8Array())).toBe(APRS_RESTART_COMMAND);
    expect(session.snapshot().commandPhase).toBe('restart-sent');
    expect(session.snapshot().kissConfirmed).toBe(false);
  });

  it('keeps a prompt that arrives as the listener is attached, and splits a banner, echo, and error', async () => {
    const session = createD710HostSession({ now: () => 1_700_000_000_000 });
    const waiting: Uint8Array[] = [];
    let dataListener: ((chunk: Uint8Array) => void) | undefined;
    const writes: Uint8Array[] = [];
    const port = {
      isOpen: true,
      on(event: string, handler: (chunk: Uint8Array) => void) {
        if (event === 'data') {
          dataListener = handler;

          for (const chunk of waiting.splice(0)) {
            handler(chunk);
          }
        }
      },
      off() {
        dataListener = undefined;
      },
      write(bytes: Uint8Array) {
        writes.push(bytes);
      },
      close() {
        this.isOpen = false;
        return Promise.resolve();
      },
    };
    waiting.push(Uint8Array.from([...'Kenwood\r\n'].map((character) => character.charCodeAt(0))));
    await session.connect('/dev/cu.pg5g', async () => port);
    dataListener?.(Uint8Array.from([...'TNC\r\ncmd:'].map((character) => character.charCodeAt(0))));
    dataListener?.(Uint8Array.from([...'KISS'].map((character) => character.charCodeAt(0))));
    dataListener?.(Uint8Array.from([...' ON\r\n?EH\r\n'].map((character) => character.charCodeAt(0))));
    await Promise.resolve();

    const snap = session.snapshot();
    expect(snap.rxChunks).toBe(4);
    expect(snap.commandTextBytes).toBe(snap.rxBytes);
    expect(snap.frames).toBe(0);
    expect(snap.incompleteBytes).toBe(0);
    expect(snap.kissConfirmed).toBe(false);
    expect(snap.trace[0]?.direction).toBe('note');
    expect(snap.trace.map((line) => line.text).join(' ')).toContain('cmd:');
    expect(snap.trace.map((line) => line.text).join(' ')).toContain('?EH');
    expect(writes).toEqual([new TextEncoder().encode(APRS_KISS_ON_COMMAND)]);
    expect(snap.commandPhase).toBe('rejected');
    expect(snap.commandDetail).toMatch(/RESTART was not sent/);

    const partial = Uint8Array.from([0xc0, 0x00, 0x01]);
    dataListener?.(partial);
    expect(session.snapshot().incompleteBytes).toBe(2);
    expect(session.snapshot().frames).toBe(0);
    expect(session.snapshot().trace.at(-1)?.note).toContain('incomplete');

    session.clearTrace();
    expect(session.snapshot().trace).toEqual([]);
    expect(session.snapshot().rxBytes).toBeGreaterThan(0);
  });

  it('records every byte of an arbitrarily split banner, accepts cmd: on this connection, and drops it on disconnect', async () => {
    const session = createD710HostSession({ now: () => 1_700_000_000_000 });
    const banner = '0\r\nHB 1200\r\ncmd:';
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);

    for (let index = 0; index < banner.length; index += 1) {
      fake.push(Uint8Array.of(banner.charCodeAt(index)));
    }

    const before = session.snapshot();
    const recorded = before.trace
      .filter((line) => line.direction === 'rx')
      .map((line) => line.text)
      .join('');
    expect(recorded).toBe(escapeSerialText(Uint8Array.from([...banner].map((character) => character.charCodeAt(0)))));
    expect(recorded.endsWith(':')).toBe(true);
    expect(before.rxChunks).toBe(banner.length);
    expect(before.rxBytes).toBe(banner.length);
    expect(before.commandPhase).toBe('waiting-accept');
    expect(before.commandDetail).toMatch(/Entering host KISS|KISS ON written/);
    expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);

    expect(await session.requestCommandPrompt()).toMatch(/Already waiting|Nothing was sent/);
    expect(fake.writes).toHaveLength(1);

    await session.disconnect();
    await session.connect('/dev/cu.pg5g', async () => {
      fake.port.isOpen = true;
      return fake.port;
    });
    expect(session.snapshot().commandPhase).toBe('idle');
    fake.push(Uint8Array.from([...'cmd'].map((character) => character.charCodeAt(0))));
    expect(session.snapshot().commandPhase).toBe('idle');
    await session.requestCommandPrompt();
    expect(session.snapshot().commandPhase).toBe('waiting-prompt');
    expect(fake.writes[1]).toEqual(APRS_COMMAND_INTERRUPT);
    expect(fake.writes).toHaveLength(2);
  });

  it('keeps the 27-byte hardware slice intact and does not accept it as cmd:', async () => {
    const session = createD710HostSession({ now: () => 1_700_000_000_000 });
    const slice = Uint8Array.from([
      0x41, 0x20, 0x31, 0x31, 0x30, 0x31, 0x30, 0x31, 0x30, 0x30, 0x30, 0x30, 0x30, 0x30, 0x0d, 0x0a, 0x48, 0x42,
      0x20, 0x31, 0x32, 0x30, 0x30, 0x0d, 0x0a, 0x63, 0x6d,
    ]);
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    fake.push(slice);

    const before = session.snapshot();
    const recorded = before.trace.filter((line) => line.direction === 'rx').map((line) => line.text).join('');
    expect(recorded).toBe(escapeSerialText(slice));
    expect(before.rxBytes).toBe(27);
    expect(before.commandPhase).toBe('idle');

    await session.requestCommandPrompt();
    fake.push(slice);
    expect(session.snapshot().commandPhase).toBe('waiting-prompt');
    expect(fake.writes).toEqual([APRS_COMMAND_INTERRUPT]);

    fake.push(Uint8Array.from([0x64, 0x3a]));
    expect(session.snapshot().commandPhase).toBe('prompt');
    expect(fake.writes).toHaveLength(1);
  });

  it('treats the 24-byte HBAUD reply as this connection prompt and does not send Ctrl+C', async () => {
    const clock = { t: 1_700_000_000_000 };
    const session = createD710HostSession({ useRetryClock: true, now: () => clock.t });
    const reply = Uint8Array.from([
      0x3a, 0x48, 0x42, 0x41, 0x55, 0x44, 0x20, 0x20, 0x20, 0x20, 0x77, 0x61, 0x73, 0x20, 0x31, 0x32, 0x30, 0x30,
      0x0d, 0x0a, 0x63, 0x6d, 0x64, 0x3a,
    ]);
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    fake.push(reply);

    expect(new TextDecoder().decode(reply)).toBe(':HBAUD    was 1200\r\ncmd:');
    expect(session.snapshot().rxBytes).toBe(24);
    expect(fake.writes).toHaveLength(0);

    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    expect(session.snapshot().commandPhase).toBe('waiting-accept');
    expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    expect(fake.writes.some((frame) => frame.includes(0x03))).toBe(false);
    expect(await session.requestCommandPrompt()).toMatch(/Already waiting/);

    await session.disconnect();
    await session.connect('/dev/cu.pg5g', async () => {
      fake.port.isOpen = true;
      return fake.port;
    });
    expect(session.snapshot().commandPhase).toBe('idle');
    expect(await session.enterHostKiss()).toMatch(/Nothing was sent/);
    expect(fake.writes).toHaveLength(1);
  });

  it('records hardware RTS/CTS on Listen and does not write', async () => {
    const session = createD710HostSession({ now: () => 1_700_000_000_000 });
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port, { flowControl: 'hardware' });
    expect(session.snapshot().hostFlow).toBe('hardware');
    expect(session.snapshot().trace[0]?.note).toBe(hostListenNote('hardware'));
    expect(session.snapshot().bytesWritten).toBe(0);
    expect(fake.writes).toEqual([]);
  });

  it('keeps a 28-byte DA/HB tail without a colon idle, and logs KISS ON only after the plugin accepts 8 bytes', async () => {
    const tail = new TextEncoder().encode('A 110101000000\r\nHB 1200\r\ncmd');
    expect(tail).toHaveLength(28);
    const clock = { t: 1_700_000_000_000 };
    const session = createD710HostSession({ useRetryClock: true, now: () => clock.t });
    const fake = fakePort();
    let release: (count: number) => void = () => undefined;
    fake.port.write = (bytes) =>
      new Promise<number>((resolve) => {
        fake.writes.push(bytes);
        release = resolve;
      });
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    fake.push(tail);
    expect(session.snapshot().commandPhase).toBe('idle');
    expect(session.snapshot().rxBytes).toBe(28);

    fake.push(new TextEncoder().encode('HBAUD    was 1200\r\ncmd:'));
    expect(fake.writes).toHaveLength(0);
    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    expect(session.snapshot().commandPhase).toBe('waiting-accept');
    expect(session.snapshot().trace.some((line) => line.direction === 'tx-command')).toBe(false);
    release(8);
    await settle();
    expect(session.snapshot().commandPhase).toBe('waiting-accept');
    expect(session.snapshot().commandDetail).toMatch(/Plugin accepted 8 bytes/);
    expect(session.snapshot().bytesWritten).toBe(8);
    expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
  });

  it('does not wait for cmd: when the plugin rejects KISS ON', async () => {
    const session = createD710HostSession({ now: () => 1_700_000_000_000 });
    const fake = fakePort();
    fake.port.write = () => {
      throw new Error('serial port lock timeout after 250 ms');
    };
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    fake.push(new TextEncoder().encode('cmd:'));
    await settle();
    expect(session.snapshot().commandDetail).toMatch(/lock timeout/);
    expect(session.snapshot().commandDetail).toMatch(/RESTART was not sent/);
    expect(session.snapshot().commandPhase).toBe('rejected');
    expect(session.snapshot().bytesWritten).toBe(0);
    expect(session.snapshot().trace.some((line) => line.direction === 'tx-command')).toBe(false);
    session.poll();
    expect(session.snapshot().commandPhase).toBe('rejected');
  });

  it('escapes binary and markup, and drops only the oldest lines', () => {
    const hostile = Uint8Array.from([0x00, 0x11, 0x13, 0x3c, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x3e, 0xc0]);
    const escaped = escapeSerialText(hostile);

    expect(escaped).not.toContain('<');
    expect(escaped).not.toContain('>');
    expect(escaped).toContain('\\x00');
    expect(escaped).toContain('\\x11');
    expect(escaped).toContain('\\xc0');
    const utcTrace = { timeZone: 'UTC', timeDisplay: { zone: 'utc' as const, clock: '24h' as const } };
    expect(formatTrace(APRS_HOST_TRACE_FIXTURE, utcTrace)).toContain('FIXTURE, not from the radio');
    expect(formatTrace(APRS_HOST_TRACE_FIXTURE, utcTrace)).not.toContain('<script>');

    vi.useFakeTimers();
    let time = 0;
    const session = createD710HostSession({ now: () => time });
    const chunks = Array.from({ length: APRS_TRACE_CAP + 5 }, (_, index) => Uint8Array.from([index & 0xff]));
    let listener: ((chunk: Uint8Array) => void) | undefined;
    const port = {
      isOpen: true,
      on(event: string, handler: (chunk: Uint8Array) => void) {
        if (event === 'data') {
          listener = handler;
        }
      },
      off() {
        listener = undefined;
      },
      close() {
        this.isOpen = false;
        return Promise.resolve();
      },
    };

    return session.connect('/dev/cu.pg5g', async () => port).then(async () => {
      try {
        for (const chunk of chunks) {
          time += 25;
          listener?.(chunk);
        }

        await vi.advanceTimersByTimeAsync(20);
        const snap = session.snapshot();
        expect(snap.trace.filter((line) => line.direction === 'rx' && !line.provisional)).toHaveLength(APRS_TRACE_CAP - 1);
        expect(snap.traceDropped).toBe(8);
        expect(snap.rxChunks).toBe(APRS_TRACE_CAP + 5);
        expect(snap.rxBytes).toBe(APRS_TRACE_CAP + 5);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it('does not write a Kenwood command when the radio has no host procedure', async () => {
    const session = createAprsHostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    expect(await session.requestCommandPrompt()).toMatch(/no host command/);
    expect(await session.enterHostKiss()).toMatch(/no host command/);
    fake.push(new TextEncoder().encode('cmd:'));
    await settle();
    expect(session.snapshot().commandPhase).toBe('idle');
    expect(fake.writes).toEqual([]);
    await confirmKiss(session, fake);
    const sent = await session.send(draft);
    expect(sent.status).toBe('waiting-ack');
    fake.push(new TextEncoder().encode('cmd:'));
    await settle();
    expect(session.snapshot().kissConfirmed).toBe(true);
    expect(session.snapshot().messages.find((message) => message.key === sent.key)?.status).toBe('waiting-ack');
  });

  it('writes the module host procedure and not the TM-D710 enter sequence', async () => {
    const session = createAprsHostSession({
      host: {
        entry: 'command',
        interrupt: Uint8Array.of(0x15),
        prompt: 'ok>',
        errorReply: 'ERR',
        waitMs: 5000,
        listenMs: 3000,
        enter: [{ text: 'HOST\r', label: 'HOST' }],
      },
    });
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    fake.push(new TextEncoder().encode('ok>'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).toBe('HOST\r');
    const written = fake.writes.map((frame) => new TextDecoder().decode(frame)).join('\n');
    expect(written).not.toContain('KISS ON');
    expect(written).not.toContain('RESTART');
    expect(session.snapshot().commandPhase).toBe('restart-sent');
    expect(session.snapshot().kissConfirmed).toBe(false);
  });
});

describe('host Connect detection', () => {
  function moduleLink(kissExit?: Uint8Array, promptNudge?: Uint8Array) {
    return {
      entry: 'command' as const,
      interrupt: Uint8Array.of(0x15),
      prompt: 'ok>',
      errorReply: 'ERR',
      waitMs: 1000,
      listenMs: 3000,
      kissExit,
      promptNudge,
      enter: [
        { text: 'HOST\r', label: 'HOST' },
        { text: 'GO\r', label: 'GO' },
      ],
    };
  }

  function kissUi(): Uint8Array {
    const heard = canonicalAx25Call('N0HRD');
    const ax25 = heard ? encodeAx25Ui(heard, '>Heard') : undefined;
    if (!ax25) {
      throw new Error('frame');
    }

    return encodeKissData(ax25);
  }

  it('stops on a KISS frame and writes nothing', async () => {
    let time = 1_000;
    const session = createAprsHostSession({ now: () => time, host: moduleLink() });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    fake.push(kissUi());
    await settle();
    time += 20_000;
    session.poll();
    await settle();

    expect(fake.writes).toEqual([]);
    expect(session.snapshot().detectPhase).toBe('waiting-traffic');
    expect(session.snapshot().detectDetail).toBe('AX.25 UI seen.');
    expect(session.snapshot().kissConfirmed).toBe(true);
    expect(session.snapshot().trace.some((line) => line.note.includes('AX.25 UI seen.'))).toBe(true);
  });

  it('enters from the prompt once, then waits for traffic', async () => {
    const session = createAprsHostSession({ host: moduleLink() });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    fake.push(new TextEncoder().encode('TNC\r\nok>'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).toBe('HOST\r');
    expect(fake.writes).toHaveLength(1);

    fake.push(new TextEncoder().encode('ok>'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).toBe('GO\r');
    expect(fake.writes).toHaveLength(2);
    expect(session.snapshot().detectPhase).toBe('waiting-traffic');
    expect(session.snapshot().detectDetail).toContain('KISS on, waiting for traffic');
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(session.snapshot().trace.some((line) => line.direction === 'tx-command' && line.note.includes('HOST'))).toBe(true);
  });

  it('writes the interrupt once on silence and stops when kissExit is absent', async () => {
    let time = 5_000;
    const session = createAprsHostSession({ now: () => time, host: moduleLink() });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    time += 2_999;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([]);
    time += 1;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([Uint8Array.of(0x15)]);
    time += 1_000;
    session.poll();
    await settle();
    expect(fake.writes).toHaveLength(1);
    expect(session.snapshot().detectPhase).toBe('failed');
    expect(session.snapshot().detectDetail).toContain('not answering');
    expect(session.snapshot().detectDetail).toContain('PACKET mode');
    expect(session.snapshot().sawMonitorLine).toBe(false);
    expect(session.snapshot().frames).toBe(0);
    expect(session.snapshot().commandTextBytes).toBe(0);
    const written = fake.writes.map((frame) => new TextDecoder().decode(frame)).join('\n');
    expect(written).not.toContain('HOST');
    expect(written).not.toContain('\r');
  });

  it('sends a declared kissExit once after silence, then the enter steps', async () => {
    let time = 5_000;
    const exit = Uint8Array.of(0xc0, 0xff, 0xc0);
    const session = createAprsHostSession({ now: () => time, host: moduleLink(exit) });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    time += 3_000;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([Uint8Array.of(0x15)]);
    time += 1_000;
    session.poll();
    await settle();
    expect(fake.writes[1]).toEqual(exit);
    expect(fake.writes).toHaveLength(2);

    fake.push(new TextEncoder().encode('ok>'));
    await settle();
    fake.push(new TextEncoder().encode('ok>'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[2] ?? new Uint8Array())).toBe('HOST\r');
    expect(new TextDecoder().decode(fake.writes[3] ?? new Uint8Array())).toBe('GO\r');
    expect(fake.writes).toHaveLength(4);
    expect(session.snapshot().detectDetail).toContain('waiting for traffic');
  });

  it('asks once for the prompt when monitor text has no cmd:, then enters', async () => {
    let time = 50_000;
    const session = createAprsHostSession({ now: () => time, host: d710AprsHostLink() });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    const monitor = [
      'K5KTF-4>APRX29,WIDE2-1:!3031.12NI09752.74W&K5KTF TX/RX-iGate\r\n',
      'K5KTF-4>APRX29,KF5END-4*:!3031.12NI09752.74W&K5KTF TX/RX-iGate\r\n',
      "' (1120'msl) -- No Windoze Here!!\r\n",
    ].join('');
    fake.push(new TextEncoder().encode(monitor));
    await settle();

    expect(session.snapshot().frames).toBe(0);
    expect(session.snapshot().incompleteBytes).toBe(0);
    expect(session.snapshot().commandTextBytes).toBe(monitor.length);
    expect(session.snapshot().detectDetail).toContain('Command text seen. Waiting for cmd:.');
    expect(session.snapshot().detectDetail).toContain('Last ');
    expect(session.snapshot().detectDetail).toContain('No Windoze');
    expect(fake.writes).toEqual([]);

    time += 4_999;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([]);

    time += 1;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([APRS_COMMAND_INTERRUPT]);
    expect(session.snapshot().detectPhase).toBe('awaiting-prompt');

    fake.push(new TextEncoder().encode('cmd:'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);

    fake.push(new TextEncoder().encode('cmd:'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[2] ?? new Uint8Array())).toBe(APRS_RESTART_COMMAND);

    fake.push(kissUi());
    await settle();
    expect(session.snapshot().kissConfirmed).toBe(true);
    expect(session.snapshot().frames).toBe(1);
    expect(session.snapshot().detectDetail).toContain('AX.25 UI seen');
    const written = fake.writes.map((frame) => new TextDecoder().decode(frame)).join('\n');
    expect(written).toBe(`${new TextDecoder().decode(APRS_COMMAND_INTERRUPT)}\n${APRS_KISS_ON_COMMAND}\n${APRS_RESTART_COMMAND}`);
    expect(written).not.toContain('HB');
    expect(written).not.toContain('RESET');
    expect(written).not.toContain('XFLOW');
    expect(written).not.toContain('KISS OFF');
    expect(fake.writes[0]).toEqual(Uint8Array.of(0x03, 0x03, 0x03));
  });

  it('stops after one prompt request when monitor text never prints the prompt', async () => {
    let time = 8_000;
    const exit = Uint8Array.of(0xc0, 0xff, 0xc0);
    const session = createAprsHostSession({ now: () => time, host: moduleLink(exit) });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    fake.push(new TextEncoder().encode('K5KTF-4>APRX29,WIDE2-1:!3031.12NI09752.74W&K5KTF TX/RX-iGate\r\n'));
    await settle();
    time += 1_000;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([Uint8Array.of(0x15)]);

    fake.push(new TextEncoder().encode("' (1120'msl) -- No Windoze Here!!\r\n"));
    time += 1_000;
    session.poll();
    await settle();
    expect(fake.writes).toHaveLength(1);
    expect(fake.writes[0]).toEqual(Uint8Array.of(0x15));
    expect(session.snapshot().detectPhase).toBe('failed');
    expect(session.snapshot().detectDetail).toContain('Command-mode text was seen');
    expect(session.snapshot().detectDetail).not.toContain('PACKET mode');
    expect(session.snapshot().sawMonitorLine).toBe(true);
    expect(session.snapshot().frames).toBe(0);
    expect(session.snapshot().commandTextBytes).toBeGreaterThan(0);
    expect(session.snapshot().incompleteBytes).toBe(0);
    expect(fake.writes.some((frame) => frame.includes(0xc0))).toBe(false);
    expect(fake.writes.some((frame) => frame.includes(0x0d))).toBe(false);
  });

  it('records a TNC2 line split across reads and does not write past the prompt request', async () => {
    let time = 8_000;
    const session = createAprsHostSession({ now: () => time, host: moduleLink() });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    fake.push(new TextEncoder().encode('K5KTF-4>APRX29,WIDE2-1'));
    await settle();
    expect(session.snapshot().sawMonitorLine).toBe(false);
    fake.push(new TextEncoder().encode(':!3031.12NI09752.74W&K5KTF TX/RX-iGate\r\n'));
    await settle();
    expect(session.snapshot().sawMonitorLine).toBe(true);
    expect(session.snapshot().frames).toBe(0);
    expect(fake.writes).toEqual([]);
    time += 1_000;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([Uint8Array.of(0x15)]);
    time += 1_000;
    session.poll();
    await settle();
    expect(session.snapshot().detectPhase).toBe('failed');
    expect(session.snapshot().sawMonitorLine).toBe(true);
    expect(session.retryDetection()).toBeUndefined();
    expect(session.snapshot().sawMonitorLine).toBe(false);
    expect(fake.writes).toEqual([Uint8Array.of(0x15)]);
  });

  it('marks a TNC2 line that arrives after silence without writing again', async () => {
    let time = 5_000;
    const session = createAprsHostSession({ now: () => time, host: moduleLink() });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    time += 3_000;
    session.poll();
    await settle();
    time += 1_000;
    session.poll();
    await settle();
    expect(session.snapshot().detectPhase).toBe('failed');
    expect(session.snapshot().sawMonitorLine).toBe(false);
    fake.push(new TextEncoder().encode('K5KTF-4>APRX29,WIDE2-1:!3031.12NI09752.74W&K5KTF\r\n'));
    await settle();
    expect(session.snapshot().sawMonitorLine).toBe(true);
    expect(session.snapshot().detectPhase).toBe('failed');
    expect(fake.writes).toEqual([Uint8Array.of(0x15)]);
    expect(session.snapshot().frames).toBe(0);
  });

  it('writes a declared prompt nudge once when monitor text continues, then enters', async () => {
    let time = 40_000;
    const session = createAprsHostSession({ now: () => time, host: moduleLink(undefined, Uint8Array.of(0x0d)) });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    fake.push(new TextEncoder().encode('K5KTF-4>APRX29,WIDE2-1:!3031.12NI09752.74W&K5KTF TX/RX-iGate\r\n'));
    await settle();
    time += 1_000;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([Uint8Array.of(0x15)]);

    fake.push(new TextEncoder().encode('KF5END-4>APDW18:!3030.33N/09750.62W[Cedar Park, TX\r\n'));
    time += 1_000;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([Uint8Array.of(0x15), Uint8Array.of(0x0d)]);
    expect(session.snapshot().detectPhase).toBe('awaiting-prompt');

    fake.push(new TextEncoder().encode('ok>'));
    await settle();
    fake.push(new TextEncoder().encode('ok>'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[2] ?? new Uint8Array())).toBe('HOST\r');
    expect(new TextDecoder().decode(fake.writes[3] ?? new Uint8Array())).toBe('GO\r');
    expect(session.snapshot().detectDetail).toContain('waiting for traffic');
    const written = fake.writes.map((frame) => new TextDecoder().decode(frame)).join('\n');
    expect(written).not.toContain('HB');
    expect(written).not.toContain('RESET');
    expect(written).not.toContain('XFLOW');
    expect(written).not.toContain('KISS OFF');
  });

  it('nudges once after the interrupt when monitor text stops, and does not send kissExit', async () => {
    let time = 12_000;
    const exit = Uint8Array.of(0xc0, 0xff, 0xc0);
    const session = createAprsHostSession({ now: () => time, host: moduleLink(exit, Uint8Array.of(0x0d)) });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    fake.push(new TextEncoder().encode('K5KTF-4>APRX29,WIDE2-1:!3031.12NI09752.74W&K5KTF TX/RX-iGate\r\n'));
    await settle();
    time += 1_000;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([Uint8Array.of(0x15)]);
    time += 1_000;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([Uint8Array.of(0x15), Uint8Array.of(0x0d)]);
    expect(session.snapshot().detectPhase).toBe('awaiting-prompt');
    time += 1_000;
    session.poll();
    await settle();
    expect(fake.writes).toHaveLength(2);
    expect(session.snapshot().detectPhase).toBe('failed');
    expect(session.snapshot().detectDetail).toContain('Command-mode text was seen');
    expect(session.snapshot().detectDetail).not.toContain('PACKET mode');
    expect(fake.writes.some((frame) => frame.includes(0xc0))).toBe(false);
  });

  it('enters when cmd: is already in the open buffer after startup output quiets', async () => {
    const clock = { t: 1_000 };
    const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
    const fake = fakePort();
    const banner = 'DA 110101000000\r\nHB 1200\r\ncmd:HBAUD    was 1200\r\ncmd:';
    const attach = fake.port.on.bind(fake.port);
    fake.port.on = (event, handler) => {
      attach(event, handler);
      if (event === 'data') {
        (handler as (chunk: Uint8Array) => void)(new TextEncoder().encode(banner));
      }
    };
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    await settle();
    expect(session.snapshot().frames).toBe(0);
    expect(session.snapshot().commandTextBytes).toBe(banner.length);
    expect(fake.writes).toHaveLength(0);

    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    expect(fake.writes).toHaveLength(1);
    expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);

    fake.push(new TextEncoder().encode('KISS     was OFF\r\ncmd:'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).toBe(APRS_RESTART_COMMAND);
    fake.push(kissUi());
    await settle();
    expect(session.snapshot().kissConfirmed).toBe(true);
    expect(session.snapshot().detectDetail).toContain('AX.25 UI seen');
    const written = fake.writes.map((frame) => new TextDecoder().decode(frame)).join('\n');
    expect(written).toBe(`${APRS_KISS_ON_COMMAND}\n${APRS_RESTART_COMMAND}`);
    expect(fake.writes.some((frame) => frame.length === 3 && frame.every((byte) => byte === 0x03))).toBe(false);
    expect(fake.writes.some((frame) => frame.length === 3 && frame[0] === 0xc0)).toBe(false);
  });

  it('writes KISS ON and RESTART once for the startup banner, then waits', async () => {
    const clock = { t: 1_000 };
    const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
    const fake = fakePort();
    const banner = 'A 110101000000\r\nHB 1200\r\ncmd:HBAUD    was 1200\r\ncmd:';
    expect(new TextEncoder().encode(banner)).toHaveLength(52);
    const attach = fake.port.on.bind(fake.port);
    fake.port.on = (event, handler) => {
      attach(event, handler);
      if (event === 'data') {
        (handler as (chunk: Uint8Array) => void)(new TextEncoder().encode(banner));
      }
    };
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    await settle();
    expect(fake.writes).toHaveLength(0);

    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    expect(fake.writes.map((frame) => new TextDecoder().decode(frame))).toEqual([APRS_KISS_ON_COMMAND]);

    fake.push(new TextEncoder().encode(APRS_KISS_ON_COMMAND));
    await settle();
    fake.push(new TextEncoder().encode('KISS     was OFF\r\ncmd:'));
    await settle();
    fake.push(new TextEncoder().encode('RESTART\r\n'));
    await settle();
    fake.push(Uint8Array.of(0x0a));
    await settle();

    expect(fake.writes.map((frame) => new TextDecoder().decode(frame))).toEqual([
      APRS_KISS_ON_COMMAND,
      APRS_RESTART_COMMAND,
    ]);
    expect(session.snapshot().detectPhase).toBe('waiting-traffic');
    expect(session.snapshot().detectDetail).toContain('KISS on, waiting for traffic');
    expect(session.snapshot().commandPhase).toBe('restart-sent');
    expect(session.snapshot().commandPhase).not.toBe('waiting-accept');
    expect(session.snapshot().frames).toBe(0);
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(session.snapshot().detectPhase).toBe('waiting-traffic');
  });

  it('does not treat an echoed KISS return as a received frame, then enters on cmd:', async () => {
    let time = 70_000;
    const exit = Uint8Array.of(0xc0, 0xff, 0xc0);
    const session = createAprsHostSession({ now: () => time, host: moduleLink(exit) });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    time += 3_000;
    session.poll();
    await settle();
    time += 1_000;
    session.poll();
    await settle();
    expect(fake.writes[0]).toEqual(Uint8Array.of(0x15));
    expect(fake.writes[1]).toEqual(exit);

    fake.push(exit);
    await settle();
    expect(session.snapshot().frames).toBe(0);
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(session.snapshot().detectPhase).not.toBe('waiting-traffic');
    expect(session.snapshot().detectDetail).not.toContain('KISS on');
    expect(session.snapshot().trace.some((line) => line.note.includes('echo of the last write'))).toBe(true);

    fake.push(new TextEncoder().encode('ok>'));
    await settle();
    fake.push(new TextEncoder().encode('ok>'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[2] ?? new Uint8Array())).toBe('HOST\r');
    expect(new TextDecoder().decode(fake.writes[3] ?? new Uint8Array())).toBe('GO\r');
    expect(session.snapshot().detectDetail).toContain('waiting for traffic');
  });

  it('does not end detection on an unsolicited KISS return', async () => {
    let time = 2_000;
    const session = createAprsHostSession({ now: () => time, host: moduleLink() });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    fake.push(Uint8Array.of(0xc0, 0xff, 0xc0));
    await settle();
    expect(session.snapshot().frames).toBe(0);
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(session.snapshot().detectPhase).toBe('listening');
    expect(session.snapshot().trace.some((line) => line.note.includes('KISS return, not a data frame'))).toBe(true);
    time += 3_000;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([Uint8Array.of(0x15)]);
  });

  it('does not write when the radio has no host procedure, even after the listen window', async () => {
    let time = 1_000;
    const session = createAprsHostSession({ now: () => time });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    time += 30_000;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([]);
    expect(session.retryDetection()).toMatch(/no host command/);
  });

  it('classifies the captured Mic-E frame as AX.25 UI', async () => {
    const payload = hexBytes(
      '66 a0 a6 b0 64 b0 60 96 92 6a 8a a6 ac e1 03 f0 60 7d 42 6a 6f 48 68 6a 2f 60 22 36 40 7d 4a 65 65 70 69 6e 67 20 64 6f 77 6e 20 74 68 65 20 72 6f 61 64 5f 25 0d',
    );
    const session = createAprsHostSession({ host: moduleLink() });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    fake.push(encodeKissData(payload));
    await settle();
    expect(session.snapshot().kissConfirmed).toBe(true);
    expect(session.snapshot().frames).toBe(1);
    expect(session.snapshot().trace.some((line) => line.note.includes('AX.25 UI'))).toBe(true);
    expect(fake.writes).toEqual([]);
  });

  it('enters KISS again when a power cycle prints cmd: after a UI frame', async () => {
    const clock = { t: 2_000_000_000_000 };
    const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    const frameA = hexBytes(
      'c0 00 82 a0 a8 66 62 62 60 9c 68 70 64 64 86 60 ae 92 88 8a 64 40 63 03 f0 2f 31 36 32 37 34 30 68 33 30 33 34 2e 30 30 4e 2f 30 39 37 33 37 2e 39 36 57 27 32 33 37 2f 31 32 34 2f 41 3d 30 30 31 37 34 35 c0',
    );
    fake.push(frameA);
    await settle();
    expect(session.snapshot().kissConfirmed).toBe(true);
    expect(session.snapshot().frames).toBe(1);
    expect(session.snapshot().incompleteBytes).toBe(0);
    expect(fake.writes).toEqual([]);

    const banner = '\r\n\r\n\r\nKenwood Radio Modem\r\nAX.25 Level 2 Version 2.0\r\nRelease 09/Mar/11 3Chip ver 1.02\r\nChecksum $1859\r\ncmd:';
    fake.push(new TextEncoder().encode(banner));
    await settle();

    const lost = session.snapshot();
    expect(lost.kissConfirmed).toBe(false);
    expect(lost.incompleteBytes).toBe(0);
    expect(lost.commandTextBytes).toBe(banner.length);
    expect(fake.writes).toHaveLength(0);

    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    expect(session.snapshot().detectPhase).toBe('entering');
    expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    expect(fake.writes).toHaveLength(1);

    const rest = 'DA 110101000000\r\ncmd:HB 1200\r\nHBAUD    was 1200\r\ncmd:N4822C>APT311,WIDE2-1:/171242h3037.37N/09737.96W>\r\n';
    fake.push(new TextEncoder().encode('KISS     was OFF\r\ncmd:'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).toBe(APRS_RESTART_COMMAND);

    fake.push(frameA);
    await settle();
    expect(session.snapshot().kissConfirmed).toBe(true);
    expect(session.snapshot().frames).toBe(2);
    expect(session.snapshot().detectDetail).toContain('AX.25 UI seen');
    const written = fake.writes.map((frame) => new TextDecoder().decode(frame)).join('\n');
    expect(written).toBe(`${APRS_KISS_ON_COMMAND}\n${APRS_RESTART_COMMAND}`);
    expect(written).not.toContain('HB');
    expect(written).not.toContain('RESET');
    expect(written).not.toContain('XFLOW');
    expect(written).not.toContain('KISS OFF');
    expect(fake.writes.some((frame) => frame.length === 3 && frame.every((byte) => byte === 0x03))).toBe(false);
  });

  it('resets a stale KISS hold when detection is retried', async () => {
    let time = 10_000;
    const session = createD710HostSession({ now: () => time, allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    const frameA = hexBytes(
      'c0 00 82 a0 a8 66 62 62 60 9c 68 70 64 64 86 60 ae 92 88 8a 64 40 63 03 f0 2f 31 36 32 37 34 30 68 33 30 33 34 2e 30 30 4e 2f 30 39 37 33 37 2e 39 36 57 27 32 33 37 2f 31 32 34 2f 41 3d 30 30 31 37 34 35 c0',
    );
    fake.push(frameA);
    await settle();
    fake.push(Uint8Array.of(0xc0, 0x00, 0x11, 0x22));
    expect(session.snapshot().incompleteBytes).toBe(3);
    expect(session.retryDetection()).toBeUndefined();
    expect(session.snapshot().incompleteBytes).toBe(0);
    expect(session.snapshot().detectPhase).toBe('listening');
    expect(fake.writes).toEqual([]);

    time += 3_000;
    session.poll();
    await settle();
    expect(session.snapshot().detectDetail).not.toMatch(/incomplete KISS frame/u);
    expect(fake.writes).toEqual([APRS_COMMAND_INTERRUPT]);
  });

  it('treats an unframed KISS leftover at open as traffic and writes nothing', async () => {
    let time = 5_000;
    const exit = Uint8Array.of(0xc0, 0xff, 0xc0);
    const session = createAprsHostSession({
      now: () => time,
      allowHardwareTransmit: true,
      host: { ...d710AprsHostLink(), kissExit: exit },
    });
    const fake = fakePort();
    const source = canonicalAx25Call('K5KTF-9');
    const ax25 = source ? encodeAx25Ui(source, 'APTT4') : undefined;

    if (!ax25) {
      throw new Error('frame');
    }

    const unframed = new Uint8Array(ax25.length + 1);
    unframed[0] = 0x00;
    unframed.set(ax25, 1);
    const attach = fake.port.on.bind(fake.port);
    fake.port.on = (event, handler) => {
      attach(event, handler);

      if (event === 'data') {
        (handler as (chunk: Uint8Array) => void)(unframed);
      }
    };

    await session.connect('/dev/ttyUSB0', async () => fake.port);
    await settle();
    expect(fake.writes).toEqual([]);
    expect(session.snapshot().frames).toBe(0);
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(session.snapshot().detectPhase).toBe('waiting-traffic');
    expect(session.snapshot().detectDetail).toContain('not silence');
    expect(session.snapshot().detectDetail).toContain('Nothing was sent');

    time += 20_000;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([]);
    expect(session.snapshot().detectPhase).toBe('waiting-traffic');
    expect(session.snapshot().detectDetail).not.toContain('not answering');
  });

  it('re-runs KISS ON when setup text arrives after KISS ON and before RESTART', async () => {
    const clock = { t: 1_000 };
    const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
    const fake = fakePort();
    const banner = 'DA 110101000000\r\nHB 1200\r\ncmd:HBAUD    was 1200\r\ncmd:';
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    fake.push(new TextEncoder().encode(banner));
    await settle();
    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    expect(fake.writes).toHaveLength(1);
    fake.push(new TextEncoder().encode('cmd:HB 1200\r\n'));
    await settle();
    expect(fake.writes).toHaveLength(1);
    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    expect(fake.writes).toHaveLength(1);
    fake.push(new TextEncoder().encode('KISS     was OFF\r\ncmd:'));
    await settle();
    expect(fake.writes.map((frame) => new TextDecoder().decode(frame))).toEqual([
      APRS_KISS_ON_COMMAND,
      APRS_KISS_ON_COMMAND,
    ]);
    fake.push(new TextEncoder().encode('KISS     was OFF\r\ncmd:'));
    await settle();
    expect(fake.writes.map((frame) => new TextDecoder().decode(frame))).toEqual([
      APRS_KISS_ON_COMMAND,
      APRS_KISS_ON_COMMAND,
      APRS_RESTART_COMMAND,
    ]);
  });

  it('enters KISS when cmd: follows an unframed AX.25 leftover', async () => {
    const clock = { t: 1_000 };
    const session = createAprsHostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
      host: { ...d710AprsHostLink(), kissExit: Uint8Array.of(0xc0, 0xff, 0xc0) },
    });
    const fake = fakePort();
    const source = canonicalAx25Call('K5KTF-9');
    const ax25 = source ? encodeAx25Ui(source, 'APTT4') : undefined;

    if (!ax25) {
      throw new Error('frame');
    }

    const unframed = new Uint8Array(ax25.length + 1);
    unframed[0] = 0x00;
    unframed.set(ax25, 1);
    const attach = fake.port.on.bind(fake.port);
    fake.port.on = (event, handler) => {
      attach(event, handler);

      if (event === 'data') {
        (handler as (chunk: Uint8Array) => void)(unframed);
      }
    };

    await session.connect('/dev/ttyUSB0', async () => fake.port);
    await settle();
    expect(session.snapshot().detectPhase).toBe('waiting-traffic');
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(fake.writes).toEqual([]);

    const banner = '\r\n\r\n\r\nKenwood Radio Modem\r\nAX.25 Level 2 Version 2.0\r\ncmd:';
    fake.push(new TextEncoder().encode(banner));
    await settle();
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(session.snapshot().frames).toBe(0);
    expect(fake.writes).toHaveLength(0);

    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    expect(fake.writes).toHaveLength(1);

    fake.push(new TextEncoder().encode('KISS     was OFF\r\ncmd:'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).toBe(APRS_RESTART_COMMAND);
    expect(fake.writes.some((frame) => frame.includes(0xc0))).toBe(false);
    expect(fake.writes.some((frame) => frame.length === 3 && frame.every((byte) => byte === 0x03))).toBe(false);
  });

  it('does not treat a monitor fragment with ESC and FEND as KISS, then enters on the banner', async () => {
    const clock = { t: 1_000 };
    const session = createAprsHostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
      host: { ...d710AprsHostLink(), kissExit: Uint8Array.of(0xc0, 0xff, 0xc0) },
    });
    const fake = fakePort();
    const text = new TextEncoder().encode('.K5KTF.com 12.4V 104F');
    const fragment = new Uint8Array(text.length + 5);
    fragment.set(text);
    fragment[text.length] = 0x1b;
    fragment[text.length + 1] = 0x5b;
    fragment[text.length + 2] = 0x31;
    fragment[text.length + 3] = 0x7e;
    fragment[text.length + 4] = 0xc0;
    expect(fragment).toHaveLength(26);
    const attach = fake.port.on.bind(fake.port);
    fake.port.on = (event, handler) => {
      attach(event, handler);

      if (event === 'data') {
        (handler as (chunk: Uint8Array) => void)(fragment);
      }
    };

    await session.connect('/dev/ttyUSB0', async () => fake.port);
    await settle();
    expect(fake.writes).toEqual([]);
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(session.snapshot().frames).toBe(0);
    expect(session.snapshot().detectPhase).not.toBe('waiting-traffic');
    expect(session.snapshot().detectDetail).not.toContain('not silence');

    const banner = '\r\n\r\n\r\nKenwood Radio Modem\r\nAX.25 Level 2 Version 2.0\r\nRelease 09/Mar/11 3Chip ver 1.02\r\nChecksum $1859\r\ncmd:';
    fake.push(new TextEncoder().encode(banner));
    await settle();
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(session.snapshot().frames).toBe(0);
    expect(fake.writes).toHaveLength(0);

    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    expect(fake.writes).toHaveLength(1);

    fake.push(new TextEncoder().encode('KISS     was OFF\r\ncmd:'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).toBe(APRS_RESTART_COMMAND);
    const written = fake.writes.map((frame) => new TextDecoder().decode(frame)).join('\n');
    expect(written).toBe(`${APRS_KISS_ON_COMMAND}\n${APRS_RESTART_COMMAND}`);
    expect(fake.writes.some((frame) => frame.includes(0xc0))).toBe(false);
    expect(fake.writes.some((frame) => frame.length === 3 && frame.every((byte) => byte === 0x03))).toBe(false);
  });

  it('does not treat a later unframed chunk as the open buffer', async () => {
    let time = 8_000;
    const session = createD710HostSession({ now: () => time, allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    const source = canonicalAx25Call('K5KTF-9');
    const ax25 = source ? encodeAx25Ui(source, 'APTT4') : undefined;

    if (!ax25) {
      throw new Error('frame');
    }

    const unframed = new Uint8Array(ax25.length + 1);
    unframed[0] = 0x00;
    unframed.set(ax25, 1);
    fake.push(unframed);
    await settle();
    expect(session.snapshot().detectPhase).not.toBe('waiting-traffic');
    expect(fake.writes).toEqual([]);

    time += 5_000;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([APRS_COMMAND_INTERRUPT]);
  });

  it('sends the prompt nudge on silence after Ctrl+C, then enters on cmd:', async () => {
    let time = 1_000;
    const exit = Uint8Array.of(0xc0, 0xff, 0xc0);
    const session = createAprsHostSession({
      now: () => time,
      allowHardwareTransmit: true,
      host: { ...d710AprsHostLink(), promptNudge: Uint8Array.of(13), kissExit: exit },
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    time += 2_999;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([]);

    time += 1;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([Uint8Array.of(0x03, 0x03, 0x03)]);

    time += 5_000;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([Uint8Array.of(0x03, 0x03, 0x03), Uint8Array.of(13)]);
    expect(fake.writes.some((frame) => frame.includes(0xc0))).toBe(false);

    fake.push(new TextEncoder().encode('cmd:'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[2] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    fake.push(new TextEncoder().encode('cmd:'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[3] ?? new Uint8Array())).toBe(APRS_RESTART_COMMAND);
    expect(fake.writes).toHaveLength(4);
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(session.snapshot().frames).toBe(0);
    expect(fake.writes.some((frame) => frame.includes(0xc0))).toBe(false);
  });

  it('treats an echo of the interrupt as command mode and sends the nudge', async () => {
    let time = 2_000;
    const exit = Uint8Array.of(0xc0, 0xff, 0xc0);
    const session = createAprsHostSession({
      now: () => time,
      allowHardwareTransmit: true,
      host: { ...d710AprsHostLink(), promptNudge: Uint8Array.of(13), kissExit: exit },
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    time += 3_000;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([Uint8Array.of(0x03, 0x03, 0x03)]);

    fake.push(Uint8Array.of(0x03, 0x03, 0x03));
    await settle();
    expect(fake.writes).toEqual([Uint8Array.of(0x03, 0x03, 0x03), Uint8Array.of(13)]);
    expect(session.snapshot().trace.some((line) => line.note.includes('echo of the last write'))).toBe(true);
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(session.snapshot().detectPhase).not.toBe('failed');

    fake.push(new TextEncoder().encode('cmd:'));
    await settle();
    fake.push(new TextEncoder().encode('cmd:'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[2] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    expect(new TextDecoder().decode(fake.writes[3] ?? new Uint8Array())).toBe(APRS_RESTART_COMMAND);
    expect(fake.writes.some((frame) => frame.includes(0xc0))).toBe(false);
    expect(session.snapshot().frames).toBe(0);
  });

  it('sends kissExit only after interrupt and nudge stay silent, and an echo still enters on cmd:', async () => {
    let time = 4_000;
    const exit = Uint8Array.of(0xc0, 0xff, 0xc0);
    const session = createAprsHostSession({
      now: () => time,
      allowHardwareTransmit: true,
      host: { ...d710AprsHostLink(), promptNudge: Uint8Array.of(13), kissExit: exit },
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    time += 3_000;
    session.poll();
    await settle();
    time += 5_000;
    session.poll();
    await settle();
    time += 5_000;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([Uint8Array.of(0x03, 0x03, 0x03), Uint8Array.of(13), exit]);

    fake.push(exit);
    await settle();
    expect(session.snapshot().frames).toBe(0);
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(session.snapshot().detectPhase).not.toBe('failed');
    expect(session.snapshot().trace.some((line) => line.note.includes('echo of the last write'))).toBe(true);
    expect(fake.writes).toHaveLength(3);

    fake.push(new TextEncoder().encode('cmd:'));
    await settle();
    fake.push(new TextEncoder().encode('cmd:'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[3] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    expect(new TextDecoder().decode(fake.writes[4] ?? new Uint8Array())).toBe(APRS_RESTART_COMMAND);
    expect(session.snapshot().frames).toBe(0);
  });

  it('fails only after interrupt, nudge, and kissExit produce no text', async () => {
    let time = 6_000;
    const exit = Uint8Array.of(0xc0, 0xff, 0xc0);
    const session = createAprsHostSession({
      now: () => time,
      allowHardwareTransmit: true,
      host: { ...d710AprsHostLink(), promptNudge: Uint8Array.of(13), kissExit: exit },
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    time += 3_000;
    session.poll();
    await settle();
    time += 5_000;
    session.poll();
    await settle();
    time += 5_000;
    session.poll();
    await settle();
    fake.push(exit);
    await settle();
    time += 5_000;
    session.poll();
    await settle();
    expect(fake.writes).toEqual([Uint8Array.of(0x03, 0x03, 0x03), Uint8Array.of(13), exit]);
    expect(session.snapshot().detectPhase).toBe('failed');
    expect(session.snapshot().detectDetail).toContain('not answering');
    expect(session.snapshot().frames).toBe(0);
    expect(session.snapshot().kissConfirmed).toBe(false);
    const written = fake.writes.map((frame) => new TextDecoder().decode(frame)).join('');
    expect(written).not.toContain('KISS ON');
    expect(written).not.toContain('RESTART');
  });

  it('writes the declared KISS exit on Host disconnect, then still closes', async () => {
    const exit = Uint8Array.of(0xc0, 0xff, 0xc0);
    const session = createAprsHostSession({
      allowHardwareTransmit: true,
      host: { ...d710AprsHostLink(), kissExit: exit },
    });
    const fake = fakePort();
    const open = async () => {
      fake.port.isOpen = true;
      return fake.port;
    };

    await session.connect('/dev/cu.pg5g', open);
    await session.disconnect();
    expect(fake.writes).toEqual([]);
    expect(session.snapshot().trace.some((line) => line.note.includes('KISS exit'))).toBe(false);

    await session.connect('/dev/cu.pg5g', open);
    await confirmKiss(session, fake);
    await session.disconnect();
    expect(fake.writes).toEqual([exit]);
    const sent = session.snapshot().trace.find((line) => line.direction === 'tx-command' && line.note.startsWith('KISS exit'));
    expect(sent?.hex).toBe('c0 ff c0');
    expect(session.snapshot().trace.some((line) => line.note.includes('Disconnected after KISS exit'))).toBe(true);
    expect(fake.port.isOpen).toBe(false);

    await session.connect('/dev/cu.pg5g', open);
    fake.push(encodeKissData(Uint8Array.of(0x01)));
    await settle();
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(session.snapshot().detectPhase).toBe('waiting-traffic');
    const before = fake.writes.length;
    await session.disconnect();
    expect(fake.writes.slice(before)).toEqual([exit]);
  });

  it('does not write KISS exit from command mode, and closes when the write fails', async () => {
    const exit = Uint8Array.of(0xc0, 0xff, 0xc0);
    const session = createAprsHostSession({
      host: { ...d710AprsHostLink(), kissExit: exit },
    });
    const fake = fakePort();
    await session.connect('/dev/cu.pg5g', async () => fake.port);
    fake.push(Uint8Array.from([...'cmd:'].map((character) => character.charCodeAt(0))));
    await settle();
    const phase = session.snapshot();
    expect(phase.detectPhase === 'entering' || phase.commandPhase === 'prompt' || phase.commandPhase === 'waiting-accept').toBe(true);
    await session.disconnect();
    expect(fake.writes.some((frame) => frame.length === 3 && frame[0] === 0xc0 && frame[1] === 0xff && frame[2] === 0xc0)).toBe(false);

    const failing = createAprsHostSession({
      allowHardwareTransmit: true,
      host: { ...d710AprsHostLink(), kissExit: exit },
    });
    const recording = fakePort();
    recording.port.write = () => {
      throw new Error('port gone');
    };
    await failing.connect('/dev/cu.pg5g', async () => recording.port);
    await confirmKiss(failing, recording);
    await failing.disconnect();
    expect(recording.port.isOpen).toBe(false);
    expect(failing.snapshot().connected).toBe(false);
    expect(failing.snapshot().trace.some((line) => line.note.includes('KISS exit was not accepted'))).toBe(true);
  });

  describe('boot quiet on the detect poll interval', () => {
    let pollSpy: ReturnType<typeof vi.spyOn<typeof globalThis, 'setInterval'>>;

    beforeEach(() => {
      pollSpy = vi.spyOn(globalThis, 'setInterval');
    });

    afterEach(() => {
      pollSpy.mockRestore();
    });

    it('enters KISS after a banner on waiting-traffic', async () => {
      const clock = { t: 2_000_000_000_000 };
      const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
      const fake = fakePort();
      await session.connect('/dev/ttyUSB0', async () => fake.port);
      const frameA = hexBytes(
          'c0 00 82 a0 a8 66 62 62 60 9c 68 70 64 64 86 60 ae 92 88 8a 64 40 63 03 f0 2f 31 36 32 37 34 30 68 33 30 33 34 2e 30 30 4e 2f 30 39 37 33 37 2e 39 36 57 27 32 33 37 2f 31 32 34 2f 41 3d 30 30 31 37 34 35 c0',
        );
        fake.push(frameA);
        await settle();
        expect(session.snapshot().kissConfirmed).toBe(true);
        expect(session.snapshot().detectPhase).toBe('waiting-traffic');

        const banner = '\r\nKenwood Radio Modem\r\nAX.25 Level 2\r\ncmd:';
        fake.push(new TextEncoder().encode(banner));
        await settle();
        expect(session.snapshot().kissConfirmed).toBe(false);
        expect(session.snapshot().detectPhase).toBe('awaiting-prompt');
        expect(fake.writes).toHaveLength(0);

        await fireDetectPollInterval(pollSpy, clock, APRS_HOST_BOOT_QUIET_MS + DETECT_POLL_MS);
        expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    });

    it('enters KISS after a banner following a failed detect pass', async () => {
      const clock = { t: 4_000 };
      const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
      const fake = fakePort();
      await session.connect('/dev/ttyUSB0', async () => fake.port);
      fake.push(new TextEncoder().encode('operator typed this\r\nbut no prompt yet\r\n'));
      await settle();
      expect(session.snapshot().detectPhase).toBe('awaiting-prompt');

      await fireDetectPollInterval(pollSpy, clock, 12_000);
      await settle();
      expect(session.snapshot().detectPhase).toBe('failed');

        const banner = '\r\nKenwood Radio Modem\r\nDA 110101\r\ncmd:';
        fake.push(new TextEncoder().encode(banner));
        await settle();
        expect(session.snapshot().detectPhase).toBe('awaiting-prompt');

        await fireDetectPollInterval(pollSpy, clock, APRS_HOST_BOOT_QUIET_MS + DETECT_POLL_MS);
        expect(new TextDecoder().decode(fake.writes.find((frame) => new TextDecoder().decode(frame) === APRS_KISS_ON_COMMAND) ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    });

    it('enters KISS after an unframed open leftover and a banner', async () => {
      const clock = { t: 6_000 };
      const session = createAprsHostSession({
        useRetryClock: true,
        now: () => clock.t,
        allowHardwareTransmit: true,
        host: d710AprsHostLink(),
      });
      const fake = fakePort();
      const source = canonicalAx25Call('K5KTF-9');
      const ax25 = source ? encodeAx25Ui(source, 'APTT4') : undefined;

      if (!ax25) {
        throw new Error('frame');
      }

      const unframed = new Uint8Array(ax25.length + 1);
      unframed[0] = 0x00;
      unframed.set(ax25, 1);
      const attach = fake.port.on.bind(fake.port);
      fake.port.on = (event, handler) => {
        attach(event, handler);
        if (event === 'data') {
          (handler as (chunk: Uint8Array) => void)(unframed);
        }
      };

      await session.connect('/dev/ttyUSB0', async () => fake.port);
      await settle();
      expect(session.snapshot().detectPhase).toBe('waiting-traffic');
      expect(fake.writes).toHaveLength(0);

      const banner = '\r\nKenwood Radio Modem\r\nAX.25 Level 2\r\ncmd:';
      fake.push(new TextEncoder().encode(banner));
      await settle();
      expect(session.snapshot().detectPhase).toBe('awaiting-prompt');

      await fireDetectPollInterval(pollSpy, clock, APRS_HOST_BOOT_QUIET_MS + DETECT_POLL_MS);
      expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    });

    it('solicits a prompt when boot text goes quiet without a trailing bare cmd:', async () => {
      const clock = { t: 8_000 };
      const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
      const fake = fakePort();
      await session.connect('/dev/ttyUSB0', async () => fake.port);
      const boot = '\r\nKenwood Radio Modem\r\ncmd:UNPROTO APRS\r\ncmd:HB 1200\r\n';
      fake.push(new TextEncoder().encode(boot));
      await settle();
      expect(session.snapshot().detectPhase).toBe('awaiting-prompt');
      expect(fake.writes).toHaveLength(0);
      expect(session.snapshot().detectDetail).toContain('Waiting for a bare cmd:');
      expect(session.snapshot().detectDetail).toContain('cmd:HB 1200');
      expect(session.snapshot().trace.some((line) => line.note.includes('Last ') && line.note.includes('cmd:UNPROTO'))).toBe(true);

      await fireDetectPollInterval(pollSpy, clock, APRS_HOST_BOOT_QUIET_MS + DETECT_POLL_MS);
      expect(fake.writes).toEqual([APRS_COMMAND_INTERRUPT]);
      expect(session.snapshot().detectPhase).toBe('awaiting-prompt');

      fake.push(new TextEncoder().encode('cmd:'));
      await settle();
      expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    });

    it('solicits a prompt when boot text ends on cmd:HB 1200', async () => {
      const clock = { t: 3_000 };
      const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
      const fake = fakePort();
      await session.connect('/dev/ttyUSB0', async () => fake.port);
      fake.push(new TextEncoder().encode('DA 110101000000\r\ncmd:HB 1200'));
      await settle();
      expect(fake.writes).toHaveLength(0);
      expect(session.snapshot().detectDetail).toContain('cmd:HB 1200');

      await fireDetectPollInterval(pollSpy, clock, APRS_HOST_BOOT_QUIET_MS + DETECT_POLL_MS);
      expect(fake.writes).toEqual([APRS_COMMAND_INTERRUPT]);

      fake.push(new TextEncoder().encode('\r\ncmd:'));
      await settle();
      expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    });

    it('enters after the overall wait when a boot script never prints a fresh prompt', async () => {
      const clock = { t: 2_000 };
      const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
      const fake = fakePort();
      await session.connect('/dev/ttyUSB0', async () => fake.port);
      fake.push(new TextEncoder().encode('Kenwood Radio Modem\r\ncmd:HB 1200\r\n'));
      await settle();

      await fireDetectPollInterval(pollSpy, clock, APRS_HOST_BOOT_QUIET_MS + DETECT_POLL_MS);
      expect(fake.writes).toEqual([APRS_COMMAND_INTERRUPT]);

      await fireDetectPollInterval(pollSpy, clock, 5_000);
      expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    });
  });

  it('starts KISS ON from runDetectClock after boot quiet', async () => {
    const clock = { t: 0 };
    const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/x', async () => fake.port);
    fake.push(new TextEncoder().encode('DA 110101\r\ncmd:'));
    await settle();
    expect(fake.writes).toHaveLength(0);
    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
  });

  it('ignores cmd: that arrives while KISS ON is still on the wire', async () => {
    const clock = { t: 0 };
    const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
    const fake = fakePort();
    let releaseWrite: (() => void) | undefined;
    fake.port.write = (bytes) =>
      new Promise<number>((resolve) => {
        fake.writes.push(bytes);
        releaseWrite = () => resolve(bytes.length);
      });
    const banner = 'DA 110101000000\r\nHB 1200\r\ncmd:HBAUD    was 1200\r\ncmd:';
    await session.connect('/dev/x', async () => fake.port);
    fake.push(new TextEncoder().encode(banner));
    await settle();
    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    expect(fake.writes).toHaveLength(1);
    expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    fake.push(new TextEncoder().encode('cmd:'));
    await settle();
    expect(fake.writes).toHaveLength(1);
    fake.push(new TextEncoder().encode('KISS     was OFF\r\ncmd:'));
    await settle();
    expect(fake.writes).toHaveLength(1);
    releaseWrite?.();
    await settle();
    expect(fake.writes).toHaveLength(2);
    expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).toBe(APRS_RESTART_COMMAND);
  });

  it('sends RESTART after KISS ON write returns when the full KISS reply arrived during the write', async () => {
    const clock = { t: 0 };
    const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
    const fake = fakePort();
    let releaseWrite: (() => void) | undefined;
    fake.port.write = (bytes) =>
      new Promise<number>((resolve) => {
        fake.writes.push(bytes);
        releaseWrite = () => resolve(bytes.length);
      });
    await session.connect('/dev/x', async () => fake.port);
    fake.push(new TextEncoder().encode('DA 110101\r\ncmd:'));
    await settle();
    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    expect(fake.writes).toHaveLength(1);
    fake.push(new TextEncoder().encode('KISS     was OFF\r\ncmd:'));
    await settle();
    expect(fake.writes).toHaveLength(1);
    releaseWrite?.();
    await settle();
    expect(fake.writes).toHaveLength(2);
    expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).toBe(APRS_RESTART_COMMAND);
  });

  it('sends RESTART after a trimmed session buffer still has a fresh cmd: past the watermark', async () => {
    const clock = { t: 0 };
    const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/x', async () => fake.port);
    fake.push(new TextEncoder().encode('DA 110101\r\ncmd:'));
    await settle();
    const line = 'MONITOR segment without a prompt marker.\r\n';
    const chunks = Math.ceil(5000 / line.length) + 1;
    for (let index = 0; index < chunks; index += 1) {
      fake.push(new TextEncoder().encode(line));
      await settle();
    }
    fake.push(new TextEncoder().encode('\r\ncmd:'));
    await settle();
    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    fake.push(new TextEncoder().encode('KISS     was OFF\r\ncmd:'));
    await settle();
    expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).toBe(APRS_RESTART_COMMAND);
  });

  it('does not send RESTART for a cmd: that was already in the buffer before KISS ON', async () => {
    const clock = { t: 0 };
    const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/x', async () => fake.port);
    fake.push(new TextEncoder().encode('DA 110101\r\ncmd:HBAUD    was 1200\r\ncmd:'));
    await settle();
    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    expect(fake.writes).toHaveLength(1);
    expect(new TextDecoder().decode(fake.writes[0] ?? new Uint8Array())).toBe(APRS_KISS_ON_COMMAND);
    await advanceHostRetryClock(session, clock, 2_000);
    expect(fake.writes).toHaveLength(1);
    fake.push(new TextEncoder().encode('KISS     was OFF\r\ncmd:'));
    await settle();
    expect(fake.writes).toHaveLength(2);
    expect(new TextDecoder().decode(fake.writes[1] ?? new Uint8Array())).toBe(APRS_RESTART_COMMAND);
  });

  it('re-enters once when ?EH arrives during a pending KISS ON write', async () => {
    const clock = { t: 0 };
    const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
    const fake = fakePort();
    let releaseWrite: (() => void) | undefined;
    fake.port.write = (bytes) =>
      new Promise<number>((resolve) => {
        fake.writes.push(bytes);
        releaseWrite = () => resolve(bytes.length);
      });
    await session.connect('/dev/x', async () => fake.port);
    fake.push(new TextEncoder().encode('DA 110101\r\ncmd:'));
    await settle();
    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    fake.push(new TextEncoder().encode('?EH\r\ncmd:'));
    await settle();
    expect(session.snapshot().detectPhase).toBe('entering');
    releaseWrite?.();
    await settle();
    await advanceHostRetryClock(session, clock, APRS_HOST_BOOT_QUIET_MS + 1);
    const kissOnWrites = fake.writes.filter((frame) => new TextDecoder().decode(frame) === APRS_KISS_ON_COMMAND);
    expect(kissOnWrites.length).toBeGreaterThanOrEqual(2);
    expect(fake.writes.map((frame) => new TextDecoder().decode(frame))).not.toContain(APRS_RESTART_COMMAND);
  });

  it('replays the D710 Home trace: no RESTART after ?, KISS ON after the reboot, echoed SABM is not KISS', async () => {
    const pollSpy = vi.spyOn(globalThis, 'setInterval');
    const clock = { t: 0 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
      host: { ...d710AprsHostLink(), promptNudge: Uint8Array.of(0x0d) },
    });
    const fake = fakePort();
    const kissPayloads: Uint8Array[] = [];
    session.addKissDataListener((payload) => {
      kissPayloads.push(payload);
    });
    await session.connect('/dev/ttyUSB0', async () => fake.port);

    await fireDetectPollInterval(pollSpy, clock, 3_250);
    expect(fake.writes[0]).toEqual(APRS_COMMAND_INTERRUPT);
    await fireDetectPollInterval(pollSpy, clock, 5_000);
    expect(fake.writes[1]).toEqual(Uint8Array.of(0x0d));

    const questioned = clock.t;
    fake.push(new TextEncoder().encode('?\r'));
    await settle();
    clock.t = questioned + (10_145 - 8_060);
    fake.push(new TextEncoder().encode('KWXIMON  was 0\rcmd:'));
    await settle();
    clock.t = questioned + (10_221 - 8_060);
    fake.push(new TextEncoder().encode('UNPROTO  was APK102\rcmd:'));
    await settle();
    clock.t = questioned + (10_368 - 8_060);
    fake.push(new TextEncoder().encode('cmd:'));
    await settle();

    await fireDetectPollInterval(pollSpy, clock, APRS_HOST_BOOT_QUIET_MS + DETECT_POLL_MS);
    const wrote = () => fake.writes.map((frame) => new TextDecoder().decode(frame));
    expect(wrote().filter((text) => text === APRS_KISS_ON_COMMAND)).toHaveLength(1);
    expect(wrote()).not.toContain(APRS_RESTART_COMMAND);
    const kissAt = clock.t;

    clock.t = kissAt + 44;
    fake.push(new TextEncoder().encode('?\r'));
    await settle();
    expect(wrote()).not.toContain(APRS_RESTART_COMMAND);
    expect(session.snapshot().detectDetail).toContain('TNC rejected KISS ON');

    clock.t = kissAt + 2_605;
    fake.push(new TextEncoder().encode(
      '\r\n\r\n\r\nKenwood Radio Modem\r\nAX.25 Level 2 Version 2.0\r\nRelease 09/Mar/11 3Chip ver 1.02\r\nChecksum $1859\r\ncmd:',
    ));
    await settle();
    clock.t = kissAt + 2_724;
    session.runDetectClock();
    await settle();
    expect(wrote()).not.toContain(APRS_RESTART_COMMAND);

    await fireDetectPollInterval(pollSpy, clock, APRS_HOST_BOOT_QUIET_MS + DETECT_POLL_MS);
    expect(wrote().filter((text) => text === APRS_KISS_ON_COMMAND)).toHaveLength(2);
    expect(wrote()).not.toContain(APRS_RESTART_COMMAND);

    fake.push(new TextEncoder().encode('KISS     was OFF\r\ncmd:'));
    await settle();
    expect(wrote().at(-1)).toBe(APRS_RESTART_COMMAND);
    expect(session.snapshot().detectPhase).toBe('waiting-traffic');
    expect(session.snapshot().detectDetail).toContain('KISS on, waiting for traffic');
    expect(session.packetSendBlock()).toBeUndefined();

    const sabm = hexBytes('c0 00 96 8c 6a aa 8c 94 f0 96 8c 6a aa 8c 94 6f 3f c0');
    const payload = sabm.subarray(2, sabm.length - 1);
    expect(encodeKissData(payload)).toEqual(sabm);
    expect(await session.writeKissData(payload)).toBeUndefined();
    const echoAt = clock.t;
    clock.t = echoAt + 8;
    fake.push(sabm.subarray(0, 6));
    clock.t = echoAt + 16;
    fake.push(sabm.subarray(6, 12));
    clock.t = echoAt + 25;
    fake.push(sabm.subarray(12));
    await settle();

    expect(session.snapshot().frames).toBe(0);
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(kissPayloads).toEqual([]);
    expect(session.snapshot().detectDetail).toContain('TNC is in command mode (echoing)');
    expect(session.snapshot().trace.some((line) => line.note?.includes('1 KISS'))).toBe(false);
    expect(session.packetSendBlock()).toMatch(/command mode \(echoing\)/);
    expect(await session.writeKissData(payload)).toMatch(/command mode \(echoing\)/);
    expect(fake.writes.filter((frame) => frame.length === sabm.length)).toHaveLength(1);
    pollSpy.mockRestore();
  });

  it('keeps KISS when RESTART is followed by a banner and silence', async () => {
    const pollSpy = vi.spyOn(globalThis, 'setInterval');
    const clock = { t: 5_000 };
    const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    fake.push(new TextEncoder().encode('Kenwood Radio Modem\r\nChecksum $1859\r\ncmd:'));
    await settle();
    await fireDetectPollInterval(pollSpy, clock, APRS_HOST_BOOT_QUIET_MS + DETECT_POLL_MS);
    fake.push(new TextEncoder().encode('KISS     was OFF\r\ncmd:'));
    await settle();
    expect(new TextDecoder().decode(fake.writes.at(-1) ?? new Uint8Array())).toBe(APRS_RESTART_COMMAND);
    const writes = fake.writes.length;
    fake.push(new TextEncoder().encode('\r\nKenwood Radio Modem\r\nChecksum $1859\r\ncmd:'));
    await settle();
    await fireDetectPollInterval(pollSpy, clock, APRS_HOST_BOOT_QUIET_MS + DETECT_POLL_MS);
    expect(fake.writes).toHaveLength(writes);
    expect(session.snapshot().detectPhase).toBe('waiting-traffic');
    expect(session.snapshot().detectDetail).toContain('KISS on, waiting for traffic');
    expect(session.packetSendBlock()).toBeUndefined();
    pollSpy.mockRestore();
  });

  it('re-runs entry once when RESTART comes back in command mode, then fails', async () => {
    const pollSpy = vi.spyOn(globalThis, 'setInterval');
    const clock = { t: 9_000 };
    const session = createD710HostSession({ useRetryClock: true, now: () => clock.t, allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    fake.push(new TextEncoder().encode('Kenwood Radio Modem\r\ncmd:'));
    await settle();
    await fireDetectPollInterval(pollSpy, clock, APRS_HOST_BOOT_QUIET_MS + DETECT_POLL_MS);
    fake.push(new TextEncoder().encode('KISS     was OFF\r\ncmd:'));
    await settle();
    expect(session.snapshot().detectPhase).toBe('waiting-traffic');

    fake.push(new TextEncoder().encode(
      'RESTART\r\n\r\nKenwood Radio Modem\r\nChecksum $1859\r\ncmd:110101000000\r\n?EH\r\ncmd:HBAUD    was 1200\r\ncmd:',
    ));
    await settle();
    await fireDetectPollInterval(pollSpy, clock, APRS_HOST_BOOT_QUIET_MS + DETECT_POLL_MS);
    const texts = fake.writes.map((frame) => new TextDecoder().decode(frame));
    expect(texts.filter((text) => text === APRS_KISS_ON_COMMAND).length).toBeGreaterThanOrEqual(2);
    expect(session.snapshot().detectDetail).not.toBe('KISS on, waiting for traffic.');

    fake.push(new TextEncoder().encode('cmd:HBAUD    was 1200\r\n?EH\r\ncmd:'));
    await settle();
    await fireDetectPollInterval(pollSpy, clock, APRS_HOST_BOOT_QUIET_MS + DETECT_POLL_MS);
    expect(session.snapshot().detectPhase).toBe('failed');
    expect(session.snapshot().detectDetail).toMatch(/command mode|rebooted during KISS entry|rejected KISS ON/);
    expect(session.packetSendBlock()).toBeTruthy();
    pollSpy.mockRestore();
  });
});

describe('manual KISS entry', () => {
  const exit = Uint8Array.of(0xc0, 0xff, 0xc0);

  function manualLink(): import('../../app/utils/aprs-host-profile.ts').AprsHostLink {
    return {
      entry: 'manual',
      waitMs: 5000,
      listenMs: 3000,
      kissExit: exit,
      enter: [],
    };
  }

  it('writes nothing on connect and waits for KISS', async () => {
    const pollSpy = vi.spyOn(globalThis, 'setInterval');
    try {
      const session = createAprsHostSession({ useRetryClock: true, host: manualLink() });
      const fake = fakePort();
      await session.connect('/dev/cu.usbmodem0', async () => fake.port, { flowControl: 'none' });
      expect(fake.writes).toHaveLength(0);
      expect(session.snapshot().detectPhase).toBe('waiting-traffic');
      expect(session.snapshot().detectDetail).toContain('Nothing was sent');
      expect(session.snapshot().kissConfirmed).toBe(false);
      expect(
        pollSpy.mock.calls.some((call) => call[1] === DETECT_POLL_MS),
      ).toBe(false);
    } finally {
      pollSpy.mockRestore();
    }
  });

  it('confirms KISS on a UI frame without writing on connect', async () => {
    const session = createAprsHostSession({ host: manualLink() });
    const fake = fakePort();
    await session.connect('/dev/cu.usbmodem0', async () => fake.port);
    expect(fake.writes).toHaveLength(0);
    await confirmKiss(session, fake);
    expect(session.snapshot().kissConfirmed).toBe(true);
    expect(fake.writes).toHaveLength(0);
  });

  it('sends kissExit on disconnect even with no frame', async () => {
    const session = createAprsHostSession({ host: manualLink() });
    const fake = fakePort();
    await session.connect('/dev/cu.usbmodem0', async () => fake.port);
    await session.disconnect();
    expect(fake.writes).toHaveLength(1);
    expect(fake.writes[0]).toEqual(exit);
    expect(fake.port.isOpen).toBe(false);
  });

  it('sends kissExit on a superseded manual open before closing the orphan port', async () => {
    const session = createAprsHostSession({ host: manualLink() });
    let resolveFirst!: (port: AprsHostBytePort) => void;
    const firstOpen = new Promise<AprsHostBytePort>((resolve) => {
      resolveFirst = resolve;
    });
    const orphan = fakePort();
    const superseding = fakePort();
    const firstConnect = session.connect('/dev/orphan', () => firstOpen);
    await session.connect('/dev/active', async () => superseding.port);
    resolveFirst(orphan.port);
    await firstConnect;
    await settle();
    expect(orphan.writes).toEqual([exit]);
    expect(orphan.port.isOpen).toBe(false);
    expect(superseding.port.isOpen).toBe(true);
  });
});

describe('host position beacon', () => {
  const beacon: SavedRadioAprsBeacon = {
    ...defaultSavedRadioAprsBeacon(),
    latitude: 30.5187,
    longitude: -97.879,
    path: '',
    comments: ['beacon test'],
  };

  function beaconCommentFromKissWrite(kissFrame: Uint8Array): string | undefined {
    const ax25 = pushKissBytes(createKissDecoderState(), kissFrame).frames[0]?.data;
    const ui = ax25 ? parseAx25Ui(ax25) : undefined;

    return ui ? decodeAx25UiAprs(ui)?.comment : undefined;
  }

  function pushConfirmedUi(fake: ReturnType<typeof fakePort>): void {
    const source = canonicalAx25Call('K5KTF-4');
    const via = canonicalAx25Call('WIDE2-1');
    const frame = source && via ? encodeAx25Ui(source, '!3031.12NI09752.74W&test', [via]) : undefined;

    if (frame) {
      fake.push(encodeKissData(frame));
    }
  }

  it('blocks Beacon now until an AX.25 UI frame is parsed', async () => {
    const session = createD710HostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    const result = await session.sendBeacon({ mine: 'KF5UFJ-1', settings: beacon });
    expect(result.ok).toBe(false);
    expect(result.detail).toContain('AX.25 UI frame');
    expect(fake.writes).toHaveLength(0);
  });

  it('writes one position frame after KISS is confirmed and folds it into onAx25Ui', async () => {
    const payloads: Uint8Array[] = [];
    const session = createD710HostSession({
      allowHardwareTransmit: true,
      onAx25Ui: (payload) => {
        payloads.push(payload);
      },
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    expect(session.snapshot().kissConfirmed).toBe(true);

    const first = await session.sendBeacon({ mine: 'KF5UFJ-1', settings: beacon });
    const second = await session.sendBeacon({ mine: 'KF5UFJ-1', settings: beacon });
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(2);
    expect(payloads).toHaveLength(3);
    expect(session.snapshot().lastBeaconDetail).toBe('Sent');
  });

  it('does not beacon when hardware transmit is off', async () => {
    const session = createD710HostSession({ allowHardwareTransmit: false });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    const result = await session.sendBeacon({ mine: 'KF5UFJ-1', settings: beacon });
    expect(result.ok).toBe(false);
    expect(fake.writes).toHaveLength(0);
  });

  it('does not resolve station-mode settings without a resolver callback', async () => {
    const session = createD710HostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    const beaconStation = { ...beacon, locationSource: 'station' as const };
    const result = await session.sendBeacon({ mine: 'KF5UFJ-1', settings: beaconStation });
    expect(result.ok).toBe(false);
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(0);
  });

  it('sends an interval beacon on due-check catch-up without retry ticks or rx', async () => {
    const wall = { t: 1_700_000_000_000 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => wall.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    const kissWrites = () => fake.writes.filter((frame) => frame[0] === 0xc0).length;
    expect(kissWrites()).toBe(0);
    wall.t += 10 * 60_000;
    await session.runBeaconIntervalDueCheck();
    await settle();
    expect(kissWrites()).toBe(1);
  });

  it('sends an interval beacon on incoming traffic when the retry clock never ticked', async () => {
    const wall = { t: 1_700_000_000_000 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => wall.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    const kissWrites = () => fake.writes.filter((frame) => frame[0] === 0xc0).length;
    expect(kissWrites()).toBe(0);
    wall.t += 10 * 60_000;
    pushConfirmedUi(fake);
    await settle();
    expect(kissWrites()).toBe(1);
  });

  it('sends only one interval beacon after a long gap when several frames arrive', async () => {
    const wall = { t: 1_700_000_000_000 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => wall.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    const kissWrites = () => fake.writes.filter((frame) => frame[0] === 0xc0).length;
    wall.t += 25 * 60_000;
    pushConfirmedUi(fake);
    await settle();
    pushConfirmedUi(fake);
    await settle();
    expect(kissWrites()).toBe(1);
  });

  it('records lastBeaconAt from wall clock when the virtual session clock lags', async () => {
    const wall = { t: 5_000_000_000 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => wall.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    wall.t += 90_000;
    const sentAt = wall.t;
    await session.sendBeacon({ mine: 'KF5UFJ-1', settings: beacon });
    expect(session.snapshot().lastBeaconAt).toBe(sentAt);
  });

  it('fires an interval beacon when wall time advances ahead of throttled retry ticks', async () => {
    const wall = { t: 1_700_000_000_000 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => wall.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    const kissWrites = () => fake.writes.filter((frame) => frame[0] === 0xc0).length;
    expect(kissWrites()).toBe(0);
    wall.t += 10 * 60_000;
    await session.advance(1000);
    expect(kissWrites()).toBe(1);
  });

  it('skips interval beacons when station location is missing at send time', async () => {
    const clock = { t: 1_000_000 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
      resolveBeaconSettings: (settings) => resolveBeaconForSend(settings, undefined),
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    const beaconStation = { ...beacon, locationSource: 'station' as const };
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beaconStation })).toBeUndefined();
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(0);
    await advanceHostBeaconSchedule(session, clock, 10 * 60_000);
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(0);
    expect(session.snapshot().lastBeaconDetail).toContain('Station location is not set');
  });

  it('updates armed station-location coordinates in place when the resolver changes', async () => {
    const clock = { t: 1_000_000 };
    let point = { latitude: 30.5187, longitude: -97.879 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
      resolveBeaconSettings: (settings) => resolveBeaconForSend(settings, point),
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    const beaconStation = { ...beacon, locationSource: 'station' as const, latitude: 0, longitude: 0 };
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beaconStation })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 5 * 60_000);
    point = { latitude: 31.2, longitude: -96.1 };
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beaconStation })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 4 * 60_000);
    await advanceHostBeaconSchedule(session, clock, 60_000);
    const lastKiss = fake.writes.filter((frame) => frame[0] === 0xc0).at(-1)!;
    const ui = parseAx25Ui(pushKissBytes(createKissDecoderState(), lastKiss).frames[0]!.data);
    const packet = ui ? decodeAx25UiAprs(ui) : undefined;
    expect(packet?.position?.label).toContain(`31°`);
  });

  it('updates armed interval settings in place without resetting the slot when minutes stay the same', async () => {
    const clock = { t: 1_000_000 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 5 * 60_000);
    const writesBefore = fake.writes.filter((frame) => frame[0] === 0xc0).length;
    const updated = { ...beacon, comments: ['updated comment'] };
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: updated })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 4 * 60_000);
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(writesBefore);
    await advanceHostBeaconSchedule(session, clock, 60_000);
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(writesBefore + 1);
    const lastKiss = fake.writes.filter((frame) => frame[0] === 0xc0).at(-1)!;
    expect(beaconCommentFromKissWrite(lastKiss)).toBe('updated comment');
  });

  it('sends on an interval and stops after disconnect', async () => {
    const clock = { t: 1_000_000 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    expect(session.snapshot().beaconIntervalArmed).toBe(true);
    await advanceHostBeaconSchedule(session, clock, 9 * 60_000);
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(0);
    await advanceHostBeaconSchedule(session, clock, 60_000);
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(1);
    await session.disconnect();
    expect(session.snapshot().beaconIntervalArmed).toBe(false);
    await advanceHostBeaconSchedule(session, clock, 15 * 60_000);
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(1);
  });

  it('arms the interval before KISS is confirmed without sending', async () => {
    const session = createD710HostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    expect(session.snapshot().beaconIntervalArmed).toBe(true);
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(0);
  });

  it('sends once when the interval is due at KISS confirmation', async () => {
    const clock = { t: 1_000_000 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 10 * 60_000);
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(0);
    pushConfirmedUi(fake);
    await settle();
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(1);
    await advanceHostBeaconSchedule(session, clock, 10 * 60_000);
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(2);
  });

  it('waits for the interval after KISS confirmation when not yet due', async () => {
    const clock = { t: 1_000_000 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 5 * 60_000);
    pushConfirmedUi(fake);
    await settle();
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(0);
    await advanceHostBeaconSchedule(session, clock, 5 * 60_000);
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(1);
  });

  it('pauses interval sends when kissConfirmed is lost and resumes when it returns', async () => {
    const clock = { t: 1_000_000 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    await confirmKiss(session, fake);
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 10 * 60_000);
    const kissWrites = () => fake.writes.filter((frame) => frame[0] === 0xc0).length;
    expect(kissWrites()).toBe(1);
    fake.push(Uint8Array.from([...'cmd:\r\n'].map((character) => character.charCodeAt(0))));
    await settle();
    expect(session.snapshot().kissConfirmed).toBe(false);
    expect(session.snapshot().beaconIntervalArmed).toBe(true);
    await advanceHostBeaconSchedule(session, clock, 10 * 60_000);
    expect(kissWrites()).toBe(1);
    pushConfirmedUi(fake);
    await settle();
    expect(kissWrites()).toBe(2);
  });

  it('disarms the interval on disconnect even when KISS was never confirmed', async () => {
    const session = createD710HostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    await session.disconnect();
    expect(session.snapshot().beaconIntervalArmed).toBe(false);
  });

  it('disarms the interval when the serial port errors unexpectedly', async () => {
    const rotating = { ...beacon, comments: ['A', 'B', 'C'] };
    const session = createD710HostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    expect(session.setBeaconInterval({ armed: true, minutes: 30, mine: 'KF5UFJ-1', settings: rotating })).toBeUndefined();
    expect(session.snapshot().beaconIntervalArmed).toBe(true);
    fake.emitError('Serial port disconnected: Broken pipe');
    await settle();
    const snap = session.snapshot();
    expect(snap.error).toBe('Serial port disconnected: Broken pipe');
    expect(snap.connected).toBe(false);
    expect(snap.beaconIntervalArmed).toBe(false);
  });

  it('schedules the next interval slot after a failed write instead of retrying every tick', async () => {
    const clock = { t: 1_000_000 };
    let rejectBeaconWrite = false;
    const base = fakePort();
    const port: AprsHostBytePort = {
      ...base.port,
      async write(bytes) {
        if (rejectBeaconWrite && bytes[0] === 0xc0 && bytes[1] === 0x00 && bytes.length > 20) {
          throw new Error('Port rejected');
        }

        return base.port.write(bytes);
      },
    };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
    });
    await session.connect('/dev/ttyUSB0', async () => port);
    await confirmKiss(session, { ...base, port, push: base.push.bind(base) });
    const dataWrites = () => base.writes.filter((frame) => frame[0] === 0xc0 && frame[1] === 0x00).length;
    const beforeArm = dataWrites();
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    rejectBeaconWrite = true;
    await advanceHostBeaconSchedule(session, clock, 10 * 60_000);
    expect(dataWrites()).toBe(beforeArm);
    expect(session.snapshot().lastBeaconDetail).toMatch(/Not sent/);
    await advanceHostBeaconSchedule(session, clock, 8 * 60_000);
    expect(dataWrites()).toBe(beforeArm);
    rejectBeaconWrite = false;
    await advanceHostBeaconSchedule(session, clock, 2 * 60_000);
    expect(dataWrites()).toBe(beforeArm + 1);
  });

  it('sends once on the next tick after shortening the interval when the new period is already due', async () => {
    const clock = { t: 1_000_000 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    const kissWrites = () => fake.writes.filter((frame) => frame[0] === 0xc0).length;
    expect(session.setBeaconInterval({ armed: true, minutes: 30, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 20 * 60_000);
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    expect(kissWrites()).toBe(0);
    await advanceHostBeaconSchedule(session, clock, 60_000);
    expect(kissWrites()).toBe(1);
    await advanceHostBeaconSchedule(session, clock, 9 * 60_000);
    expect(kissWrites()).toBe(1);
    await advanceHostBeaconSchedule(session, clock, 60_000);
    expect(kissWrites()).toBe(2);
  });

  it('waits until the arm time plus the new minutes when lengthening the interval before the first slot', async () => {
    const clock = { t: 1_000_000 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    const kissWrites = () => fake.writes.filter((frame) => frame[0] === 0xc0).length;
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 5 * 60_000);
    expect(session.setBeaconInterval({ armed: true, minutes: 30, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 24 * 60_000);
    expect(kissWrites()).toBe(0);
    await advanceHostBeaconSchedule(session, clock, 60_000);
    expect(kissWrites()).toBe(1);
  });

  it('still sends on the next tick when lengthening the interval after the old slot was already due', async () => {
    const clock = { t: 1_000_000 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    const kissWrites = () => fake.writes.filter((frame) => frame[0] === 0xc0).length;
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 9 * 60_000);
    expect(kissWrites()).toBe(0);
    clock.t += 60_000;
    expect(session.setBeaconInterval({ armed: true, minutes: 30, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    await session.advance(1000);
    clock.t += 1000;
    expect(kissWrites()).toBe(1);
  });

  it('does not move the next send when only beacon settings change while minutes stay the same', async () => {
    const clock = { t: 1_000_000 };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    const kissWrites = () => fake.writes.filter((frame) => frame[0] === 0xc0).length;
    expect(session.setBeaconInterval({ armed: true, minutes: 30, mine: 'KF5UFJ-1', settings: beacon })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 20 * 60_000);
    const updated = { ...beacon, comment: 'interval unchanged' };
    expect(session.setBeaconInterval({ armed: true, minutes: 30, mine: 'KF5UFJ-1', settings: updated })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 9 * 60_000);
    expect(kissWrites()).toBe(0);
    await advanceHostBeaconSchedule(session, clock, 60_000);
    expect(kissWrites()).toBe(1);
  });

  it('keeps the message index when the interval minutes change after an interval send', async () => {
    const clock = { t: 1_000_000 };
    const rotating = { ...beacon, comments: ['A', 'B', 'C'] };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: rotating })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 10 * 60_000);
    const firstInterval = beaconCommentFromKissWrite(fake.writes.filter((frame) => frame[0] === 0xc0).at(-1)!);
    expect(firstInterval).toBe('A');
    const kissBefore = fake.writes.filter((frame) => frame[0] === 0xc0).length;
    expect(session.setBeaconInterval({ armed: true, minutes: 15, mine: 'KF5UFJ-1', settings: rotating })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 15 * 60_000);
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(kissBefore + 1);
    const secondInterval = beaconCommentFromKissWrite(fake.writes.filter((frame) => frame[0] === 0xc0).at(-1)!);
    expect(secondInterval).toBe('B');
  });

  it('rotates comments on each Beacon now send', async () => {
    const rotating = { ...beacon, comments: ['A', 'B', 'C'] };
    const session = createD710HostSession({ allowHardwareTransmit: true });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();

    await session.sendBeacon({ mine: 'KF5UFJ-1', settings: rotating });
    await session.sendBeacon({ mine: 'KF5UFJ-1', settings: rotating });
    await session.sendBeacon({ mine: 'KF5UFJ-1', settings: rotating });
    await session.sendBeacon({ mine: 'KF5UFJ-1', settings: rotating });

    const kissFrames = fake.writes.filter((frame) => frame[0] === 0xc0);
    const comments = kissFrames.map((frame) => beaconCommentFromKissWrite(frame)).slice(-4);
    expect(comments).toEqual(['A', 'B', 'C', 'A']);
    expect(session.snapshot().lastBeaconMessage).toEqual({ position: 1, total: 3 });
  });

  it('does not advance the message index when Beacon now write fails', async () => {
    let rejectBeaconWrite = false;
    const rotating = { ...beacon, comments: ['A', 'B'] };
    const base = fakePort();
    const port: AprsHostBytePort = {
      ...base.port,
      async write(bytes) {
        if (rejectBeaconWrite && bytes[0] === 0xc0 && bytes[1] === 0x00 && bytes.length > 20) {
          throw new Error('Port rejected');
        }

        return base.port.write(bytes);
      },
    };
    const session = createD710HostSession({ allowHardwareTransmit: true });
    await session.connect('/dev/ttyUSB0', async () => port);
    pushConfirmedUi(base);
    await settle();

    rejectBeaconWrite = true;
    const failed = await session.sendBeacon({ mine: 'KF5UFJ-1', settings: rotating });
    expect(failed.ok).toBe(false);
    rejectBeaconWrite = false;
    const ok = await session.sendBeacon({ mine: 'KF5UFJ-1', settings: rotating });
    expect(ok.ok).toBe(true);

    const kissFrames = base.writes.filter((frame) => frame[0] === 0xc0);
    const last = beaconCommentFromKissWrite(kissFrames.at(-1)!);
    expect(last).toBe('A');
  });

  it('resets the message index on Connect', async () => {
    const rotating = { ...beacon, comments: ['A', 'B'] };
    const session = createD710HostSession({ allowHardwareTransmit: true });
    let fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    await session.sendBeacon({ mine: 'KF5UFJ-1', settings: rotating });
    const first = beaconCommentFromKissWrite(fake.writes.filter((frame) => frame[0] === 0xc0).at(-1)!);
    expect(first).toBe('A');
    await session.disconnect();
    fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    await session.sendBeacon({ mine: 'KF5UFJ-1', settings: rotating });
    const second = beaconCommentFromKissWrite(fake.writes.filter((frame) => frame[0] === 0xc0).at(-1)!);
    expect(second).toBe('A');
  });

  it('shortened armed list wraps the index and keeps the interval slot', async () => {
    const clock = { t: 1_000_000 };
    const three = { ...beacon, comments: ['A', 'B', 'C'] };
    const two = { ...beacon, comments: ['A', 'B'] };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: three })).toBeUndefined();
    await session.sendBeacon({ mine: 'KF5UFJ-1', settings: three });
    await session.sendBeacon({ mine: 'KF5UFJ-1', settings: three });
    await session.sendBeacon({ mine: 'KF5UFJ-1', settings: three });
    await advanceHostBeaconSchedule(session, clock, 5 * 60_000);
    const kissBefore = fake.writes.filter((frame) => frame[0] === 0xc0).length;
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: two })).toBeUndefined();
    await advanceHostBeaconSchedule(session, clock, 4 * 60_000);
    expect(fake.writes.filter((frame) => frame[0] === 0xc0)).toHaveLength(kissBefore);
    await advanceHostBeaconSchedule(session, clock, 60_000);
    const last = beaconCommentFromKissWrite(fake.writes.filter((frame) => frame[0] === 0xc0).at(-1)!);
    expect(last).toBe('B');
  });

  it('shares the message index between Beacon now and interval beacons', async () => {
    const clock = { t: 1_000_000 };
    const rotating = { ...beacon, comments: ['A', 'B'] };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
    });
    const fake = fakePort();
    await session.connect('/dev/ttyUSB0', async () => fake.port);
    pushConfirmedUi(fake);
    await settle();
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: rotating })).toBeUndefined();
    await session.sendBeacon({ mine: 'KF5UFJ-1', settings: rotating });
    const beaconNowComment = beaconCommentFromKissWrite(fake.writes.filter((frame) => frame[0] === 0xc0).at(-1)!);
    expect(beaconNowComment).toBe('A');
    await advanceHostBeaconSchedule(session, clock, 10 * 60_000);
    const intervalComment = beaconCommentFromKissWrite(fake.writes.filter((frame) => frame[0] === 0xc0).at(-1)!);
    expect(intervalComment).toBe('B');
  });

  it('does not advance the message index after a failed interval write', async () => {
    const clock = { t: 1_000_000 };
    let rejectBeaconWrite = false;
    const rotating = { ...beacon, comments: ['A', 'B'] };
    const base = fakePort();
    const port: AprsHostBytePort = {
      ...base.port,
      async write(bytes) {
        if (rejectBeaconWrite && bytes[0] === 0xc0 && bytes[1] === 0x00 && bytes.length > 20) {
          throw new Error('Port rejected');
        }

        return base.port.write(bytes);
      },
    };
    const session = createD710HostSession({
      useRetryClock: true,
      now: () => clock.t,
      allowHardwareTransmit: true,
    });
    await session.connect('/dev/ttyUSB0', async () => port);
    await confirmKiss(session, { ...base, port, push: base.push.bind(base) });
    expect(session.setBeaconInterval({ armed: true, minutes: 10, mine: 'KF5UFJ-1', settings: rotating })).toBeUndefined();
    const dataWrites = () => base.writes.filter((frame) => frame[0] === 0xc0 && frame[1] === 0x00).length;
    rejectBeaconWrite = true;
    await advanceHostBeaconSchedule(session, clock, 10 * 60_000);
    expect(dataWrites()).toBe(0);
    rejectBeaconWrite = false;
    await advanceHostBeaconSchedule(session, clock, 10 * 60_000);
    expect(dataWrites()).toBe(1);
    const comment = beaconCommentFromKissWrite(base.writes.filter((frame) => frame[0] === 0xc0).at(-1)!);
    expect(comment).toBe('A');
  });
});
