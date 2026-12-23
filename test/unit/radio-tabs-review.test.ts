// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  aprsMessageSendShortcut,
  aprsMessageSendShortcutLabel,
} from '~/utils/aprs-message-shortcut';
import { aprsStationSearchShortcutLabel } from '~/utils/aprs-search-shortcut';
import {
  APRS_MAP_MARKER_SHAPES,
  aprsMapMarkerImage,
  aprsMapMarkerShapeForType,
  aprsMapMarkerShapeLayout,
} from '~/utils/aprs-map';
import { aprsLastBeaconLabel } from '~/composables/useAprsBeaconActions';
import { aprsHopsLabel, radioStatusPillGlyph } from '~/utils/radio-status-pill';
import { filterPacketRows, type PacketMonitorRow } from '~/utils/packet-monitor';
import { packetMonitorChipMatches } from '~/utils/packet-monitor-ui';
import { packetHexDumpCopyText, packetHexDumpLines } from '~/utils/packet-hex-dump';

function source(path: string): string {
  return readFileSync(resolve(process.cwd(), 'app', path), 'utf8');
}

const row: PacketMonitorRow = {
  id: 1,
  at: 0,
  dir: 'rx',
  source: 'N0CALL',
  destination: 'W1AW-1',
  path: '',
  control: 'UI',
  ns: '',
  nr: '',
  pf: '',
  cr: '',
  pid: 'f0',
  text: 'hello',
  hex: '',
  frameBytes: new Uint8Array(),
  group: 'U',
};

describe('radio status pills', () => {
  it('draws one shape glyph per kind', () => {
    expect(radioStatusPillGlyph('cat-active')).toBe('●');
    expect(radioStatusPillGlyph('ctrl')).toBe('▲');
    expect(radioStatusPillGlyph('rx-only')).toBe('○');
    expect(radioStatusPillGlyph('direct')).toBe('◎');
    expect(radioStatusPillGlyph('hops')).toBe('↪');
    expect(radioStatusPillGlyph('stale')).toBe('◷');
    expect(radioStatusPillGlyph('warning')).toBe('⚠');
    expect(radioStatusPillGlyph('tx')).toBe('↑');
    expect(radioStatusPillGlyph('rx')).toBe('↓');
    expect(aprsHopsLabel(1)).toBe('1 hop');
    expect(aprsHopsLabel(2)).toBe('2 hops');
  });

  it('never repeats the glyph inside a pill label', () => {
    const files = [
      'components/CatVfoCard.vue',
      'components/RadioCat.vue',
      'components/RadioAprs.vue',
      'components/AprsStationInspector.vue',
      'components/AprsMessages.vue',
      'components/RadioPacket.vue',
    ];
    const pillLabel = /<RadioStatusPill[^>]*?label="([^"]*)"/gs;

    for (const file of files) {
      for (const match of source(file).matchAll(pillLabel)) {
        expect(match[1], file).not.toMatch(/[●◎↪◷↑↓▲○⚠◉]/u);
      }
    }
  });
});

describe('shared radio chrome', () => {
  it('applies the 42px sub-bar only to the radio-subbar variant', () => {
    const toolbar = source('components/ContentToolbar.vue');

    expect(toolbar).toContain("variant === 'radio-subbar' ? 'v4-radio-subbar' : ''");
    expect(toolbar).not.toMatch(/class="relative z-10 shrink-0 v4-radio-subbar"/);
  });

  it('keeps APRS and Packet panes visible while offline', () => {
    const aprs = source('components/RadioAprs.vue');
    const packet = source('components/RadioPacket.vue');

    expect(aprs).not.toContain('aprsCard?.sessionOpen"');
    expect(aprs).toContain('offlineConnectVisible');
    expect(aprs).toContain(':port-label="aprsCard.portLabel"');
    expect(packet).toContain(':port-label="aprsCard.portLabel"');
    expect(source('components/RadioCat.vue')).toContain(':port-label="savedPortLabel"');
  });

  it('closes every inspector element with a matching tag', () => {
    expect(source('components/AprsStationInspector.vue')).not.toContain('</motion.div>');
  });

  it('guards clipboard writes', () => {
    for (const file of ['components/AprsStationInspector.vue', 'components/PacketFrameInspector.vue', 'components/RadioPacket.vue']) {
      expect(source(file), file).toMatch(/try \{\s*await navigator\.clipboard\.writeText/);
    }
  });
});

describe('APRS shortcuts', () => {
  it('sends on ⌘/Ctrl+Enter only from the composer handler', () => {
    const send = new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true });
    const prevent = vi.spyOn(send, 'preventDefault');

    expect(aprsMessageSendShortcut(send)).toBe(true);
    expect(prevent).toHaveBeenCalled();
    expect(aprsMessageSendShortcut(new KeyboardEvent('keydown', { key: 'Enter' }))).toBe(false);
    expect(source('components/AprsMessages.vue')).not.toContain("addEventListener('keydown'");
    expect(source('components/AprsMessages.vue')).toContain('@keydown="onComposerKeydown"');
  });

  it('labels shortcuts for the host platform', () => {
    expect(aprsMessageSendShortcutLabel(true)).toBe('⌘↩ send');
    expect(aprsMessageSendShortcutLabel(false)).toBe('Ctrl+Enter send');
    expect(aprsStationSearchShortcutLabel(true)).toBe('⌘F');
    expect(aprsStationSearchShortcutLabel(false)).toBe('Ctrl+F');
  });

  it('formats the last beacon age from a reactive clock', () => {
    expect(aprsLastBeaconLabel(undefined, 0)).toBeUndefined();
    expect(aprsLastBeaconLabel(1_000, 20_000)).toBe('Last 19s ago');
    expect(aprsLastBeaconLabel(0, 5 * 60_000)).toBe('Last 5m ago');
  });
});

describe('APRS map marker shapes', () => {
  it('maps heard status to a distinct bitmap per shape', () => {
    expect(aprsMapMarkerShapeForType('mobile')).toBe('aprs-type-mobile');
    expect(aprsMapMarkerShapeForType('digi')).toBe('aprs-type-digi');
    expect(aprsMapMarkerShapeForType('other')).toBe('aprs-type-other');
    expect(aprsMapMarkerShapeForType('own')).toBe('aprs-shape-own');

    const typeShapes = APRS_MAP_MARKER_SHAPES.filter((shape) => shape !== 'aprs-shape-own');
    const bitmaps = typeShapes.map((shape) => aprsMapMarkerImage(shape, 24));

    for (const image of bitmaps) {
      expect(image.data).toHaveLength(24 * 24 * 4);
    }

    expect(new Set(bitmaps.map((image) => image.data.join(','))).size).toBe(typeShapes.length);
    expect(aprsMapMarkerShapeLayout()['icon-image']).toEqual(['get', 'markerIcon']);
  });

  it('re-adds marker images before layers on every style load', () => {
    const map = source('components/AprsMap.vue');

    expect(map).toMatch(/function setData\(instance: MapLibreMap\): void \{\s*ensureMarkerImages\(instance\);/);
    expect(map).toContain('ensureAprsMapMarkerImages(instance)');
    expect(map).not.toContain("'circle-opacity': 0.35");
  });
});

describe('packet monitor review fixes', () => {
  it('filters chips through one matcher', () => {
    const iFrame = { ...row, id: 2, control: 'I', group: 'I' as const };
    const sabm = { ...row, id: 3, control: 'SABM', group: 'U' as const };

    expect(packetMonitorChipMatches(row, 'UI')).toBe(true);
    expect(packetMonitorChipMatches(sabm, 'UI')).toBe(false);
    expect(packetMonitorChipMatches(sabm, 'U')).toBe(true);
    expect(filterPacketRows([row, iFrame, sabm], '', 'all', 'I').map((entry) => entry.id)).toEqual([2]);
  });

  it('copies a 16-byte hex dump with offsets and ASCII', () => {
    const bytes = Uint8Array.from([...'Hello, packet radio!'].map((character) => character.charCodeAt(0)));
    const text = packetHexDumpCopyText(packetHexDumpLines(bytes));
    const [first, second] = text.split('\n');

    expect(first).toMatch(/^0000 {2}48 65 6C 6C 6F 2C 20 70 61 63 6B 65 74 20 72 61 {2}Hello, packet ra$/);
    expect(second?.startsWith('0010  64 69 6F 21')).toBe(true);
    expect(second?.endsWith('dio!')).toBe(true);
  });
});
