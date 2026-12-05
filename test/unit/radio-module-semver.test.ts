import { describe, expect, it } from 'vitest';
import { compareSemver } from '@springfield/ham-radio-registry';
import {
  compareDriverVersions,
  compareDriverVersionsSafe,
  isBetaDriverRecord,
  isBetaDriverVersion,
  isBetaZipFileName,
  moduleIdFromZipName,
  versionFromZipName,
} from '../../app/utils/radio-module-semver.ts';

describe('radio module semver', () => {
  it('should keep -beta.n in versionFromZipName', () => {
    expect(versionFromZipName('radio-module-kenwood-th-d74-1.11.1-beta.1.zip')).toBe('1.11.1-beta.1');
    expect(versionFromZipName('radio-module-baofeng-uv5r-3.7.0.zip')).toBe('3.7.0');
  });

  it('should parse module id from beta zip names', () => {
    expect(moduleIdFromZipName('radio-module-kenwood-th-d74-1.11.1-beta.1.zip')).toBe('kenwood-th-d74');
  });

  it('should detect strict beta zip file names only', () => {
    expect(isBetaZipFileName('radio-module-kenwood-th-d74-1.11.1-beta.1.zip')).toBe(true);
    expect(isBetaZipFileName('radio-module-kenwood-th-d74-1.11.1-beta.0.zip')).toBe(false);
    expect(isBetaZipFileName('radio-module-baofeng-uv5r-3.7.0.zip')).toBe(false);
  });

  it('should compare driver versions with prerelease ordering from the registry', () => {
    expect(compareDriverVersions('1.0.0-beta.1', '1.0.0-beta.2')).toBeLessThan(0);
    expect(compareDriverVersions('1.0.0-beta.2', '1.0.0-beta.10')).toBeLessThan(0);
    expect(compareDriverVersions('1.0.0-beta.10', '1.0.0')).toBeLessThan(0);
    expect(compareDriverVersions('1.0.0', '1.0.1-beta.1')).toBeLessThan(0);
  });

  it('should return undefined for unsafe compares', () => {
    expect(compareDriverVersionsSafe('1.0', '1.0.0')).toBeUndefined();
  });

  it('should treat registry numeric compare as different from driver compare', () => {
    expect(compareSemver('1.11.1', '1.11.1-beta.1')).toBeLessThanOrEqual(0);
    expect(compareDriverVersions('1.11.1', '1.11.1-beta.1')).toBeGreaterThan(0);
  });

  it('should detect beta installs from directory versions for user and installed sources', () => {
    expect(
      isBetaDriverRecord({
        sourcePath: '/tmp/radio-modules/kenwood-th-d74/1.11.1-beta.10',
      }),
    ).toBe(true);
    expect(
      isBetaDriverRecord({
        sourcePath: 'C:\\Users\\me\\radio-modules\\kenwood-th-d74\\1.11.1-beta.1',
      }),
    ).toBe(true);
    expect(
      isBetaDriverRecord({
        sourcePath: '/tmp/kenwood-th-d74.json',
      }),
    ).toBe(false);
  });

  it('should not treat -beta.0 install directories as beta', () => {
    expect(isBetaDriverVersion('1.0.0-beta.0')).toBe(false);
    expect(isBetaDriverVersion('1.0.0-beta.01')).toBe(false);
    expect(
      isBetaDriverRecord({
        sourcePath: '/radio-modules/kenwood-th-d74/1.0.0-beta.0',
      }),
    ).toBe(false);
  });
});
