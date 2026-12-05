/** Minimum bundled sniffer for local capture (virtual PTY + start body fields). Adjust when releasing a new sniffer. */
export const SNIFFER_MIN_CAPTURE_VERSION = '0.1.1';

/** Sniffer build that exposes POST /api/sniffer/baud for live baud follow during Read/Write. */
export const SNIFFER_MIN_BAUD_FOLLOW_VERSION = '0.2.0';

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
}

function parseSemver(version: string): ParsedSemver | undefined {
  const trimmed = version.trim();
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(trimmed);

  if (!match) {
    return undefined;
  }

  const major = Number.parseInt(match[1]!, 10);
  const minor = Number.parseInt(match[2]!, 10);
  const patch = Number.parseInt(match[3]!, 10);

  if ([major, minor, patch].some((part) => Number.isNaN(part))) {
    return undefined;
  }

  return { major, minor, patch };
}

/** Returns positive when `left` is newer than `right`. */
export function compareSnifferVersions(left: string, right: string): number {
  const leftParsed = parseSemver(left);
  const rightParsed = parseSemver(right);

  if (!leftParsed || !rightParsed) {
    return 0;
  }

  if (leftParsed.major !== rightParsed.major) {
    return leftParsed.major - rightParsed.major;
  }

  if (leftParsed.minor !== rightParsed.minor) {
    return leftParsed.minor - rightParsed.minor;
  }

  return leftParsed.patch - rightParsed.patch;
}

export function snifferMeetsMinimumVersion(version: string | undefined, minimum = SNIFFER_MIN_CAPTURE_VERSION): boolean {
  if (!version || version.trim().length === 0) {
    return false;
  }

  if (!parseSemver(version)) {
    return false;
  }

  return compareSnifferVersions(version, minimum) >= 0;
}

/** True when health returned a version string that fails the local-capture minimum. */
export function snifferVersionTooOldForLocalCapture(
  version: string | undefined,
  minimum = SNIFFER_MIN_CAPTURE_VERSION,
): boolean {
  if (!version || version.trim().length === 0) {
    return false;
  }

  return !snifferMeetsMinimumVersion(version, minimum);
}