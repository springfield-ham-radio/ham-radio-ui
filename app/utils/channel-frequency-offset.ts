export function formatChannelFrequencyOffset(receiveHz: number, transmitHz: number): string {
  if (!Number.isFinite(receiveHz) || !Number.isFinite(transmitHz)) {
    return 'Simplex';
  }

  const offsetMhz = (transmitHz - receiveHz) / 1_000_000;

  if (Math.abs(offsetMhz) < 0.000_001) {
    return 'Simplex';
  }

  const sign = offsetMhz >= 0 ? '+' : '-';

  return `${sign}${Math.abs(offsetMhz).toFixed(3)} MHz`;
}