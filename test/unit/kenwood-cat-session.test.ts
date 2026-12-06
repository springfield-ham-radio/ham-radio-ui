import { describe, expect, it } from 'vitest';
import {
  KenwoodCatSession,
  type CatTransport,
} from '../../app/utils/kenwood-cat-session.ts';
import { kenwoodCatProfileFromConfig } from '../../app/utils/kenwood-cat-profile.ts';
import { stationLogDraftFromCatVfo } from '../../app/utils/cat-log-draft.ts';

class FakeCatTransport implements CatTransport {
  readonly sent: string[] = [];
  closed = false;
  prebuffered: string[] = [];
  private readonly replies: string[] = [];

  enqueue(...lines: string[]): void {
    this.replies.push(...lines);
  }

  discardBuffered(): void {
    this.prebuffered = [];
  }

  async write(bytes: Uint8Array): Promise<void> {
    this.sent.push(Buffer.from(bytes).toString('ascii').replace(/\r/g, ''));
  }

  async readLine(_timeoutMs: number): Promise<string> {
    const pending = this.prebuffered.shift();

    if (pending !== undefined) {
      return pending;
    }

    const next = this.replies.shift();

    if (next === undefined) {
      throw new Error('CAT reply timed out');
    }

    return next;
  }

  async close(): Promise<void> {
    this.closed = true;
  }
}

const FO_A = 'FO 0,0144600000,0,0,0,0,0,0,08,08,000,00000000,0';
const FO_B = 'FO 1,0440000000,0,0,0,0,0,0,08,08,000,00000000,0';
const FO_A_146520 = 'FO 0,0146520000,0,0,0,0,0,0,08,08,000,00000000,0';
const FO_A_NFM = 'FO 0,0144600000,0,0,0,0,0,0,08,08,000,00000000,1';

const mobileProfile = kenwoodCatProfileFromConfig({
  protocol: 'kenwood',
  vfoCount: 2,
  frequencyCommands: ['FO'],
  frequencyWidth: 10,
  vfoChannel: true,
  modes: ['FM', 'NFM', 'AM'],
  powers: ['High', 'Medium', 'Low'],
  bandControl: true,
  powerBandIndex: true,
});

const handheldProfile = kenwoodCatProfileFromConfig({
  protocol: 'kenwood',
  wakeCr: true,
  vfoCount: 1,
  frequencyCommands: ['FQ', 'FO'],
  frequencyWidth: 11,
  modes: ['FM', 'WFM', 'AM', 'LSB', 'USB', 'CW'],
  powers: ['High', 'Medium', 'Low'],
  modeCommand: 'MD',
});

const d74Profile = kenwoodCatProfileFromConfig({
  protocol: 'kenwood',
  vfoCount: 2,
  frequencyCommands: ['FQ'],
  frequencyWidth: 10,
  bandIndexed: true,
  modes: ['FM', 'DV', 'AM', 'LSB', 'USB', 'CW', 'NFM', 'DR', 'WFM', 'R-CW'],
  bandModes: [
    ['FM', 'DV', 'AM', 'NFM', 'DR', 'WFM'],
    ['FM', 'DV', 'AM', 'LSB', 'USB', 'CW', 'NFM', 'DR', 'WFM', 'R-CW'],
  ],
  powers: ['H', 'M', 'L', 'EL'],
  modeCommand: 'MD',
  bandControl: true,
  powerBandIndex: true,
  vfoModeCommand: 'VM',
  vfoModes: ['VFO', 'Memory', 'Call', 'DV'],
});

describe('KenwoodCatSession', () => {
  it('should identify a dual-band radio and poll both VFOs', async () => {
    const transport = new FakeCatTransport();
    transport.enqueue('ID TM-D710', 'BC 0,0', FO_A, 'PC 0,0', FO_B, 'PC 1,1');

    const session = new KenwoodCatSession({
      transport,
      profile: mobileProfile,
      delayMs: 0,
    });
    const status = await session.connect();

    expect(transport.sent).toEqual(['ID', 'BC', 'FO 0', 'PC 0', 'FO 1', 'PC 1']);
    expect(status.radioIdentity).toBe('TM-D710');
    expect(status.dualBand).toBe(true);
    expect(status.controlBand).toBe(0);
    expect(status.powers).toEqual(['High', 'Medium', 'Low']);
    expect(status.vfos).toHaveLength(2);
    expect(status.vfos[0]).toMatchObject({
      band: 0,
      label: 'A',
      frequencyHz: 144_600_000,
      mode: 'FM',
      power: 'High',
    });
    expect(status.vfos[1]).toMatchObject({
      band: 1,
      label: 'B',
      frequencyHz: 440_000_000,
      mode: 'FM',
      power: 'Medium',
    });
  });

  it('should fall back to the next frequency command when the first is rejected', async () => {
    const transport = new FakeCatTransport();
    transport.enqueue('ID TH-F6', '?', 'FO 00146200000', 'MD 4', 'PC 1');

    const session = new KenwoodCatSession({
      transport,
      profile: handheldProfile,
      delayMs: 0,
    });
    const status = await session.connect();

    expect(transport.sent[0]).toBe('');
    expect(transport.sent).toEqual(['', 'ID', 'FQ', 'FO', 'MD', 'PC']);
    expect(status.radioIdentity).toBe('TH-F6');
    expect(status.dualBand).toBe(false);
    expect(status.vfos).toHaveLength(1);
    expect(status.vfos[0]).toMatchObject({
      frequencyHz: 146_200_000,
      mode: 'USB',
      power: 'Medium',
    });
  });

  it('should set frequency, mode, power, and PTT', async () => {
    const transport = new FakeCatTransport();
    transport.enqueue(
      'ID TM-D710',
      'BC 0,0',
      FO_A,
      'PC 0,0',
      FO_B,
      'PC 1,1',
      FO_A,
      FO_A_146520,
      FO_A_146520,
      FO_A_NFM,
      'PC 0,1',
      'TX',
      'RX',
    );

    const session = new KenwoodCatSession({
      transport,
      profile: mobileProfile,
      delayMs: 0,
    });
    await session.connect();
    await session.setFrequency(0, 146_520_000);
    await session.setMode(0, 'NFM');
    await session.setPower(0, 'Medium');
    const transmitting = await session.setTransmit(true);
    const receiving = await session.setTransmit(false);

    expect(transport.sent).toContain('FO 0,0146520000,0,0,0,0,0,0,08,08,000,00000000,0');
    expect(transport.sent).toContain('FO 0,0146520000,0,0,0,0,0,0,08,08,000,00000000,1');
    expect(transport.sent).toContain('PC 0,1');
    expect(transport.sent).toContain('TX');
    expect(transport.sent).toContain('RX');
    expect(transmitting.transmitting).toBe(true);
    expect(receiving.transmitting).toBe(false);
  });

  it('should close the transport on disconnect', async () => {
    const transport = new FakeCatTransport();
    transport.enqueue('ID TM-D710', 'BC 0,0', FO_A, 'PC 0,0', FO_B, 'PC 1,1');

    const session = new KenwoodCatSession({
      transport,
      profile: mobileProfile,
      delayMs: 0,
    });
    await session.connect();
    await session.disconnect();

    expect(transport.closed).toBe(true);
    expect(session.status).toBe(undefined);
  });

  it('should discard a wake CR NAK before reading ID', async () => {
    const transport = new FakeCatTransport();
    transport.prebuffered.push('?', '');
    transport.enqueue('ID TH-F6', '?', 'FO 00146200000', 'MD 4', 'PC 1');

    const session = new KenwoodCatSession({
      transport,
      profile: handheldProfile,
      delayMs: 0,
    });
    const status = await session.connect();

    expect(status.radioIdentity).toBe('TH-F6');
    expect(transport.prebuffered).toEqual([]);
  });

  it('should skip a command echo and use the ID payload', async () => {
    const transport = new FakeCatTransport();
    transport.enqueue('ID', 'ID TM-D710', 'BC 0,0', FO_A, 'PC 0,0', FO_B, 'PC 1,1');

    const session = new KenwoodCatSession({
      transport,
      profile: mobileProfile,
      delayMs: 0,
    });
    const status = await session.connect();

    expect(status.radioIdentity).toBe('TM-D710');
  });

  it('should ignore a stale command-mode rejection before the ID reply on connect', async () => {
    const transport = new FakeCatTransport();
    transport.prebuffered.push('?');
    transport.enqueue(
      'ID TH-D74',
      'BC 0',
      'FQ 0,0145470000',
      'MD 0,7',
      'PC 0,0',
      'VM 0,3',
      'FQ 1,0144390000',
      'MD 1,0',
      'PC 1,3',
      'VM 1,0',
    );

    const session = new KenwoodCatSession({
      transport,
      profile: d74Profile,
      delayMs: 0,
    });
    const status = await session.connect();

    expect(status.radioIdentity).toBe('TH-D74');
    expect(transport.prebuffered).toEqual([]);
  });

  it('should poll a band-indexed dual-band radio without BC select or bare FQ', async () => {
    const transport = new FakeCatTransport();
    transport.enqueue(
      'ID TH-D74',
      'BC 0',
      'FQ 0,0145470000',
      'MD 0,7',
      'PC 0,0',
      'VM 0,3',
      'FQ 1,0144390000',
      'MD 1,0',
      'PC 1,3',
      'VM 1,0',
    );

    const session = new KenwoodCatSession({
      transport,
      profile: d74Profile,
      delayMs: 0,
    });
    const status = await session.connect();

    expect(transport.sent).toEqual([
      'ID',
      'BC',
      'FQ 0',
      'MD 0',
      'PC 0',
      'VM 0',
      'FQ 1',
      'MD 1',
      'PC 1',
      'VM 1',
    ]);
    expect(status.radioIdentity).toBe('TH-D74');
    expect(status.controlBand).toBe(0);
    expect(status.vfos[0]).toMatchObject({
      band: 0,
      frequencyHz: 145_470_000,
      mode: 'DR',
      power: 'H',
      activity: 'DV',
      readOnly: true,
    });
    expect(status.vfos[1]).toMatchObject({
      band: 1,
      frequencyHz: 144_390_000,
      mode: 'FM',
      power: 'EL',
      activity: 'VFO',
      readOnly: false,
    });
    expect(status.vfos[1]?.modes).toContain('NFM');
    expect(status.vfos[0]?.modes).not.toContain('LSB');
  });

  it('should set band-indexed frequency mode and power on the editable band', async () => {
    const transport = new FakeCatTransport();
    transport.enqueue(
      'ID TH-D74',
      'BC 0',
      'FQ 0,0145470000',
      'MD 0,7',
      'PC 0,0',
      'VM 0,3',
      'FQ 1,0144390000',
      'MD 1,0',
      'PC 1,3',
      'VM 1,0',
      'FQ 1,0144395000',
      'MD 1,6',
      'PC 1,2',
    );

    const session = new KenwoodCatSession({
      transport,
      profile: d74Profile,
      delayMs: 0,
    });
    await session.connect();
    await session.setFrequency(1, 144_395_000);
    await session.setMode(1, 'NFM');
    await session.setPower(1, 'L');

    expect(transport.sent).toContain('FQ 1,0144395000');
    expect(transport.sent).toContain('MD 1,6');
    expect(transport.sent).toContain('PC 1,2');
    expect(transport.sent).not.toContain('BC 1');
    expect(transport.sent).not.toContain('FO 1');
  });

  it('should refuse band-indexed edits when VM is not VFO mode', async () => {
    const transport = new FakeCatTransport();
    transport.enqueue(
      'ID TH-D74',
      'BC 0',
      'FQ 0,0145470000',
      'MD 0,7',
      'PC 0,0',
      'VM 0,3',
      'FQ 1,0144390000',
      'MD 1,0',
      'PC 1,3',
      'VM 1,0',
    );

    const session = new KenwoodCatSession({
      transport,
      profile: d74Profile,
      delayMs: 0,
    });
    await session.connect();
    const sentBefore = [...transport.sent];

    await expect(session.setFrequency(0, 145_500_000)).rejects.toThrow(/not in VFO mode/);
    await expect(session.setMode(0, 'LSB')).rejects.toThrow(/not in VFO mode/);
    expect(transport.sent).toEqual(sentBefore);
  });

  it('should accept one-field BC on band-indexed poll and repeat BC on refresh', async () => {
    const transport = new FakeCatTransport();
    transport.enqueue(
      'ID TH-D74',
      'BC 0',
      'FQ 0,0145470000',
      'MD 0,7',
      'PC 0,0',
      'VM 0,3',
      'FQ 1,0144390000',
      'MD 1,0',
      'PC 1,3',
      'VM 1,0',
      'BC 0',
      'FQ 0,0145470000',
      'MD 0,7',
      'PC 0,0',
      'VM 0,3',
      'FQ 1,0144390000',
      'MD 1,0',
      'PC 1,3',
      'VM 1,0',
    );

    const session = new KenwoodCatSession({
      transport,
      profile: d74Profile,
      delayMs: 0,
    });
    await session.connect();
    await session.poll();

    expect(transport.sent.filter((line) => line === 'BC')).toHaveLength(2);
    expect(transport.sent).not.toContain('BC 0');
    expect(transport.sent).not.toContain('BC 1');
  });
});

describe('stationLogDraftFromCatVfo', () => {
  it('should copy frequency and mode for a new QSO', () => {
    expect(
      stationLogDraftFromCatVfo({
        band: 0,
        label: 'A',
        frequencyHz: 146_520_000,
        mode: 'FM',
        power: 'High',
      }),
    ).toMatchObject({
      frequencyHz: 146_520_000,
      mode: 'FM',
      band: '2m',
    });
  });
});
