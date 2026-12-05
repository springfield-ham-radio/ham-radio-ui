import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  APRS_HOST_FLOW_STORAGE_KEY,
  aprsFlowControlNote,
  aprsTncFlowControl,
  clearAprsHostFlowPreference,
  type AprsHostFlowStorage,
} from '~/utils/aprs-host-flow';

function memoryStorage(initial?: string): AprsHostFlowStorage & { raw: () => string | null } {
  let text = initial ?? null;

  return {
    getItem() {
      return text;
    },
    setItem(_key, value) {
      text = value;
    },
    removeItem() {
      text = null;
    },
    raw() {
      return text;
    },
  };
}

describe('TNC flow control from the radio module', () => {
  it('uses the declared value for Host and Monitor only and ignores a saved menu choice', () => {
    const storage = memoryStorage('{"d710":"software"}');
    clearAprsHostFlowPreference(storage);
    expect(storage.getItem(APRS_HOST_FLOW_STORAGE_KEY)).toBeNull();

    expect(aprsTncFlowControl({ declared: 'hardware', mode: 'host', d710Family: true })).toBe('hardware');
    expect(aprsTncFlowControl({ declared: 'hardware', mode: 'passive', d710Family: true })).toBe('hardware');
    expect(aprsTncFlowControl({ declared: 'none', mode: 'host', d710Family: true })).toBe('none');
    expect(aprsTncFlowControl({ declared: 'software', mode: 'passive', d710Family: false })).toBe('software');
  });

  it('opens an older TM-D710 host session with hardware and leaves other modules on the previous defaults', () => {
    expect(aprsTncFlowControl({ declared: undefined, mode: 'host', d710Family: true })).toBe('hardware');
    expect(aprsTncFlowControl({ declared: undefined, mode: 'passive', d710Family: true })).toBe('none');
    expect(aprsTncFlowControl({ declared: undefined, mode: 'host', d710Family: false })).toBe('software');
    expect(aprsTncFlowControl({ declared: undefined, mode: 'passive', d710Family: false })).toBe('none');
    expect(aprsFlowControlNote('hardware')).toBe('Flow control is hardware (RTS/CTS).');
    expect(aprsFlowControlNote('software')).toBe('Flow control is software (XON/XOFF).');
    expect(aprsFlowControlNote('none')).toBe('Flow control is off.');
  });

  it('wires both tabs through the shared bar and does not keep a flow-control menu', () => {
    const packet = readFileSync(new URL('../../app/components/RadioPacket.vue', import.meta.url), 'utf8');
    const aprs = readFileSync(new URL('../../app/components/RadioAprs.vue', import.meta.url), 'utf8');
    const bar = readFileSync(new URL('../../app/components/AprsConnectionBar.vue', import.meta.url), 'utf8');
    expect(packet).toContain('host.watchCard(props.cardId)');
    expect(packet).toContain('<AprsConnectionBar');
    expect(aprs).toContain('<AprsConnectionBar');
    expect(aprs).not.toContain('label="Flow control"');
    expect(packet).not.toContain('label="Flow control"');
    expect(bar).not.toContain('label="Flow control"');
    expect(bar).toContain('clearAprsHostFlowPreference');
    expect(bar).toContain('tncFlow(selectedMode.value)');
    expect(bar).toContain('aprsFlowControlNote(effectiveFlow.value)');
    expect(bar).not.toContain('defaultFlow');
    expect(bar).not.toContain('readAprsHostFlow');
    expect(bar).not.toContain('writeAprsHostFlow');
    expect(aprs).not.toContain('writeAprsHostFlow');
    expect(aprs).toContain('<AprsBeacon');
    expect(aprs).not.toContain('Beacon now');
    expect(bar).toContain('aprsStatusBadge');
    expect(bar).toContain('aprsMonitorSilenceHint');
    expect(bar).toContain('aprsConnectionStatusLine');
    expect(bar).toContain('aprsConnectionStatusHelp');
    expect(bar).toContain('hasReceivedAprsText');
    expect(bar).toContain('RadioTabHeader');
    expect(bar).toContain('aprsConnectionHeaderHelp');
    expect(bar).toContain('aprsHostAprsModeHint');
    expect(bar).toContain('aprsRadioTabHeaderBadge');
    expect(aprs).toContain('v-model:tab="activeTab"');
    expect(packet).toContain('v-model:tab="pane"');
    expect(aprs).toContain('class="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3"');
    expect(aprs).toContain('useScrolledShadow(contentPane)');
    expect(packet).toContain('class="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3"');
    expect(packet).toContain('useScrolledShadow(contentPane)');
    expect(bar).toContain('Edit in Preferences');
    const session = readFileSync(new URL('../../app/utils/aprs-host-session.ts', import.meta.url), 'utf8');
    expect(session).toContain('KISS exit.');
    expect(session).toContain('aprsHostShouldExitKiss');
    expect(bar).toContain('nextAprsMonitorQuiet');
    expect(bar).toContain('label="Connect"');
    expect(bar).toContain('label="Monitor only"');
    expect(bar).toContain('v-if="modeMenuVisible"');
    expect(bar).toContain('@update:model-value="onMonitorOnly"');
    expect(bar).toContain('v-if="!connection.open"');
    expect(bar).not.toContain('UDropdownMenu');
    expect(bar).not.toContain('i-lucide-chevron-down');
    expect(bar).not.toContain('aprsConnectLabel');
    expect(bar).not.toContain('i-lucide-cable');
    expect(bar).not.toContain('write_binary');
  });

  it('guards APRS Messages send on My callsign and focuses the header field', () => {
    const aprs = readFileSync(new URL('../../app/components/RadioAprs.vue', import.meta.url), 'utf8');
    const messages = readFileSync(new URL('../../app/components/AprsMessages.vue', import.meta.url), 'utf8');
    expect(aprs).toContain('callsignError(mine.value)');
    expect(messages).toContain('aprsOwnCallsignBlock');
    expect(messages).toContain("'focus-mine'");
    expect(aprs).toContain('@focus-mine="focusMineCallsign"');
    expect(aprs).toContain('inputRef?.focus()');
    expect(aprs).not.toContain('querySelector');
    expect(messages).toContain('!!sendBlocked');
    expect(messages).toContain('useId()');
    expect(messages).toContain('aprs-send-mine-${');
  });
});
