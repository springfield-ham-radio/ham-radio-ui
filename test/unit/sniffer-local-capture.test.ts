import { describe, expect, it } from 'vitest';
import { buildSnifferBridgeStartBody, isCapturingBridge } from '../../app/utils/sniffer-local.ts';
import {
  canStartLocalCapture,
  localCaptureStartDisabledReason,
  localCaptureStatusLine,
  localSnifferConnectionBadge,
  pickDefaultSnifferRadioPort,
  readSnifferCaptureSerialPrefs,
  shouldShowLocalUnreachableBanner,
  writeSnifferCaptureSerialPrefs,
  DEFAULT_SNIFFER_CAPTURE_SERIAL,
} from '../../app/utils/sniffer-local-capture.ts';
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

  it('should explain why local start is disabled', () => {
    expect(
      localCaptureStartDisabledReason({
        bridgeRunning: false,
        busy: false,
        radioPort: undefined,
        isWindows: false,
      }),
    ).toBe('Select a radio port first.');

    expect(
      localCaptureStartDisabledReason({
        bridgeRunning: false,
        busy: true,
        radioPort: '/dev/cu.usb',
        isWindows: false,
      }),
    ).toBe('Wait for the current action to finish.');
  });

  it('should show idle and ready local status badges', () => {
    expect(
      localSnifferConnectionBadge({
        bridgeRunning: false,
        reachable: false,
        radioPortSelected: false,
      }),
    ).toEqual({ label: 'Idle', color: 'neutral' });

    expect(
      localSnifferConnectionBadge({
        bridgeRunning: false,
        reachable: false,
        radioPortSelected: true,
      }),
    ).toEqual({ label: 'Ready', color: 'neutral' });
  });

  it('should not show unreachable banner before capture is attempted', () => {
    expect(
      shouldShowLocalUnreachableBanner({
        bridgeRunning: false,
        reachable: false,
        localCaptureAttempted: false,
      }),
    ).toBe(false);

    expect(
      shouldShowLocalUnreachableBanner({
        bridgeRunning: true,
        reachable: false,
        localCaptureAttempted: true,
      }),
    ).toBe(true);
  });

  it('should render neutral idle status copy', () => {
    expect(
      localCaptureStatusLine({
        bridgeRunning: false,
        reachable: false,
        radioPortSelected: false,
        localCaptureAttempted: false,
      }),
    ).toContain('Select a radio port');
  });

  it('should round-trip capture serial prefs', () => {
    if (typeof localStorage === 'undefined') {
      expect(readSnifferCaptureSerialPrefs()).toEqual(DEFAULT_SNIFFER_CAPTURE_SERIAL);
      return;
    }

    try {
      writeSnifferCaptureSerialPrefs({ baudRate: 19200, rts: false, dtr: true });
      expect(readSnifferCaptureSerialPrefs()).toEqual({ baudRate: 19200, rts: false, dtr: true });
    } finally {
      localStorage.removeItem('sniffer-capture-serial');
    }
  });

  it('should pick default radio ports from card and usb heuristics', () => {
    expect(
      pickDefaultSnifferRadioPort({
        portPaths: ['/dev/cu.Bluetooth', '/dev/cu.usbmodem1101'],
        cardPort: '/dev/cu.usbmodem1101',
      }),
    ).toBe('/dev/cu.usbmodem1101');

    expect(
      pickDefaultSnifferRadioPort({
        portPaths: ['/dev/cu.Bluetooth', '/dev/cu.usbmodem1101'],
        cardPort: '/dev/cu.usbmodem9999',
      }),
    ).toBe('/dev/cu.usbmodem1101');
  });
});