const PORTABLE_DROP = new Set(['P', 'M', 'MM', 'AM', 'QRP']);
const LICENSE_CALL = /^[A-Z0-9]*[0-9][A-Z0-9]*[A-Z]$/;
export const US_LICENSE_CALL = /^(?:[KNW][A-Z]?[0-9]|A[A-L][0-9])[A-Z]{1,3}$/;

/**
 * Normalize a visible call sign to the license call used for cache keys and lookup.
 * Returns undefined for tactical or invalid calls.
 */
export function normalizeLicenseCall(input: string): string | undefined {
  let text = input.trim().toUpperCase();

  if (!text) {
    return undefined;
  }

  const objectSplit = text.indexOf('>');

  if (objectSplit >= 0) {
    text = text.slice(objectSplit + 1).trim();
  }

  const ssidMatch = /^(.+)-(\d{1,2})$/.exec(text);

  if (ssidMatch) {
    const suffix = Number.parseInt(ssidMatch[2]!, 10);

    if (suffix >= 0 && suffix <= 15) {
      text = ssidMatch[1]!;
    }
  }

  const parts = text
    .split('/')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !PORTABLE_DROP.has(part) && !/^\d$/.test(part));

  if (parts.length === 0) {
    return undefined;
  }

  const candidates = parts.filter((part) => /\d/.test(part));

  if (candidates.length === 0) {
    return undefined;
  }

  const chosen =
    candidates.length === 1
      ? candidates[0]!
      : candidates.reduce((best, part) => {
          if (part.length > best.length) {
            return part;
          }

          if (part.length === best.length) {
            const partIndex = parts.lastIndexOf(part);
            const bestIndex = parts.lastIndexOf(best);

            return partIndex > bestIndex ? part : best;
          }

          return best;
        });

  const call = chosen.trim();

  if (call.length < 3 || call.length > 7 || !/^[A-Z]/.test(call) || !LICENSE_CALL.test(call)) {
    return undefined;
  }

  return call;
}

export function isUsLicenseCall(call: string): boolean {
  return US_LICENSE_CALL.test(call);
}