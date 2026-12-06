import { describe, expect, it } from 'vitest';
import { buildSnifferBridgeStartBody, isCapturingBridge } from '../../app/utils/sniffer-local.ts';
import {
  captureFileOpenState,
  capturePathForMode,
  canStartLocalCapture,
  localCaptureStartDisabledReason,
  requireWindowsComPair,
  WINDOWS_COM_APP_PORT_PLACEHOLDER,
  WINDOWS_COM_PAIR_REQUIRED_MESSAGE,
  WINDOWS_COM_SNIFFER_PORT_PLACEHOLDER,
  localCaptureStatusLine,
  localSnifferConnectionBadge,
  snifferHeaderConnection,
  snifferHeaderSubtitle,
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

  it('should use driver-neutral Windows COM placeholders and errors', () => {
    expect(WINDOWS_COM_APP_PORT_PLACEHOLDER).toBe('COM10');
    expect(WINDOWS_COM_SNIFFER_PORT_PLACEHOLDER).toBe('COM11');
    expect(WINDOWS_COM_PAIR_REQUIRED_MESSAGE).toContain('VSPD');
    expect(WINDOWS_COM_PAIR_REQUIRED_MESSAGE).not.toContain('com0com pair');

    expect(() => requireWindowsComPair({ comAppPort: 'COM10', comSnifferPort: '' })).toThrow(
      WINDOWS_COM_PAIR_REQUIRED_MESSAGE,
    );
    expect(requireWindowsComPair({ comAppPort: ' COM10 ', comSnifferPort: ' COM11 ' })).toEqual({
      comAppPort: 'COM10',
      comSnifferPort: 'COM11',
    });

    expect(
      localCaptureStartDisabledReason({
        bridgeRunning: false,
        busy: false,
        radioPort: '/dev/cu.usb',
        comAppPort: '',
        comSnifferPort: '',
        isWindows: true,
      }),
    ).toBe(WINDOWS_COM_PAIR_REQUIRED_MESSAGE);
  });

  it('should disable remote open capture while the bridge is running', () => {
    expect(
      captureFileOpenState({
        mode: 'remote',
        running: true,
        logFile: 'radio-sniffer-test.json',
      }).disabled,
    ).toBe(true);

    expect(
      captureFileOpenState({
        mode: 'remote',
        running: false,
        logFile: 'radio-sniffer-test.json',
      }).disabled,
    ).toBe(false);
  });

  it('should not use a local cached path when opening remote captures', () => {
    expect(
      captureFileOpenState({
        mode: 'remote',
        running: false,
        localCachedPath: '/tmp/local.json',
        localCachedPathMode: 'local',
      }).disabled,
    ).toBe(true);

    expect(capturePathForMode('local', '/tmp/x.json', 'remote')).toBeUndefined();
    expect(capturePathForMode('local', '/tmp/x.json', 'local')).toBe('/tmp/x.json');
  });

  it('should enable local open capture from status log or mode-matched cache', () => {
    expect(
      captureFileOpenState({
        mode: 'local',
        running: false,
        localCachedPath: '/tmp/cache.json',
        localCachedPathMode: 'remote',
        logFile: undefined,
      }).disabled,
    ).toBe(true);

    expect(
      captureFileOpenState({
        mode: 'local',
        running: false,
        logFile: 'radio-sniffer-test.json',
      }).disabled,
    ).toBe(false);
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

  it('should map local capture to connection status states', () => {
    expect(
      localSnifferConnectionBadge({
        bridgeRunning: true,
        reachable: true,
      }),
    ).toEqual({ state: 'connected', label: 'Capturing' });

    expect(
      localSnifferConnectionBadge({
        bridgeRunning: true,
        reachable: false,
      }),
    ).toEqual({
      state: 'error',
      label: 'Capture fault',
      tooltip: 'Capture started but the sniffer API is not responding.',
    });

    expect(
      localSnifferConnectionBadge({
        bridgeRunning: false,
        reachable: false,
      }),
    ).toEqual({ state: 'disconnected' });
  });

  it('should map sniffer header connection for local, remote, and fault states', () => {
    expect(
      snifferHeaderConnection({
        mode: 'local',
        running: true,
        reachable: true,
        version: '1.4.2',
      }),
    ).toEqual({
      state: 'connected',
      label: 'Capturing',
      tooltip: 'Sniffer v1.4.2',
    });

    expect(
      snifferHeaderConnection({
        mode: 'local',
        running: true,
        reachable: false,
        version: '1.4.2',
      }),
    ).toEqual({
      state: 'error',
      label: 'Capture fault',
      tooltip: 'Capture started but the sniffer API is not responding. · Sniffer v1.4.2',
    });

    expect(
      snifferHeaderConnection({
        mode: 'remote',
        running: true,
        reachable: true,
      }),
    ).toEqual({ state: 'connected', label: 'Capturing', tooltip: undefined });

    expect(
      snifferHeaderConnection({
        mode: 'remote',
        running: false,
        reachable: false,
      }),
    ).toEqual({ state: 'disconnected', tooltip: undefined });
  });

  it('should format sniffer header subtitle from packet count while capturing', () => {
    expect(
      snifferHeaderSubtitle({
        running: true,
        reachable: true,
        packetCount: 412,
      }),
    ).toBe('412 packets');

    expect(
      snifferHeaderSubtitle({
        running: true,
        reachable: true,
        packetCount: 1,
      }),
    ).toBe('1 packet');

    expect(
      snifferHeaderSubtitle({
        running: false,
        reachable: true,
        packetCount: 9,
      }),
    ).toBeUndefined();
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
