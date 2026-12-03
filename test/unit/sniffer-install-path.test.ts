import { describe, expect, it } from 'vitest';
import { joinSnifferInstallPath } from '../../app/utils/sniffer-local.ts';

describe('joinSnifferInstallPath', () => {
  it('uses forward slashes for Unix install paths', () => {
    expect(joinSnifferInstallPath('/home/me/ham-radio-sniffer', 'captures', 'sniffer-1.json')).toBe(
      '/home/me/ham-radio-sniffer/captures/sniffer-1.json',
    );
    expect(joinSnifferInstallPath('/home/me/ham-radio-sniffer', 'sniffer.log')).toBe(
      '/home/me/ham-radio-sniffer/sniffer.log',
    );
  });

  it('uses backslashes when the install path is Windows-style', () => {
    const base = 'C:\\Users\\bhunt\\ham-radio-sniffer';
    expect(joinSnifferInstallPath(base, 'sniffer.log')).toBe(`${base}\\sniffer.log`);
    expect(joinSnifferInstallPath(`${base}\\`, 'captures', 'x.json')).toBe(`${base}\\captures\\x.json`);
  });

  it('strips trailing separators on the base path', () => {
    expect(joinSnifferInstallPath('/opt/sniffer///', 'sniffer.log')).toBe('/opt/sniffer/sniffer.log');
  });
});