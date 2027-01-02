import { formatFrequencyMHz } from '~/utils/channel-edit';
import type { SavedChannel } from '~/utils/saved-channels-db';
import { findBandByFrequency } from '~/utils/transmit-privileges';
import type { CatVfo } from '~/utils/kenwood-cat-session';
import { formatChannelFrequencyOffset } from '~/utils/channel-frequency-offset';
import { formatRadioToneDisplay } from '~/utils/tone-display';

export const CAT_POLL_INTERVAL_MS = 1500;

export const CAT_TUNING_STEPS_HZ = [5_000, 12_500, 25_000] as const;

export type CatTuningStepHz = (typeof CAT_TUNING_STEPS_HZ)[number];

export const CAT_TUNING_STEP_LABELS: Record<CatTuningStepHz, string> = {
  5000: '5 kHz',
  12500: '12.5 kHz',
  25000: '25 kHz',
};

export function snapFrequencyToStepHz(frequencyHz: number, stepHz: number): number {
  return Math.round(frequencyHz / stepHz) * stepHz;
}

export function nudgeFrequencyHz(frequencyHz: number, stepHz: number, direction: -1 | 1): number {
  const snapped = snapFrequencyToStepHz(frequencyHz, stepHz);
  const base = Math.abs(snapped - frequencyHz) < 1 ? snapped : frequencyHz;

  return Math.max(0, base + direction * stepHz);
}

const SMETER_LABELS = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9', '+10', '+20', '+30', '+40'] as const;

export const SMETER_SCALE_LABELS = SMETER_LABELS;

/** One tick label per S-meter segment; blank segments sit between labelled ones. */
export const SMETER_SCALE_TICKS = ['1', '', '3', '', '5', '', '7', '', '9', '', '+20', '', '+40'] as const;

export type SMeterSegmentZone = 'primary' | 'warning' | 'error';
export type SMeterSegmentTone = `on-${SMeterSegmentZone}`;

/** Colour band of a 1-based segment: S1–S9 blue, +10/+20 amber, +30/+40 red. */
export function sMeterSegmentZone(segmentIndex: number): SMeterSegmentZone {
  if (segmentIndex >= 12) {
    return 'error';
  }

  if (segmentIndex >= 10) {
    return 'warning';
  }

  return 'primary';
}

export function sMeterSegmentTone(segmentIndex: number, activeCount: number): SMeterSegmentTone | undefined {
  if (segmentIndex > activeCount) {
    return undefined;
  }

  return `on-${sMeterSegmentZone(segmentIndex)}`;
}

/** Saved channel name, offset, and tone for the VFO header when a saved channel matches. */
export function catVfoChannelHint(vfo: CatVfo, channels: readonly SavedChannel[]): string | undefined {
  const match = channels.find(
    (channel) => typeof channel.receiveFrequency === 'number' && Math.abs(channel.receiveFrequency - vfo.frequencyHz) < 1,
  );

  if (!match) {
    return undefined;
  }

  const name = match.name?.trim() || match.callsign?.trim();
  const offset = typeof match.transmitFrequency === 'number'
    ? formatChannelFrequencyOffset(match.receiveFrequency, match.transmitFrequency)
    : undefined;
  const tone = formatRadioToneDisplay(match.transmitTone, 'pack');

  return [name, offset, tone].filter((part): part is string => Boolean(part)).join(' · ') || undefined;
}

/** Whole-kHz frequencies read as `146.940`; 12.5 kHz steps keep the fourth decimal. */
export function formatCatFrequencyMHz(frequencyHz: number | undefined): string {
  if (frequencyHz === undefined) {
    return '';
  }

  return frequencyHz % 1000 === 0 ? (frequencyHz / 1_000_000).toFixed(3) : formatFrequencyMHz(frequencyHz);
}

export function catSubbarStatus(input: {
  connected: boolean;
  dualBand?: boolean;
  pollIntervalMs?: number;
  controlVfo?: CatVfo;
}): string {
  if (!input.connected) {
    return 'CAT Offline';
  }

  const parts = [input.dualBand ? 'Dual Band' : 'Single Band'];

  if (input.pollIntervalMs) {
    parts.push(`Poll ${input.pollIntervalMs / 1000}s`);
  }

  if (input.controlVfo) {
    parts.push(`Active TX: VFO ${input.controlVfo.label} (${formatCatFrequencyMHz(input.controlVfo.frequencyHz)} MHz)`);
  }

  return parts.join(' · ');
}

export function sMeterSegmentCount(signal: number | undefined): number {
  if (signal === undefined || !Number.isFinite(signal)) {
    return 0;
  }

  const clamped = Math.max(0, Math.min(13, Math.round(signal)));

  return clamped;
}

export function formatSMeterReadout(signal: number | undefined, busy: boolean | undefined): string {
  if (signal === undefined) {
    return 'S-meter not reported';
  }

  const index = Math.max(0, Math.min(SMETER_LABELS.length - 1, Math.round(signal) - 1));
  const label = SMETER_LABELS[index] ?? 'S9';
  const activity = busy === false ? 'Squelched' : 'RX Active';

  return `${label} · ${activity}`;
}

export function catVfoRole(vfo: CatVfo, controlBand: 0 | 1): 'ctrl' | 'rx-only' {
  return vfo.band === controlBand ? 'ctrl' : 'rx-only';
}

export function quickTuneChannels(
  channels: readonly SavedChannel[],
  controlFrequencyHz: number,
  limit = 4,
): SavedChannel[] {
  const band = findBandByFrequency(controlFrequencyHz);
  const bandName = band?.name?.toLowerCase();

  const located = channels.filter((channel) => {
    const hz = channel.receiveFrequency;

    if (typeof hz !== 'number' || !Number.isFinite(hz)) {
      return false;
    }

    if (!bandName) {
      return true;
    }

    const channelBand = findBandByFrequency(hz)?.name?.toLowerCase();

    return channelBand === bandName;
  });

  return located.slice(0, limit);
}

export function readCatTuningStep(storage: Pick<Storage, 'getItem' | 'setItem'>, radioKey: string): CatTuningStepHz {
  const raw = storage.getItem(`hbench.cat.step.${radioKey}`);

  if (raw === '5000' || raw === '12500' || raw === '25000') {
    return Number(raw) as CatTuningStepHz;
  }

  return 12_500;
}

export function writeCatTuningStep(storage: Pick<Storage, 'setItem'>, radioKey: string, stepHz: CatTuningStepHz): void {
  storage.setItem(`hbench.cat.step.${radioKey}`, String(stepHz));
}
