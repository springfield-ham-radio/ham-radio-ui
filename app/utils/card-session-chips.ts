import type { AprsReceiveProfile } from '~/utils/aprs-capability';
import type { AprsHostSnapshot } from '~/utils/aprs-host-session';
import { aprsConnectionHeaderHelp, type AprsConnectionHeaderHelpInput } from '~/utils/aprs-connection';
import { CAT_SESSION_HELP } from '~/utils/radio-card-cat-status';
import type { Radio } from '@springfield/ham-radio-api';

export type CardSessionChipSession = 'cat' | 'aprs';

export type CardSessionChipState = 'live' | 'idle' | 'offline' | 'connecting' | 'error';

export interface CardSessionChipView {
  session: CardSessionChipSession;
  state: CardSessionChipState;
  label: string;
  icon: string;
  ariaLabel: string;
  tooltip: string;
  tooltipSecondLine?: string;
  popoverTitle: string;
  portRow: string;
  deviceRow: string;
  baudRow: string;
  statusRow: string;
  hintLine?: string;
  diagnostics: string;
  canDisconnect: boolean;
}

const CONNECT_FROM_TAB: Record<CardSessionChipSession, string> = {
  cat: 'Connect from the CAT tab.',
  aprs: 'Connect from the APRS tab.',
};

/** Short port name from driver hint text (first "<words> port|jack" phrase). */
export function cardSessionPortName(hint: string | undefined, fallback: string): string {
  const text = hint?.trim();

  if (!text) {
    return fallback;
  }

  const match = /\b(PC jack|COM jack|[A-Za-z][\w\s-]{0,24}(?:port|jack))\b/u.exec(text);

  if (!match?.[1]) {
    return fallback;
  }

  const name = match[1].replace(/\s+/g, ' ').trim();

  return name.replace(/^use the\s+/iu, '');
}

/** Long port label (first clause before comma or period). */
export function cardSessionPortLongName(hint: string | undefined, fallback: string): string {
  const text = hint?.trim();

  if (!text) {
    return fallback;
  }

  const clause = text.split(/[,.]/)[0]?.trim();

  return clause && clause.length > 0 ? clause : fallback;
}

function firstSentence(text: string | undefined): string | undefined {
  const trimmed = text?.trim();

  if (!trimmed) {
    return undefined;
  }

  const end = trimmed.search(/[.!?](?:\s|$)/);

  return (end === -1 ? trimmed : trimmed.slice(0, end + 1)).trim();
}

function aprsSessionLabel(input: { kissLive: boolean; monitorOnly: boolean }): string {
  if (input.monitorOnly) {
    return 'APRS';
  }

  return input.kissLive ? 'KISS' : 'APRS';
}

function aprsStatusLine(input: {
  kissConfirmed: boolean;
  detectPhase?: string;
  sawMonitorLine?: boolean;
  monitorOnly: boolean;
}): string {
  if (input.monitorOnly) {
    return input.sawMonitorLine ? 'Monitor traffic seen' : 'Monitor only';
  }

  if (input.kissConfirmed) {
    return 'KISS confirmed · AX.25 UI seen';
  }

  if (input.detectPhase === 'failed') {
    return 'KISS detection failed';
  }

  if (input.detectPhase && input.detectPhase !== 'idle' && input.detectPhase !== 'waiting-traffic') {
    return `KISS ${input.detectPhase.replaceAll('-', ' ')}`;
  }

  return 'KISS host session open';
}

function flowControlLabel(flow: string | undefined): string {
  if (!flow) {
    return 'RTS/CTS';
  }

  if (flow === 'hardware') {
    return 'RTS/CTS';
  }

  if (flow === 'software') {
    return 'XON/XOFF';
  }

  return 'none';
}

export function cardSessionDiagnostics(input: {
  chip: Pick<CardSessionChipView, 'popoverTitle' | 'portRow' | 'deviceRow' | 'baudRow' | 'statusRow' | 'hintLine'>;
  catHelp?: string;
  aprsHelp?: string;
  aprsHeaderHelp?: string;
  monitorNote?: string;
}): string {
  const lines = [
    input.chip.popoverTitle,
    `Port: ${input.chip.portRow}`,
    `Device: ${input.chip.deviceRow}`,
    `Baud: ${input.chip.baudRow}`,
    `Status: ${input.chip.statusRow}`,
  ];

  if (input.chip.hintLine) {
    lines.push(input.chip.hintLine);
  }

  lines.push('');

  for (const block of [input.catHelp, input.aprsHelp, input.monitorNote, input.aprsHeaderHelp]) {
    const trimmed = block?.trim();

    if (trimmed) {
      lines.push(trimmed);
    }
  }

  return lines.join('\n').trim();
}

export interface CardSessionChipsInput {
  shared: boolean;
  supportsCat: boolean;
  supportsAprs: boolean;
  catLive: boolean;
  aprsLive: boolean;
  kissLive: boolean;
  monitorOnly: boolean;
  catConnecting: boolean;
  aprsConnecting: boolean;
  catError: boolean;
  aprsError: boolean;
  catPortPath?: string;
  catPortHint?: string;
  catBaud?: number;
  aprsPortPath?: string;
  aprsPortHint?: string;
  aprsBaud?: number;
  aprsFlowControl?: string;
  aprsProfile?: AprsReceiveProfile;
  aprsHost?: AprsHostSnapshot;
  aprsHeaderHelpInput?: AprsConnectionHeaderHelpInput;
  catMessage?: Pick<Radio, 'readMessage' | 'catMessage'>;
}

function buildCatChip(input: CardSessionChipsInput, state: CardSessionChipState): CardSessionChipView {
  const portShort = cardSessionPortName(
    input.catMessage?.catMessage?.body ?? input.catMessage?.catMessage?.title ?? input.catMessage?.readMessage?.body ?? input.catMessage?.readMessage?.title,
    'CAT port',
  );
  const portLong = cardSessionPortLongName(
    input.catMessage?.catMessage?.body ?? input.catMessage?.readMessage?.body,
    portShort,
  );
  const device = input.catPortPath?.trim() || '—';
  const baud = input.catBaud ? `${input.catBaud} baud` : '—';

  const label =
    state === 'live'
      ? 'CAT'
      : state === 'connecting'
        ? 'Connecting…'
        : state === 'error'
          ? 'CAT error'
          : state === 'idle'
            ? 'CAT'
            : 'Offline';

  const prefix =
    state === 'live'
      ? '✓'
      : state === 'connecting'
        ? '◌'
        : state === 'error'
          ? '⚠'
          : '○';

  const displayLabel = state === 'connecting' || state === 'error' ? label : `${prefix} ${label === 'Offline' ? 'Offline' : label}`;

  const ariaLabel =
    state === 'live'
      ? 'CAT connected'
      : state === 'idle'
        ? 'CAT not connected'
        : state === 'connecting'
          ? 'CAT connecting'
          : state === 'error'
            ? 'CAT error'
            : 'Radio offline';

  const tooltip =
    state === 'error'
      ? 'Port busy · Click for details'
      : `CAT · ${portShort}${input.catBaud ? ` · ${input.catBaud} baud` : ''}`;

  return {
    session: 'cat',
    state,
    label: displayLabel,
    icon:
      state === 'live'
        ? 'i-lucide-check'
        : state === 'error'
          ? 'i-lucide-triangle-alert'
          : state === 'connecting'
            ? 'i-lucide-loader-circle'
            : 'i-lucide-circle',
    ariaLabel,
    tooltip,
    tooltipSecondLine: state === 'idle' ? CONNECT_FROM_TAB.cat : undefined,
    popoverTitle: 'CAT session',
    portRow: portLong,
    deviceRow: device,
    baudRow: baud,
    statusRow: state === 'live' ? 'Connected' : state === 'error' ? 'Connect failed' : state === 'connecting' ? 'Connecting' : 'Not connected',
    hintLine: state === 'live' ? firstSentence(CAT_SESSION_HELP) : undefined,
    diagnostics: '',
    canDisconnect: state === 'live' || state === 'connecting' || state === 'error',
  };
}

function buildAprsChip(input: CardSessionChipsInput, state: CardSessionChipState): CardSessionChipView {
  const sessionLabel = aprsSessionLabel({ kissLive: input.kissLive, monitorOnly: input.monitorOnly });
  const portShort = cardSessionPortName(input.aprsPortHint ?? input.aprsProfile?.help, 'APRS port');
  const portLong = cardSessionPortLongName(input.aprsPortHint ?? input.aprsProfile?.help, portShort);
  const device = input.aprsPortPath?.trim() || '—';
  const baud = input.aprsBaud
    ? `${input.aprsBaud} · ${flowControlLabel(input.aprsFlowControl)}`
    : flowControlLabel(input.aprsFlowControl);

  const prefix =
    state === 'live'
      ? '✓'
      : state === 'connecting'
        ? '◌'
        : state === 'error'
          ? '⚠'
          : '○';

  const shortLabel =
    state === 'connecting'
      ? 'Connecting…'
      : state === 'error'
        ? 'APRS error'
        : sessionLabel;

  const displayLabel = `${prefix} ${shortLabel}`;

  const ariaLabel =
    state === 'live'
      ? `${sessionLabel} connected`
      : state === 'idle'
        ? `${sessionLabel} not connected`
        : state === 'connecting'
          ? `${sessionLabel} connecting`
          : state === 'error'
            ? `${sessionLabel} error`
            : 'Radio offline';

  const tooltip =
    state === 'error'
      ? 'Port busy · Click for details'
      : `${sessionLabel} · ${portShort}${input.aprsBaud ? ` · ${input.aprsBaud} baud` : ''}`;

  const monitorHint = firstSentence(input.aprsProfile?.monitorNote);
  const hintLine =
    state === 'live' && monitorHint
      ? `Receive only. ${monitorHint}`
      : state === 'idle'
        ? undefined
        : undefined;

  const statusRow = aprsStatusLine({
    kissConfirmed: input.aprsHost?.kissConfirmed === true,
    detectPhase: input.aprsHost?.detectPhase,
    sawMonitorLine: input.aprsHost?.sawMonitorLine,
    monitorOnly: input.monitorOnly,
  });

  const chip: CardSessionChipView = {
    session: 'aprs',
    state,
    label: displayLabel,
    icon:
      state === 'live'
        ? 'i-lucide-check'
        : state === 'error'
          ? 'i-lucide-triangle-alert'
          : state === 'connecting'
            ? 'i-lucide-loader-circle'
            : 'i-lucide-circle',
    ariaLabel,
    tooltip,
    tooltipSecondLine: state === 'idle' ? CONNECT_FROM_TAB.aprs : undefined,
    popoverTitle: `${sessionLabel} session`,
    portRow: portLong,
    deviceRow: device,
    baudRow: baud,
    statusRow: state === 'live' || state === 'connecting' ? statusRow : 'Not connected',
    hintLine,
    diagnostics: '',
    canDisconnect: state === 'live' || state === 'connecting' || state === 'error',
  };

  chip.diagnostics = cardSessionDiagnostics({
    chip,
    aprsHelp: input.aprsProfile?.help,
    monitorNote: input.aprsProfile?.monitorNote,
    aprsHeaderHelp: input.aprsHeaderHelpInput ? aprsConnectionHeaderHelp(input.aprsHeaderHelpInput) : undefined,
  });

  return chip;
}

function resolveCatState(input: CardSessionChipsInput): CardSessionChipState {
  if (input.catError) {
    return 'error';
  }

  if (input.catConnecting) {
    return 'connecting';
  }

  if (input.catLive) {
    return 'live';
  }

  if (!input.shared && (input.aprsLive || input.supportsAprs)) {
    return 'idle';
  }

  if (!input.catLive && !input.aprsLive) {
    return 'offline';
  }

  return 'idle';
}

function resolveAprsState(input: CardSessionChipsInput): CardSessionChipState {
  if (input.aprsError) {
    return 'error';
  }

  if (input.aprsConnecting || (input.aprsLive && input.kissLive && input.aprsHost?.kissConfirmed !== true && !input.monitorOnly)) {
    const failed = input.aprsHost?.detectPhase === 'failed';

    if (failed) {
      return 'error';
    }

    if (!input.aprsHost?.kissConfirmed) {
      return 'connecting';
    }
  }

  if (input.aprsLive) {
    return 'live';
  }

  if (!input.shared && input.supportsAprs && (input.catLive || input.supportsCat)) {
    return 'idle';
  }

  if (!input.catLive && !input.aprsLive) {
    return 'offline';
  }

  return 'idle';
}

export function cardSessionChips(input: CardSessionChipsInput): CardSessionChipView[] {
  const showCat = input.supportsCat;
  const showAprs = input.supportsAprs;

  if (input.shared) {
    const live = input.catLive || input.aprsLive;
    const failed = input.aprsHost?.detectPhase === 'failed';
    const unconfirmedHost =
      input.aprsLive &&
      input.kissLive &&
      input.aprsHost?.kissConfirmed !== true &&
      !input.monitorOnly;
    const connecting = input.catConnecting || input.aprsConnecting || unconfirmedHost;
    const error = input.catError || input.aprsError || failed;

    let state: CardSessionChipState = 'offline';

    if (error) {
      state = 'error';
    } else if (connecting) {
      state = 'connecting';
    } else if (live) {
      state = 'live';
    }

    const aprsChip = buildAprsChip(input, state);
    const kissLabel = aprsSessionLabel({ kissLive: input.kissLive, monitorOnly: input.monitorOnly });

    if (state === 'live') {
      aprsChip.label = `✓ ${kissLabel}`;
    }

    aprsChip.session = 'aprs';
    aprsChip.popoverTitle = live ? `${kissLabel} session` : 'Session';
    aprsChip.ariaLabel =
      state === 'live'
        ? `${kissLabel} connected`
        : state === 'offline'
          ? 'Radio offline'
          : state === 'connecting'
            ? `${kissLabel} connecting`
            : state === 'error'
              ? 'Session error'
              : `${kissLabel} not connected`;

    if (showCat && input.catLive) {
      const catPart = buildCatChip({ ...input, catLive: true }, 'live');
      aprsChip.diagnostics = cardSessionDiagnostics({
        chip: aprsChip,
        catHelp: CAT_SESSION_HELP,
        aprsHelp: input.aprsProfile?.help,
        monitorNote: input.aprsProfile?.monitorNote,
        aprsHeaderHelp: input.aprsHeaderHelpInput ? aprsConnectionHeaderHelp(input.aprsHeaderHelpInput) : undefined,
      });
      aprsChip.portRow = catPart.portRow;
      aprsChip.deviceRow = catPart.deviceRow;
      aprsChip.baudRow = `${input.catBaud ?? input.aprsBaud ?? '—'} baud`;
    }

    return [aprsChip];
  }

  const chips: CardSessionChipView[] = [];

  if (showCat) {
    const cat = buildCatChip(input, resolveCatState(input));
    cat.diagnostics = cardSessionDiagnostics({
      chip: cat,
      catHelp: CAT_SESSION_HELP,
    });
    chips.push(cat);
  }

  if (showAprs) {
    chips.push(buildAprsChip(input, resolveAprsState(input)));
  }

  if (chips.length === 0) {
    return [offlineChip()];
  }

  if (!input.catLive && !input.aprsLive) {
    if (chips.length >= 2) {
      return chips.map((chip) => ({
        ...chip,
        state: 'idle' as const,
        label: chip.session === 'cat' ? '○ CAT' : `○ ${aprsSessionLabel({ kissLive: input.kissLive, monitorOnly: input.monitorOnly })}`,
        ariaLabel: chip.session === 'cat' ? 'CAT not connected' : `${aprsSessionLabel({ kissLive: input.kissLive, monitorOnly: input.monitorOnly })} not connected`,
        tooltip: chip.session === 'cat' ? `CAT · ${cardSessionPortName(input.catPortHint, 'CAT port')}` : `${aprsSessionLabel({ kissLive: input.kissLive, monitorOnly: input.monitorOnly })} off · ${cardSessionPortName(input.aprsPortHint, 'APRS port')}`,
        tooltipSecondLine: CONNECT_FROM_TAB[chip.session],
        canDisconnect: false,
      }));
    }

    return [offlineChip()];
  }

  return chips;
}

function offlineChip(): CardSessionChipView {
  return {
    session: 'cat',
    state: 'offline',
    label: '○ Offline',
    icon: 'i-lucide-circle',
    ariaLabel: 'Radio offline',
    tooltip: 'Offline',
    popoverTitle: 'Session',
    portRow: '—',
    deviceRow: '—',
    baudRow: '—',
    statusRow: 'Not connected',
    diagnostics: '',
    canDisconnect: false,
  };
}