import { describe, expect, it } from 'vitest';
import {
  APRS_MONITOR_SILENCE_HINT,
  APRS_MONITOR_SILENCE_MS,
  aprsConnectAction,
  aprsConnectDisabledReason,
  aprsConnectLabel,
  effectiveAprsSerialPort,
  isKissOnlyAprsProfile,
  APRS_KISS_STILL_ON_HINT,
  aprsConnectionModeMenuVisible,
  aprsConnectionView,
  aprsDisconnectAction,
  aprsHostAprsModeHint,
  aprsHostModeHintText,
  aprsHostRetryDetectionVisible,
  aprsHostShouldExitKiss,
  appendAprsKissHandshakeSupplement,
  aprsKissOnHandshakeSupplement,
  aprsConnectionHeaderHelp,
  aprsConnectionStatusHelp,
  aprsConnectionStatusLine,
  aprsMonitorSilenceHint,
  aprsRadioTabHeaderBadge,
  aprsStatusBadge,
  aprsTncModeBadge,
  nextAprsMonitorQuiet,
  packetNeedsHostNotice,
  type AprsTncModeInput,
} from '~/utils/aprs-connection';
import { aprsReceiveProfile } from '~/utils/aprs-capability';
import { aprsConnectBlocked } from '~/utils/cat-memory-transfer';
import { D710_APRS_MODE_HINT, D710_APRS_MODE_LIKELY_HINT } from '~/utils/aprs-d710-host';

describe('APRS COM connection', () => {
  it('opens the passive monitor without a host or KISS action', () => {
    expect(aprsConnectAction({ mode: 'passive', passiveOpen: false, hostOpen: false })).toEqual({ kind: 'open-passive' });
    expect(aprsConnectionView({
      mode: 'passive',
      passiveOpen: true,
      hostOpen: false,
      passiveConnecting: false,
      hostConnecting: false,
      kissConfirmed: false,
    })).toMatchObject({ badge: 'Connected', open: 'passive', kiss: 'hidden' });
  });

  it('opens the host session without entering KISS', () => {
    expect(aprsConnectAction({ mode: 'host', passiveOpen: false, hostOpen: false })).toEqual({ kind: 'open-host' });
    const view = aprsConnectionView({
      mode: 'host',
      passiveOpen: false,
      hostOpen: true,
      passiveConnecting: false,
      hostConnecting: false,
      kissConfirmed: false,
    });
    expect(view.badge).toBe('Connected');
    expect(view.kiss).toBe('unconfirmed');
    expect(view.detail).toContain('KISS unconfirmed');
    expect(view.detail).not.toContain('Listening');
  });

  it('keeps KISS confirmation separate from the port badge', () => {
    const view = aprsConnectionView({
      mode: 'host',
      passiveOpen: false,
      hostOpen: true,
      passiveConnecting: false,
      hostConnecting: false,
      kissConfirmed: true,
    });
    expect(view.badge).toBe('Connected');
    expect(view.kiss).toBe('confirmed');
    expect(view.detail).toContain('AX.25 UI seen');
  });

  it('blocks a second open so another tab cannot race the port', () => {
    expect(aprsConnectAction({ mode: 'passive', passiveOpen: false, hostOpen: true }).kind).toBe('blocked');
    expect(aprsConnectAction({ mode: 'host', passiveOpen: true, hostOpen: false }).kind).toBe('blocked');
    expect(aprsConnectAction({ mode: 'host', passiveOpen: true, hostOpen: true }).kind).toBe('blocked');
  });

  it('disconnects the session that is actually open', () => {
    expect(aprsDisconnectAction({ passiveOpen: true, hostOpen: false })).toEqual({ kind: 'close-passive' });
    expect(aprsDisconnectAction({ passiveOpen: false, hostOpen: true })).toEqual({ kind: 'close-host' });
    expect(aprsDisconnectAction({ passiveOpen: true, hostOpen: true })).toEqual({ kind: 'close-both' });
    expect(aprsDisconnectAction({ passiveOpen: false, hostOpen: false }).kind).toBe('blocked');
  });

  it('has no action that writes a command, beacon, or message', () => {
    const kinds = [
      aprsConnectAction({ mode: 'passive', passiveOpen: false, hostOpen: false }).kind,
      aprsConnectAction({ mode: 'host', passiveOpen: false, hostOpen: false }).kind,
      aprsDisconnectAction({ passiveOpen: true, hostOpen: true }).kind,
    ];
    expect(kinds).toEqual(['open-passive', 'open-host', 'close-both']);
  });

  it('names the closed port without a second status', () => {
    const passive = aprsConnectionView({
      mode: 'passive',
      passiveOpen: false,
      hostOpen: false,
      passiveConnecting: false,
      hostConnecting: false,
      kissConfirmed: false,
    });
    const host = aprsConnectionView({
      mode: 'host',
      passiveOpen: false,
      hostOpen: false,
      passiveConnecting: false,
      hostConnecting: false,
      kissConfirmed: false,
    });
    expect(passive.badge).toBe('Disconnected');
    expect(host.badge).toBe('Disconnected');
    expect(passive.detail).toContain('not the CAT connection');
    expect(host.detail).toContain('listens');
    expect(host.detail).toContain('kissExit');
    expect(host.detail).toContain('does not transmit on the air');
    expect(host.detail).not.toContain('Enter host KISS');
  });
});

describe('shared TNC connection bar', () => {
  it('names the connect face for the selected mode and does not connect from the caret', () => {
    expect(aprsConnectLabel('host')).toBe('Connect (Host)');
    expect(aprsConnectLabel('passive')).toBe('Connect (Monitor only)');
    expect(aprsConnectAction({ mode: 'host', passiveOpen: false, hostOpen: false })).toEqual({ kind: 'open-host' });
    expect(aprsConnectAction({ mode: 'passive', passiveOpen: false, hostOpen: false })).toEqual({ kind: 'open-passive' });
  });

  it('explains a disabled connect face and stays quiet when the port can open', () => {
    expect(aprsConnectDisabledReason({
      hasRadio: false,
      hasPort: false,
      portBusy: false,
      hostAvailable: true,
      mode: 'host',
    })).toMatch(/Preferences/);
    expect(aprsConnectDisabledReason({
      hasRadio: true,
      hasPort: false,
      portBusy: false,
      hostAvailable: true,
      mode: 'host',
    })).toBe('Choose an APRS serial port in Preferences.');
    expect(aprsConnectDisabledReason({
      hasRadio: true,
      hasPort: true,
      portBusy: true,
      hostAvailable: true,
      mode: 'passive',
    })).toMatch(/already open/);
    expect(aprsConnectDisabledReason({
      hasRadio: true,
      hasPort: true,
      portBusy: false,
      hostAvailable: false,
      mode: 'host',
    })).toMatch(/no host session/);
    expect(aprsConnectDisabledReason({
      hasRadio: true,
      hasPort: true,
      portBusy: false,
      hostAvailable: true,
      mode: 'host',
    })).toBeUndefined();
  });

  it('hints when Monitor only has been quiet, then hides on a line or disconnect', () => {
    expect(APRS_MONITOR_SILENCE_MS).toBe(60_000);
    const opened = nextAprsMonitorQuiet({
      passiveOpen: true,
      lastLogId: 4,
      nowMs: 1_000,
      current: undefined,
    });
    expect(opened).toEqual({ lastLogId: 4, quietSinceMs: 1_000 });
    expect(aprsMonitorSilenceHint({
      passiveOpen: true,
      nowMs: 1_000 + APRS_MONITOR_SILENCE_MS - 1,
      quietSinceMs: opened?.quietSinceMs,
      hasReceivedText: false,
    })).toBeUndefined();
    expect(aprsMonitorSilenceHint({
      passiveOpen: true,
      nowMs: 1_000 + APRS_MONITOR_SILENCE_MS,
      quietSinceMs: opened?.quietSinceMs,
      hasReceivedText: false,
    })).toBe(APRS_MONITOR_SILENCE_HINT);
    expect(aprsMonitorSilenceHint({
      passiveOpen: true,
      nowMs: 1_000 + APRS_MONITOR_SILENCE_MS,
      quietSinceMs: opened?.quietSinceMs,
      hasReceivedText: true,
    })).toBeUndefined();

    const afterLine = nextAprsMonitorQuiet({
      passiveOpen: true,
      lastLogId: 5,
      nowMs: 70_000,
      current: opened,
    });
    expect(afterLine?.quietSinceMs).toBe(70_000);
    expect(aprsMonitorSilenceHint({
      passiveOpen: true,
      nowMs: 70_000,
      quietSinceMs: afterLine?.quietSinceMs,
      hasReceivedText: false,
    })).toBeUndefined();
    expect(nextAprsMonitorQuiet({
      passiveOpen: true,
      lastLogId: 5,
      nowMs: 90_000,
      current: afterLine,
    })).toBe(afterLine);
    expect(nextAprsMonitorQuiet({
      passiveOpen: true,
      lastLogId: 0,
      nowMs: 90_000,
      current: afterLine,
    })).toBe(afterLine);

    expect(nextAprsMonitorQuiet({
      passiveOpen: false,
      lastLogId: 5,
      nowMs: 91_000,
      current: afterLine,
    })).toBeUndefined();
    expect(aprsMonitorSilenceHint({
      passiveOpen: false,
      nowMs: 200_000,
      quietSinceMs: 1_000,
      hasReceivedText: false,
    })).toBeUndefined();
    expect(aprsMonitorSilenceHint({
      passiveOpen: true,
      nowMs: 200_000,
      quietSinceMs: undefined,
      hasReceivedText: false,
    })).toBeUndefined();
  });

  it('builds header help from status and inline hints', () => {
    expect(aprsConnectionHeaderHelp({
      statusHelp: 'Detail one.',
      silenceHint: 'Quiet hint.',
    })).toBe('Detail one. Quiet hint.');
    expect(aprsConnectionHeaderHelp({
      hostNotice: 'Packet needs Host mode.',
    })).toBe('Packet needs Host mode.');
    expect(aprsConnectionHeaderHelp({})).toBeUndefined();
  });

  it('maps Connecting to a neutral header badge icon', () => {
    expect(aprsRadioTabHeaderBadge({ label: 'Connecting', color: 'info' }, false)).toEqual({
      label: 'Connecting',
      color: 'neutral',
      icon: 'i-lucide-plug',
    });
    expect(aprsRadioTabHeaderBadge({ label: 'Connected · Monitor', color: 'success' }, true).icon).toBe('i-lucide-plug-zap');
  });

  it('keeps the connection status on one line and moves details into help', () => {
    expect(aprsConnectionStatusLine({
      hasSavedRadio: true,
      configuredPortLabel: 'usbserial-AI2SP9LC',
      openPortLabel: 'usbserial-AI2SP9LC',
      connecting: false,
      open: 'passive',
      selectedMode: 'passive',
    })).toBe('Listening on usbserial-AI2SP9LC, read-only');

    const passive = aprsConnectionView({
      mode: 'passive',
      passiveOpen: true,
      hostOpen: false,
      passiveConnecting: false,
      hostConnecting: false,
      kissConfirmed: false,
    });

    const help = aprsConnectionStatusHelp({
      connection: passive,
      configuredPortLabel: 'usbserial-AI2SP9LC',
      baud: 9600,
      flowNote: 'Flow control is off.',
      portDefaultNote: '',
      monitorNote: 'Menu 604 OUTPUT must be ON before this port copies heard packets.',
    });

    expect(help).toContain('not the CAT connection');
    expect(help).toContain('Menu 604 text only');
    expect(help).toContain('usbserial-AI2SP9LC at 9600 baud');
    expect(help).toContain('Flow control is off');
    expect(help).toContain('Menu 604 OUTPUT must be ON');
  });

  it('combines the port and mode into one badge and exits KISS only from Host', () => {
    const closed = aprsStatusBadge({
      connection: 'Disconnected',
      tnc: { open: undefined, kissConfirmed: false, detectPhase: 'idle', commandPhase: 'idle' },
    });
    expect(closed).toEqual({ label: 'Disconnected', color: 'neutral' });

    const monitor = aprsStatusBadge({
      connection: 'Connected',
      tnc: { open: 'passive', kissConfirmed: false, detectPhase: 'idle', commandPhase: 'idle' },
    });
    expect(monitor.label).toBe('Connected · Monitor');
    expect(monitor.color).toBe('success');
    expect(monitor.tooltip).toContain('Nothing is written');
    expect(aprsRadioTabHeaderBadge(monitor, true)).toMatchObject({
      label: 'Connected · Monitor',
      color: 'success',
      icon: 'i-lucide-plug-zap',
    });

    const confirmed = aprsStatusBadge({
      connection: 'Connected',
      tnc: { open: 'host', kissConfirmed: true, detectPhase: 'waiting-traffic', commandPhase: 'restart-sent' },
    });
    expect(confirmed.label).toBe('Connected · Host · KISS confirmed');
    expect(confirmed.color).toBe('success');
    expect(confirmed.tooltip).toContain('AX.25 UI');

    const waiting = aprsStatusBadge({
      connection: 'Connected',
      tnc: { open: 'host', kissConfirmed: false, detectPhase: 'waiting-traffic', commandPhase: 'restart-sent' },
    });
    expect(waiting).toMatchObject({ label: 'Connected · Host · KISS waiting', color: 'warning' });

    const detecting = aprsStatusBadge({
      connection: 'Connected',
      tnc: { open: 'host', kissConfirmed: false, detectPhase: 'listening', commandPhase: 'idle' },
    });
    expect(detecting).toMatchObject({ label: 'Connected · Host · Detecting', color: 'warning' });

    const command = aprsStatusBadge({
      connection: 'Connected',
      tnc: { open: 'host', kissConfirmed: false, detectPhase: 'entering', commandPhase: 'prompt' },
    });
    expect(command).toMatchObject({ label: 'Connected · Host · Command', color: 'warning' });

    const failed = aprsStatusBadge({
      connection: 'Connected',
      tnc: { open: 'host', kissConfirmed: false, detectPhase: 'failed', commandPhase: 'timed-out' },
    });
    expect(failed).toMatchObject({ label: 'Connected · Host · No reply', color: 'error' });
    expect(aprsHostShouldExitKiss({
      open: 'host', kissConfirmed: true, detectPhase: 'waiting-traffic', commandPhase: 'restart-sent',
    })).toBe(true);
    expect(aprsHostShouldExitKiss({
      open: 'host', kissConfirmed: false, detectPhase: 'waiting-traffic', commandPhase: 'restart-sent',
    })).toBe(true);
    expect(aprsHostShouldExitKiss({
      open: 'host', kissConfirmed: false, detectPhase: 'entering', commandPhase: 'prompt',
    })).toBe(false);
    expect(aprsHostShouldExitKiss({
      open: 'host', kissConfirmed: false, detectPhase: 'listening', commandPhase: 'idle',
    })).toBe(false);
    expect(aprsHostShouldExitKiss({
      open: 'passive', kissConfirmed: false, detectPhase: 'idle', commandPhase: 'idle',
    })).toBe(false);
    expect(aprsHostShouldExitKiss({
      open: 'host', kissConfirmed: false, detectPhase: 'failed', commandPhase: 'timed-out',
    })).toBe(false);
  });

  it('hints when Host detection stops on APRS text, and hedges a plain No reply', () => {
    const claimed = 'Radio looks like it is in APRS mode. Press TNC until PACKET, then retry.';
    const likely = 'If the radio is in APRS mode, press TNC until PACKET, then retry.';
    const stopped = {
      open: 'host' as const,
      detectPhase: 'failed' as const,
      commandPhase: 'waiting-prompt' as const,
      kissConfirmed: false,
      hint: claimed,
      likelyHint: likely,
    };

    expect(aprsHostAprsModeHint({
      ...stopped,
      sawMonitorLine: true,
      detectDetail: 'Command-mode text was seen, but cmd: did not arrive after the prompt request. Nothing more was written.',
    })).toBe(claimed);
    expect(aprsHostAprsModeHint({
      ...stopped,
      sawMonitorLine: false,
      detectDetail: 'The TNC is not answering. The radio may not be in PACKET mode. Nothing more was written.',
    })).toBe(likely);
    expect(aprsHostAprsModeHint({
      ...stopped,
      sawMonitorLine: false,
      detectDetail: 'Command-mode text was seen, but cmd: did not arrive after the prompt request. Nothing more was written.',
    })).toBe(likely);
    expect(aprsHostAprsModeHint({
      ...stopped,
      sawMonitorLine: true,
      detectPhase: 'listening',
      detectDetail: 'Command text seen. Waiting for cmd:.',
    })).toBeUndefined();
    expect(aprsHostAprsModeHint({
      ...stopped,
      sawMonitorLine: true,
      commandPhase: 'prompt',
      detectDetail: 'cmd: arrived. Entering host KISS.',
    })).toBeUndefined();
    expect(aprsHostAprsModeHint({
      ...stopped,
      sawMonitorLine: true,
      commandPhase: 'timed-out',
      detectDetail: 'No cmd: after KISS ON. RESTART was not sent.',
    })).toBeUndefined();
    expect(aprsHostAprsModeHint({
      ...stopped,
      sawMonitorLine: false,
      detectDetail: 'An incomplete KISS frame was still open. Nothing more was written.',
    })).toBeUndefined();
    expect(aprsHostAprsModeHint({
      ...stopped,
      open: 'passive',
      sawMonitorLine: true,
      detectDetail: 'The TNC is not answering. The radio may not be in PACKET mode. Nothing more was written.',
    })).toBeUndefined();
    expect(aprsHostAprsModeHint({
      ...stopped,
      kissConfirmed: true,
      sawMonitorLine: true,
      detectDetail: 'Command-mode text was seen, but cmd: did not arrive after the prompt request. Nothing more was written.',
    })).toBeUndefined();
    expect(aprsHostAprsModeHint({
      ...stopped,
      sawMonitorLine: true,
      hint: undefined,
      detectDetail: 'Command-mode text was seen, but cmd: did not arrive after the prompt request. Nothing more was written.',
    })).toBeUndefined();

    expect(aprsHostModeHintText({
      aprsModeHint: claimed,
      d710: true,
      hasHost: true,
    })).toEqual({ hint: claimed, likelyHint: undefined });
    expect(aprsHostModeHintText({ d710: true, hasHost: true })).toEqual({
      hint: D710_APRS_MODE_HINT,
      likelyHint: D710_APRS_MODE_LIKELY_HINT,
    });
    expect(aprsHostModeHintText({ d710: false, hasHost: true })).toEqual({});
    expect(aprsHostModeHintText({ d710: true, hasHost: false })).toEqual({});
    expect(D710_APRS_MODE_HINT).toContain('PACKET');
    expect(D710_APRS_MODE_LIKELY_HINT).toContain('If the radio is in APRS mode');
  });

  it('tells the Packet tab that Monitor only does not open KISS', () => {
    expect(packetNeedsHostNotice({ hostOpen: false, passiveOpen: false, selected: 'host' })).toBeUndefined();
    expect(packetNeedsHostNotice({ hostOpen: true, passiveOpen: false, selected: 'passive' })).toBeUndefined();
    expect(packetNeedsHostNotice({ hostOpen: false, passiveOpen: true, selected: 'host' })).toMatch(/Packet needs Host mode/);
    expect(packetNeedsHostNotice({ hostOpen: false, passiveOpen: false, selected: 'passive' })).toMatch(/does not open a KISS session/);
  });
});

describe('APRS TNC mode badge', () => {
  const host = (patch: Partial<AprsTncModeInput>): AprsTncModeInput => ({
    open: 'host',
    kissConfirmed: false,
    detectPhase: 'listening',
    commandPhase: 'idle',
    ...patch,
  });

  it('hides the mode when the port is closed', () => {
    expect(aprsTncModeBadge({ open: undefined, kissConfirmed: false, detectPhase: 'idle', commandPhase: 'idle' }).visible).toBe(false);
    expect(aprsTncModeBadge({ open: undefined, kissConfirmed: true, detectPhase: 'waiting-traffic', commandPhase: 'restart-sent' }).visible).toBe(false);
  });

  it('names the passive monitor instead of a TNC mode', () => {
    const badge = aprsTncModeBadge({ open: 'passive', kissConfirmed: false, detectPhase: 'idle', commandPhase: 'idle' });
    expect(badge).toMatchObject({ visible: true, label: 'Monitor', color: 'neutral' });
    expect(badge.tooltip).toContain('Nothing is written');
  });

  it('shows Detecting while the host session is still listening', () => {
    expect(aprsTncModeBadge(host({ detectPhase: 'listening' }))).toMatchObject({ label: 'Detecting…', color: 'info' });
    expect(aprsTncModeBadge(host({ detectPhase: 'awaiting-prompt', commandPhase: 'waiting-prompt' })).label).toBe('Detecting…');
    expect(aprsTncModeBadge(host({ detectPhase: 'idle', commandPhase: 'idle' })).label).toBe('Detecting…');
  });

  it('shows Command once a prompt is seen and before KISS is entered', () => {
    expect(aprsTncModeBadge(host({ detectPhase: 'awaiting-prompt', commandPhase: 'prompt' }))).toMatchObject({
      label: 'Command',
      color: 'secondary',
    });
    expect(aprsTncModeBadge(host({ detectPhase: 'entering', commandPhase: 'waiting-accept' })).label).toBe('Command');
    expect(aprsTncModeBadge(host({ detectPhase: 'entering', commandPhase: 'prompt' })).label).toBe('Command');
  });

  it('shows KISS waiting after the enter steps and before an AX.25 UI frame', () => {
    const badge = aprsTncModeBadge(host({ detectPhase: 'waiting-traffic', commandPhase: 'restart-sent' }));
    expect(badge).toMatchObject({ label: 'KISS · waiting', color: 'warning' });
    expect(badge.tooltip).toContain('No AX.25 UI');
    expect(aprsTncModeBadge(host({ detectPhase: 'listening', commandPhase: 'kiss-framed' })).label).toBe('KISS · waiting');
  });

  it('shows KISS confirmed only after an AX.25 UI frame', () => {
    const badge = aprsTncModeBadge(host({ kissConfirmed: true, detectPhase: 'waiting-traffic', commandPhase: 'restart-sent' }));
    expect(badge).toMatchObject({ label: 'KISS confirmed', color: 'primary' });
    expect(badge.tooltip).toContain('AX.25 UI');
  });

  it('shows No reply when detection has stopped', () => {
    expect(aprsTncModeBadge(host({ detectPhase: 'failed', commandPhase: 'timed-out' }))).toMatchObject({
      label: 'No reply',
      color: 'error',
    });
    expect(aprsTncModeBadge(host({ detectPhase: 'failed', commandPhase: 'cancelled' })).label).toBe('No reply');
  });

  it('uses a different color for each visible mode', () => {
    const colors = [
      aprsTncModeBadge({ open: 'passive', kissConfirmed: false, detectPhase: 'idle', commandPhase: 'idle' }).color,
      aprsTncModeBadge(host({ detectPhase: 'listening' })).color,
      aprsTncModeBadge(host({ detectPhase: 'entering', commandPhase: 'prompt' })).color,
      aprsTncModeBadge(host({ detectPhase: 'waiting-traffic' })).color,
      aprsTncModeBadge(host({ kissConfirmed: true, detectPhase: 'waiting-traffic' })).color,
      aprsTncModeBadge(host({ detectPhase: 'failed' })).color,
    ];
    expect(new Set(colors).size).toBe(colors.length);
  });
});

describe('kiss-only APRS profile predicate', () => {
  const kissConfig = {
    capabilities: { aprsReceive: true },
    aprs: {
      mode: 'kiss',
      baudRate: 9600,
      baudRates: [9600],
      host: {
        entry: 'manual',
        kissExit: [0xc0, 0xff, 0xc0],
        enter: [],
        flowControl: 'none',
        setup: ['KISS on at radio.'],
        recovery: ['Disconnect exits KISS.'],
      },
    },
  };

  it('matches kiss mode and manual host entry, not monitor fallbacks', () => {
    expect(isKissOnlyAprsProfile(undefined)).toBe(false);
    expect(isKissOnlyAprsProfile(aprsReceiveProfile({ config: kissConfig }))).toBe(true);
    expect(isKissOnlyAprsProfile(aprsReceiveProfile({ model: 'kenwood-tm-d710a', name: 'TM-D710A' }))).toBe(false);
    expect(isKissOnlyAprsProfile({
      source: 'driver',
      baudRate: 9600,
      baudRates: [9600],
      help: '',
      monitorNote: '',
      passive: true,
      host: { link: { entry: 'manual', waitMs: 5000, listenMs: 3000, enter: [] } },
    } as import('../../app/utils/aprs-capability').AprsReceiveProfile)).toBe(true);
  });
});

describe('effective APRS serial port', () => {
  const kissConfig = {
    capabilities: { aprsReceive: true },
    aprs: {
      mode: 'kiss',
      baudRate: 9600,
      baudRates: [9600],
      host: {
        entry: 'manual',
        kissExit: [0xc0, 0xff, 0xc0],
        enter: [],
        flowControl: 'none',
        setup: ['KISS on at radio.'],
        recovery: ['Disconnect exits KISS.'],
      },
    },
  };
  const catPort = '/dev/cu.usbmodem31101';
  const overridePort = '/dev/cu.aprs-override';

  it('defaults kiss-only radios to the memory/CAT port when APRS port is unset', () => {
    const profile = aprsReceiveProfile({ config: kissConfig });

    expect(effectiveAprsSerialPort({
      profile,
      catSerialPort: catPort,
    })).toEqual({ path: catPort, source: 'cat' });
    expect(aprsConnectDisabledReason({
      hasRadio: true,
      hasPort: true,
      portBusy: false,
      hostAvailable: Boolean(profile?.host),
      mode: 'host',
    })).toBeUndefined();
  });

  it('keeps an explicit APRS port override on kiss-only radios', () => {
    const profile = aprsReceiveProfile({ config: kissConfig });

    expect(effectiveAprsSerialPort({
      profile,
      aprsSerialPort: overridePort,
      catSerialPort: catPort,
    })).toEqual({ path: overridePort, source: 'saved' });
    expect(effectiveAprsSerialPort({
      profile,
      aprsSerialPort: '   ',
      catSerialPort: catPort,
    })).toEqual({ path: catPort, source: 'cat' });
  });

  it('does not default the D710 monitor profile to the CAT port', () => {
    const profile = aprsReceiveProfile({ model: 'kenwood-tm-d710a', name: 'TM-D710A' });

    expect(profile?.passive).toBe(true);
    expect(effectiveAprsSerialPort({
      profile,
      catSerialPort: catPort,
    })).toEqual({ path: undefined, source: 'none' });
    expect(aprsConnectDisabledReason({
      hasRadio: true,
      hasPort: false,
      portBusy: false,
      hostAvailable: Boolean(profile?.host),
      mode: 'host',
    })).toBe('Choose an APRS serial port in Preferences.');
  });

  it('refuses Connect when the effective port is already open on another session', () => {
    const profile = aprsReceiveProfile({ config: kissConfig });
    const path = effectiveAprsSerialPort({ profile, catSerialPort: catPort }).path!;

    expect(aprsConnectBlocked([path], path, undefined)).toBe(true);
    expect(aprsConnectDisabledReason({
      hasRadio: true,
      hasPort: true,
      portBusy: true,
      hostAvailable: true,
      mode: 'host',
    })).toMatch(/already open/);
    expect(aprsConnectBlocked([path], path, path)).toBe(false);
  });
});

describe('kiss-only APRS helpers', () => {
  it('hides the monitor caret and retry for manual entry', () => {
    expect(aprsConnectionModeMenuVisible(true)).toBe(true);
    expect(aprsConnectionModeMenuVisible(false)).toBe(false);
    expect(aprsConnectionModeMenuVisible(undefined)).toBe(true);
    expect(aprsHostRetryDetectionVisible('command')).toBe(true);
    expect(aprsHostRetryDetectionVisible('manual')).toBe(false);
    expect(aprsHostRetryDetectionVisible(undefined)).toBe(true);
  });

  it('appends a handshake hint only for kiss-only modules on timeout', () => {
    const kissConfig = {
      capabilities: { aprsReceive: true },
      aprs: {
        mode: 'kiss',
        baudRate: 9600,
        baudRates: [9600],
        host: {
          entry: 'manual',
          kissExit: [0xc0, 0xff, 0xc0],
          enter: [],
          flowControl: 'none',
          setup: ['KISS on at radio.'],
          recovery: ['Disconnect exits KISS.'],
        },
      },
    };
    const monitorConfig = {
      capabilities: { aprsReceive: true },
      aprs: { mode: 'monitor', baudRate: 9600, baudRates: [9600] },
    };
    expect(aprsKissOnHandshakeSupplement(kissConfig, new Error('CAT reply timed out'))).toBe(APRS_KISS_STILL_ON_HINT);
    expect(aprsKissOnHandshakeSupplement(monitorConfig, new Error('CAT reply timed out'))).toBeUndefined();
    expect(aprsKissOnHandshakeSupplement(kissConfig, new Error('Radio rejected ID'))).toBeUndefined();
  });

  it('appends the kiss hint to write failure summaries when config is kiss-only', () => {
    const kissConfig = {
      capabilities: { aprsReceive: true },
      aprs: {
        mode: 'kiss',
        baudRate: 9600,
        baudRates: [9600],
        host: {
          entry: 'manual',
          kissExit: [0xc0, 0xff, 0xc0],
          enter: [],
          flowControl: 'none',
          setup: ['KISS on at radio.'],
          recovery: ['Disconnect exits KISS.'],
        },
      },
    };
    const summary = appendAprsKissHandshakeSupplement(
      'Failed to write radio',
      kissConfig,
      new Error('Timeout waiting for response'),
    );
    expect(summary).toContain(APRS_KISS_STILL_ON_HINT);
    expect(summary.startsWith('Failed to write radio')).toBe(true);
  });
});
