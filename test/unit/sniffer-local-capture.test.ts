import { describe, expect, it } from 'vitest';
import { buildSnifferBridgeStartBody, isCapturingBridge } from '../../app/utils/sniffer-local.ts';
import { canStartLocalCapture } from '../../app/utils/sniffer-local-capture.ts';
import { isUnixVirtualSerialCanonical } from '../../app/utils/serial-path-classify.ts';

describe('sniffer local capture', () => {
  it('should build a bridge start body without bestEffortModem', () => {
    const body = buildSnifferBridgeStartBody({
      computerPort: '/tmp/sniffer',
      radioPort: '/dev/cu.usb',
      baudRate: 9600,
      logFile: '/tmp/capture.json',
      rts: true,
      dtr: false,
    });

    expect(body).toEqual({
      computerPort: '/tmp/sniffer',
      radioPort: '/dev/cu.usb',
      baudRate: 9600,
      logFile: '/tmp/capture.json',
      rts: true,
      dtr: false,
    });
    expect('bestEffortModem' in body).toBe(false);
  });

  it('should report capturing only when both ports are open', () => {
    expect(
      isCapturingBridge({
        running: true,
        packetCount: 0,
        computerPortOpen: true,
        radioPortOpen: true,
      }),
    ).toBe(true);

    expect(
      isCapturingBridge({
        running: true,
        packetCount: 0,
        computerPortOpen: true,
        radioPortOpen: false,
      }),
    ).toBe(false);
  });

  it('should recognize unix virtual serial paths', () => {
    expect(isUnixVirtualSerialCanonical('/dev/pts/4')).toBe(true);
    expect(isUnixVirtualSerialCanonical('/dev/ttys003')).toBe(true);
    expect(isUnixVirtualSerialCanonical('/dev/cu.usbmodem1')).toBe(false);
  });

  it('should allow local start when only the radio port is selected', () => {
    expect(
      canStartLocalCapture({
        bridgeRunning: false,
        radioPort: '/dev/cu.usb',
        isWindows: false,
      }),
    ).toBe(true);

    expect(
      canStartLocalCapture({
        bridgeRunning: false,
        radioPort: undefined,
        isWindows: false,
      }),
    ).toBe(false);

    expect(
      canStartLocalCapture({
        bridgeRunning: false,
        radioPort: '/dev/cu.usb',
        comAppPort: 'COM20',
        isWindows: true,
      }),
    ).toBe(false);

    expect(
      canStartLocalCapture({
        bridgeRunning: false,
        radioPort: '/dev/ttyUSB0',
        comAppPort: 'COM20',
        comSnifferPort: 'COM21',
        isWindows: true,
      }),
    ).toBe(true);
  });
});