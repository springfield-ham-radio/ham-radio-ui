import type { AprsReceiveProfile } from '~/utils/aprs-capability';
import { aprsConnectionHeaderHelp, type AprsConnectionHeaderHelpInput } from '~/utils/aprs-connection';
import { CAT_SESSION_HELP } from '~/utils/radio-card-cat-status';
import type { Radio } from '@springfield/ham-radio-api';

export type CardSessionChipSession = 'cat' | 'aprs';

export type CardSessionChipState = 'live' | 'idle' | 'offline' | 'connecting' | 'error';

export interface CardSessionChipView {
  session: CardSessionChipSession;
  state: CardSessionChipState;
  /** Glyph plus text, e.g. `✓ CAT`, `○ Offline`, `◌ Connecting…`, `⚠ APRS error`. */
  label: string;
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

export interface CardSessionChipsInput {
  shared: boolean;
  supportsCat: boolean;
  supportsAprs: boolean;
  catLive: boolean;
  aprsLive: boolean;
  /** Host (KISS) session is open; false for Monitor only. */
  kissLive: boolean;
  kissConfirmed?: boolean;
  detectPhase?: string;
  sawMonitorLine?: boolean;
  catConnecting: boolean;
  aprsConnecting: boolean;
  catError: boolean;
  aprsError: boolean;
  catPortPath?: string;
  catBaud?: number;
  aprsPortPath?: string;
  aprsBaud?: number;
  aprsFlowControl?: string;
  aprsProfile?: AprsReceiveProfile;
  aprsHeaderHelpInput?: AprsConnectionHeaderHelpInput;
  catMessage?: Pick<Radio, 'readMessage' | 'catMessage'>;
}

const STATE_GLYPH: Record<CardSessionChipState, string> = {
  live: '✓',
  idle: '○',
  offline: '○',
  connecting: '◌',
  error: '⚠',
};

const CONNECT_FROM_TAB: Record<CardSessionChipSession, string> = {
  cat: 'Connect from the CAT tab.',
  aprs: 'Connect from the APRS tab.',
};

const PORT_BUSY_TOOLTIP = 'Port busy · Click for details';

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

  return match[1].replace(/\s+/g, ' ').trim().replace(/^use the\s+/iu, '');
}

/** Long port label (first clause before comma or period). */
export function cardSessionPortLongName(hint: string | undefined, fallback: string): string {
  const clause = hint?.trim().split(/[,.]/)[0]?.trim();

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

function flowControlLabel(flow: string | undefined): string {
  if (flow === 'software') {
    return 'XON/XOFF';
  }

  if (flow === 'none') {
    return 'none';
  }

  return 'RTS/CTS';
}

function aprsSessionName(input: CardSessionChipsInput): string {
  return input.kissLive ? 'KISS' : 'APRS';
}

function aprsStatusLine(input: CardSessionChipsInput): string {
  if (!input.kissLive) {
    return input.sawMonitorLine ? 'Monitor traffic seen' : 'Monitor only';
  }

  if (input.kissConfirmed) {
    return 'KISS confirmed · AX.25 UI seen';
  }

  if (input.detectPhase === 'failed') {
    return 'KISS detection failed';
  }

  if (input.detectPhase && input.detectPhase !== 'idle') {
    return `KISS ${input.detectPhase.replaceAll('-', ' ')}`;
  }

  return 'KISS host session open';
}

export function cardSessionDiagnostics(input: {
  chip: Pick<CardSessionChipView, 'popoverTitle' | 'portRow' | 'deviceRow' | 'baudRow' | 'statusRow' | 'hintLine'>;
  helpBlocks: ReadonlyArray<string | undefined>;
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

  const help = input.helpBlocks.map((block) => block?.trim()).filter((block): block is string => Boolean(block));

  if (help.length > 0) {
    lines.push('', ...help);
  }

  return lines.join('\n');
}

function catState(input: CardSessionChipsInput): CardSessionChipState {
  if (input.catError) {
    return 'error';
  }

  if (input.catConnecting) {
    return 'connecting';
  }

  return input.catLive ? 'live' : 'idle';
}

/** Unconfirmed KISS reads as Connecting…; failed detection reads as an APRS error. */
function aprsState(input: CardSessionChipsInput): CardSessionChipState {
  if (input.aprsError || (input.aprsLive && input.kissLive && input.detectPhase === 'failed')) {
    return 'error';
  }

  if (input.aprsConnecting || (input.aprsLive && input.kissLive && !input.kissConfirmed)) {
    return 'connecting';
  }

  return input.aprsLive ? 'live' : 'idle';
}

function catChip(input: CardSessionChipsInput, state: CardSessionChipState): CardSessionChipView {
  const hint =
    input.catMessage?.catMessage?.body ??
    input.catMessage?.catMessage?.title ??
    input.catMessage?.readMessage?.body ??
    input.catMessage?.readMessage?.title;
  const portShort = cardSessionPortName(hint, 'CAT port');
  const text = state === 'connecting' ? 'Connecting…' : state === 'error' ? 'CAT error' : 'CAT';
  const ariaState =
    state === 'live' ? 'connected' : state === 'connecting' ? 'connecting' : state === 'error' ? 'error' : 'not connected';

  const chip: CardSessionChipView = {
    session: 'cat',
    state,
    label: `${STATE_GLYPH[state]} ${text}`,
    ariaLabel: `CAT ${ariaState}`,
    tooltip:
      state === 'error' ? PORT_BUSY_TOOLTIP : `CAT · ${portShort}${input.catBaud ? ` · ${input.catBaud} baud` : ''}`,
    tooltipSecondLine: state === 'idle' ? CONNECT_FROM_TAB.cat : undefined,
    popoverTitle: 'CAT session',
    portRow: cardSessionPortLongName(hint, portShort),
    deviceRow: input.catPortPath?.trim() || '—',
    baudRow: input.catBaud ? `${input.catBaud} baud` : '—',
    statusRow:
      state === 'live' ? 'Connected' : state === 'error' ? 'Connect failed' : state === 'connecting' ? 'Connecting' : 'Not connected',
    hintLine: state === 'live' ? firstSentence(CAT_SESSION_HELP) : undefined,
    diagnostics: '',
    canDisconnect: state !== 'idle' && state !== 'offline',
  };

  chip.diagnostics = cardSessionDiagnostics({ chip, helpBlocks: [CAT_SESSION_HELP] });

  return chip;
}

function aprsChip(input: CardSessionChipsInput, state: CardSessionChipState): CardSessionChipView {
  const name = aprsSessionName(input);
  const portShort = cardSessionPortName(input.aprsProfile?.help, 'APRS port');
  const text = state === 'connecting' ? 'Connecting…' : state === 'error' ? 'APRS error' : name;
  const ariaState =
    state === 'live' ? 'connected' : state === 'connecting' ? 'connecting' : state === 'error' ? 'error' : 'not connected';
  const monitorHint = firstSentence(input.aprsProfile?.monitorNote);
  const open = state === 'live' || state === 'connecting' || state === 'error';

  const chip: CardSessionChipView = {
    session: 'aprs',
    state,
    label: `${STATE_GLYPH[state]} ${text}`,
    ariaLabel: `${name} ${ariaState}`,
    tooltip:
      state === 'error' ? PORT_BUSY_TOOLTIP : `${name} · ${portShort}${input.aprsBaud ? ` · ${input.aprsBaud} baud` : ''}`,
    tooltipSecondLine: state === 'idle' ? CONNECT_FROM_TAB.aprs : undefined,
    popoverTitle: `${name} session`,
    portRow: cardSessionPortLongName(input.aprsProfile?.help, portShort),
    deviceRow: input.aprsPortPath?.trim() || '—',
    baudRow: input.aprsBaud
      ? `${input.aprsBaud} · ${flowControlLabel(input.aprsFlowControl)}`
      : flowControlLabel(input.aprsFlowControl),
    statusRow: open ? aprsStatusLine(input) : 'Not connected',
    hintLine: state === 'live' && !input.kissLive && monitorHint ? `Receive only. ${monitorHint}` : undefined,
    diagnostics: '',
    canDisconnect: open,
  };

  chip.diagnostics = cardSessionDiagnostics({
    chip,
    helpBlocks: [
      input.aprsProfile?.help,
      input.aprsProfile?.monitorNote,
      input.aprsHeaderHelpInput ? aprsConnectionHeaderHelp(input.aprsHeaderHelpInput) : undefined,
    ],
  });

  return chip;
}

function offlineChip(): CardSessionChipView {
  return {
    session: 'cat',
    state: 'offline',
    label: `${STATE_GLYPH.offline} Offline`,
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

/**
 * One chip per session port. A shared port (kiss-only, one adapter) shows one chip for
 * whichever session holds it. Separate ports show the live session plus a dashed idle
 * peer. Nothing live, connecting, or failed collapses to `○ Offline`.
 */
export function cardSessionChips(input: CardSessionChipsInput): CardSessionChipView[] {
  const cat = input.supportsCat ? catState(input) : undefined;
  const aprs = input.supportsAprs ? aprsState(input) : undefined;
  const anyActive = [cat, aprs].some((state) => state !== undefined && state !== 'idle');

  if (!anyActive) {
    return [offlineChip()];
  }

  if (input.shared) {
    if (cat && cat !== 'idle' && (!aprs || aprs === 'idle')) {
      return [catChip(input, cat)];
    }

    return [aprsChip(input, aprs ?? 'idle')];
  }

  const chips: CardSessionChipView[] = [];

  if (cat) {
    chips.push(catChip(input, cat));
  }

  if (aprs) {
    chips.push(aprsChip(input, aprs));
  }

  return chips;
}
