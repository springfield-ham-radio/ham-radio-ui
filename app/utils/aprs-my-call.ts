import { canonicalAx25Call, formatAx25Call } from '~/utils/aprs-ax25';

/**
 * Stored on the saved radio. Absent follows the operator callsign. Blank string is cleared.
 */
export function aprsMyCallField(stored: string | undefined, operatorCall: string | undefined): string {
  if (stored === '') {
    return '';
  }

  const own = stored ? canonicalAx25Call(stored) : undefined;

  if (own) {
    return formatAx25Call(own);
  }

  const operator = operatorCall ? canonicalAx25Call(operatorCall) : undefined;

  return operator ? formatAx25Call(operator) : '';
}

/** True when two AX.25 callsigns identify the same station. */
export function aprsCallsignsMatch(left: string, right: string): boolean {
  const leftCall = canonicalAx25Call(left);
  const rightCall = canonicalAx25Call(right);

  if (!leftCall || !rightCall) {
    return false;
  }

  return formatAx25Call(leftCall) === formatAx25Call(rightCall);
}
