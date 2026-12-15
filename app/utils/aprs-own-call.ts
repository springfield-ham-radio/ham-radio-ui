import { canonicalAx25Call, formatAx25Call } from '~/utils/aprs-ax25';

/** True when two AX.25 callsigns identify the same station. */
export function aprsCallsignsMatch(left: string, right: string): boolean {
  const leftCall = canonicalAx25Call(left);
  const rightCall = canonicalAx25Call(right);

  if (!leftCall || !rightCall) {
    return false;
  }

  return formatAx25Call(leftCall) === formatAx25Call(rightCall);
}