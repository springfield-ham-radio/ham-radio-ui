import { describe, expect, it } from 'vitest';
import {
  canUnhideSerialPort,
  diffSerialPortFinderPorts,
  isSerialPortHiddenByPreferences,
  mergeSerialPortFinderPorts,
  serialPortFinderBaselineKeys,
  serialPortFinderPhysicalPaths,
  serialPortHiddenReasons,
  shrinkSerialPortFinderBaseline,
  serialPortFinderShouldShowTroubleshootHint,
  unhideSerialPortInSettings,
  upsertSerialPortAlias,
} from '../../app/utils/serial-port-finder.ts';
import type { SerialPortSettings } from '../../app/utils/serial-port-settings.ts';
import { COMMON_SYSTEM_SERIAL_PORT_NAMES } from '../../app/utils/serial-port-list.ts';

const defaultSettings = {
  filterCommonPorts: true,
  excludedPortNames: [] as string[],
  portAliases: [] as { systemName: string; name: string }[],
};

describe('serial-port-finder helpers', () => {
  it('detects a single new visible port after unplug and replug', () => {
    const baseline = serialPortFinderBaselineKeys([], { settings: defaultSettings });
    const diff = diffSerialPortFinderPorts({
      baselineKeys: baseline,
      currentPaths: ['COM3'],
      options: { settings: defaultSettings },
    });

    expect(diff.visibleNewPorts).toEqual(['COM3']);
    expect(diff.hiddenNewPorts).toEqual([]);
  });

  it('treats an already-unplugged baseline as ready for a new port', () => {
    const baseline = serialPortFinderBaselineKeys([], {
      settings: defaultSettings,
    });

    expect(baseline.size).toBe(0);

    const diff = diffSerialPortFinderPorts({
      baselineKeys: baseline,
      currentPaths: ['/dev/cu.usbserial-A'],
      options: { settings: defaultSettings },
    });

    expect(diff.visibleNewPorts).toEqual(['/dev/cu.usbserial-A']);
  });

  it('shrinks baseline when the user unplugs during step 2 then replugs', () => {
    const baseline = new Set(['usbserial-a']);
    const unplugged = diffSerialPortFinderPorts({
      baselineKeys: baseline,
      currentPaths: [],
      options: { settings: defaultSettings },
    });

    expect(shrinkSerialPortFinderBaseline(unplugged.baselineKeys, []).size).toBe(0);

    const replugged = diffSerialPortFinderPorts({
      baselineKeys: unplugged.baselineKeys,
      currentPaths: ['/dev/cu.usbserial-A'],
      options: { settings: defaultSettings },
    });

    expect(replugged.visibleNewPorts).toEqual(['/dev/cu.usbserial-A']);
  });

  it('dedupes macOS /dev/tty.* while keeping /dev/cu.*', () => {
    const paths = serialPortFinderPhysicalPaths([
      '/dev/tty.usbserial-A',
      '/dev/cu.usbserial-A',
    ]);
    const baseline = serialPortFinderBaselineKeys(paths, { settings: defaultSettings });

    expect(paths).toEqual(['/dev/cu.usbserial-A']);
    expect(baseline).toEqual(new Set(['usbserial-a']));
  });

  it('includes Windows COM ports and Linux ttyUSB/ttyACM paths', () => {
    const paths = ['COM9', '/dev/ttyUSB0', '/dev/ttyACM0'];
    const listed = diffSerialPortFinderPorts({
      baselineKeys: new Set(),
      currentPaths: paths,
      options: { settings: defaultSettings },
    }).visibleNewPorts;

    expect(listed).toEqual(paths);
  });

  it('does not flag pre-existing hidden system ports as newly plugged', () => {
    const bluetooth = '/dev/cu.Bluetooth-Incoming-Port';
    const debugConsole = '/dev/cu.debug-console';
    const baselinePaths = [bluetooth, debugConsole];

    const baseline = serialPortFinderBaselineKeys(baselinePaths, { settings: defaultSettings });
    const steady = diffSerialPortFinderPorts({
      baselineKeys: baseline,
      currentPaths: baselinePaths,
      options: { settings: defaultSettings },
    });

    expect(steady.visibleNewPorts).toEqual([]);
    expect(steady.hiddenNewPorts).toEqual([]);

    const newlyExcluded = '/dev/cu.BryansNewAdapter';
    const afterPlug = diffSerialPortFinderPorts({
      baselineKeys: baseline,
      currentPaths: [...baselinePaths, newlyExcluded],
      options: {
        settings: {
          ...defaultSettings,
          excludedPortNames: ['BryansNewAdapter'],
        },
      },
    });

    expect(afterPlug.visibleNewPorts).toEqual([]);
    expect(afterPlug.hiddenNewPorts).toEqual([newlyExcluded]);
  });

  it('excludes sniffer virtual PTY paths from physical scans and filters common ports in diffs', () => {
    const bluetooth = `/dev/cu.${COMMON_SYSTEM_SERIAL_PORT_NAMES[0]}`;
    const paths = serialPortFinderPhysicalPaths(
      [bluetooth, '/dev/pts/4', '/dev/ttys003', 'COM3'],
      { snifferVirtualPath: '/dev/pts/sniffer-vendor' },
    );

    expect(paths).toEqual([bluetooth, 'COM3']);

    const diff = diffSerialPortFinderPorts({
      baselineKeys: new Set(),
      currentPaths: paths,
      options: { settings: defaultSettings },
    });

    expect(diff.visibleNewPorts).toEqual(['COM3']);
  });

  it('flags ports hidden only by preference filters', () => {
    const settings = {
      ...defaultSettings,
      excludedPortNames: ['BryansHeadphones'],
    };
    const hiddenPath = '/dev/cu.BryansHeadphones';

    expect(isSerialPortHiddenByPreferences(hiddenPath, settings)).toBe(true);

    const diff = diffSerialPortFinderPorts({
      baselineKeys: new Set(),
      currentPaths: [hiddenPath],
      options: { settings },
    });

    expect(diff.visibleNewPorts).toEqual([]);
    expect(diff.hiddenNewPorts).toEqual([hiddenPath]);
  });

  it('returns both ports for dual-port USB-serial adapters', () => {
    const baseline = serialPortFinderBaselineKeys([], { settings: defaultSettings });
    const diff = diffSerialPortFinderPorts({
      baselineKeys: baseline,
      currentPaths: ['COM10', 'COM11'],
      options: { settings: defaultSettings },
    });

    expect(diff.visibleNewPorts).toEqual(['COM10', 'COM11']);
  });

  it('shows troubleshooting guidance after about twenty seconds of detection', () => {
    expect(serialPortFinderShouldShowTroubleshootHint(0, 25_000)).toBe(false);
    expect(serialPortFinderShouldShowTroubleshootHint(1_000, 21_500)).toBe(true);
  });

  it('upserts aliases without dropping unrelated entries', () => {
    const next = upsertSerialPortAlias(
      [{ systemName: 'COM3', name: 'Bench' }],
      'COM9',
      'Yaesu',
    );

    expect(next).toEqual([
      { systemName: 'COM3', name: 'Bench' },
      { systemName: 'COM9', name: 'Yaesu' },
    ]);
  });

  it('merges pending port lists by match key without reordering first-seen paths', () => {
    expect(mergeSerialPortFinderPorts(['COM10'], ['COM10', 'COM11'])).toEqual(['COM10', 'COM11']);
    expect(mergeSerialPortFinderPorts(['COM10'], ['/dev/cu.usbserial-A'])).toEqual([
      'COM10',
      '/dev/cu.usbserial-A',
    ]);
  });

  it('classifies hidden-port reasons for named exclusions and common system ports', () => {
    const namedOnly: SerialPortSettings = {
      filterCommonPorts: false,
      excludedPortNames: ['BryansHeadphones', 'KeepMe'],
      portAliases: [],
    };
    const hiddenPath = '/dev/cu.BryansHeadphones';

    expect(serialPortHiddenReasons(hiddenPath, namedOnly)).toEqual({
      excludedNames: ['BryansHeadphones'],
      commonSystem: false,
    });
    expect(canUnhideSerialPort(hiddenPath, namedOnly)).toBe(true);

    const bluetooth = '/dev/cu.Bluetooth-Incoming-Port';
    const commonOnly: SerialPortSettings = {
      filterCommonPorts: true,
      excludedPortNames: [],
      portAliases: [],
    };

    expect(serialPortHiddenReasons(bluetooth, commonOnly).commonSystem).toBe(true);
    expect(canUnhideSerialPort(bluetooth, commonOnly)).toBe(false);

    const both: SerialPortSettings = {
      filterCommonPorts: true,
      excludedPortNames: ['bluetooth-incoming'],
      portAliases: [],
    };

    expect(canUnhideSerialPort(bluetooth, both)).toBe(false);
  });

  it('unhides only matching excluded names and preserves other serial settings', () => {
    const settings: SerialPortSettings = {
      filterCommonPorts: true,
      excludedPortNames: ['BryansHeadphones', 'KeepMe'],
      portAliases: [{ systemName: 'COM3', name: 'Bench' }],
    };
    const path = '/dev/cu.BryansHeadphones';
    const next = unhideSerialPortInSettings(settings, path);

    expect(next.excludedPortNames).toEqual(['KeepMe']);
    expect(next.filterCommonPorts).toBe(true);
    expect(next.portAliases).toEqual(settings.portAliases);
    expect(settings.excludedPortNames).toEqual(['BryansHeadphones', 'KeepMe']);
  });
});