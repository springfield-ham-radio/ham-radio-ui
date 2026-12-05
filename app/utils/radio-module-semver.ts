import {
  compareDriverVersions,
  isBetaDriverVersion,
} from '@springfield/ham-radio-registry';
import type { RadioCatalogRecord } from '~/utils/radio-catalog-db';

const MODULE_INSTALL_VERSION_PATTERN = /\/radio-modules\/[^/]+\/([^/]+)\/?$/;

const STRICT_SEMVER_PATTERN = /^\d+\.\d+\.\d+$/;
const BETA_ZIP_VERSION_PATTERN = /(\d+\.\d+\.\d+-beta\.\d+)\.zip$/i;

export { compareDriverVersions, isBetaDriverVersion };

export function isStrictSemverVersion(version: string): boolean {
  return STRICT_SEMVER_PATTERN.test(version.trim());
}

export function isBetaZipFileName(fileName: string): boolean {
  const match = fileName.trim().match(BETA_ZIP_VERSION_PATTERN);

  if (!match?.[1]) {
    return false;
  }

  return isBetaDriverVersion(match[1]);
}

/** Beta badge follows the install-directory version for any source. */
export function isBetaDriverRecord(record: Pick<RadioCatalogRecord, 'sourcePath'>): boolean {
  if (!record.sourcePath) {
    return false;
  }

  const match = record.sourcePath.replace(/\\/g, '/').match(MODULE_INSTALL_VERSION_PATTERN);
  return Boolean(match?.[1] && isBetaDriverVersion(match[1]));
}

export function compareDriverVersionsSafe(left: string, right: string): number | undefined {
  try {
    return compareDriverVersions(left, right);
  } catch {
    return undefined;
  }
}

function basename(path: string): string {
  const normalized = path.replace(/\\/g, '/');
  const index = normalized.lastIndexOf('/');
  return index < 0 ? normalized : normalized.slice(index + 1);
}

export function moduleIdFromZipName(fileName: string): string {
  const withoutExt = basename(fileName).replace(/\.zip$/i, '');
  const match = withoutExt.match(/^radio-module-(.+?)(?:-\d+\.\d+\.\d+(?:-beta\.\d+)?)?$/i);
  return match?.[1]?.toLowerCase() || withoutExt.toLowerCase() || 'local';
}

/** Full install-directory version, including `-beta.<n>` when present. */
export function versionFromZipName(fileName: string): string {
  const withoutExt = basename(fileName).replace(/\.zip$/i, '');
  const match = withoutExt.match(/(\d+\.\d+\.\d+(?:-beta\.\d+)?)$/);
  return match?.[1] || '0.0.0';
}
