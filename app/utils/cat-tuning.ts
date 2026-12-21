import { formatFrequencyMHz } from '~/utils/channel-edit';
import type { SavedChannel } from '~/utils/saved-channels-db';
import { findBandByFrequency } from '~/utils/transmit-privileges';
import type { CatVfo } from '~/utils/kenwood-cat-session';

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

export type SMeterSegmentTone = 'on-primary' | 'on-warning' | 'on-error';

export function sMeterSegmentTone(segmentIndex: number, activeCount: number): SMeterSegmentTone | undefined {
  if (segmentIndex > activeCount) {
    return undefined;
  }

  if (segmentIndex >= 11) {
    return 'on-error';
  }

  if (segmentIndex >= 10) {
    return 'on-warning';
  }

  return 'on-primary';
}

export function catVfoChannelSummary(vfo: CatVfo): string {
  return `VFO ${vfo.label} · ${formatFrequencyMHz(vfo.frequencyHz)} MHz · ${vfo.mode}`;
}

export function catSubbarStatus(input: {
  connected: boolean;
  portLabel?: string;
  controlSummary?: string;
}): string {
  if (!input.connected) {
    return 'CAT Offline';
  }

  if (input.controlSummary) {
    return input.controlSummary;
  }

  return input.portLabel ? `CAT Active · ${input.portLabel}` : 'CAT Active';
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
