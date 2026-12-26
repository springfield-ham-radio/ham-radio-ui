import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeAprsMonitorLine } from '../../app/utils/aprs-decode.ts';
import { APRS_MAP_EXAMPLE_TEXT } from '../../app/utils/aprs-map-example.ts';
import {
  APRS_OWN_BEACON_RING_COLOR,
  aprsMapBounds,
  aprsMapCaption,
  aprsMapHelpText,
  aprsMapClickResult,
  aprsMapDetailsCall,
  aprsMapDismissSelection,
  aprsMapSelectedCallAfterListChange,
  aprsMapFeatures,
  aprsMapOwnBeaconFeature,
  aprsMapPopupLines,
  aprsMapUnlocatedCount,
  APRS_MAP_MARKER_HALO_WIDTH,
  APRS_MAP_MARKER_SELECTED_HALO_WIDTH,
  APRS_MAP_TYPE_MARKER_SHAPES,
  aprsMapMarkerOutlineColor,
  aprsMapMarkerShapeForType,
  aprsMapMarkerSdfImage,
  aprsMapLabelPillImage,
  aprsOwnBeaconAmberRingPaint,
  aprsOwnBeaconFillPaint,
  aprsOwnBeaconThemeOutlinePaint,
  aprsStationMarkerSymbolPaint,
  aprsStationLabelLayout,
  aprsStationLabelPaint,
  aprsStationStalePaintOpacity,
  aprsStationSelectedHaloPaint,
  isPlottableAprsPosition,
  resolveAprsMapOwnBeaconPosition,
} from '../../app/utils/aprs-map.ts';
import { tooltip } from '../../app/utils/time-format.ts';
import { defaultSavedRadioAprsBeacon } from '../../app/utils/aprs-beacon.ts';
import {
  HOME_STATION_ID,
  defaultStationAntennaStore,
  replaceStationInStore,
  updateRadioStation,
} from '../../app/utils/antenna-station.ts';
import { createAprsFoldState, foldAprsLine, type AprsStation } from '../../app/utils/aprs-stations.ts';
import {
  APRS_STATION_DIGI_MARKER_COLOR,
  APRS_STATION_DIRECT_MARKER_COLOR,
  APRS_STATION_STALE_OPACITY,
} from '../../app/utils/aprs-heard.ts';

const mapTimeDisplay = { zone: 'local' as const, clock: '24h' as const };
const mapTimeZone = 'America/Chicago';

function stationsFrom(text: string): AprsStation[] {
  const state = createAprsFoldState();
  const receivedAt = '2026-11-07T18:00:00.000Z';

  for (const line of text.split('\n')) {
    foldAprsLine(state, line, decodeAprsMonitorLine(line), receivedAt);
  }

  return state.stations;
}

function homeAntennaStore() {
  let store = defaultStationAntennaStore();
  const home = store.stations.find((entry) => entry.id === HOME_STATION_ID);

  if (!home) {
    throw new Error('home');
  }

  return replaceStationInStore(
    store,
    updateRadioStation(home, {
      nickname: 'Home',
      latitude: 30.5187,
      longitude: -97.879,
      locationSource: 'coordinates',
    }),
  );
}

describe('APRS map caption', () => {
  it('keeps only the station count on the map row', () => {
    expect(
      aprsMapCaption({
        plottedCount: 3,
        heardPlottedCount: 3,
        hasOwnBeacon: false,
        unlocatedCount: 0,
      }),
    ).toBe('Showing 3 of 3 on the map');
  });

  it('includes unlocated count in the caption line', () => {
    expect(
      aprsMapCaption({
        plottedCount: 2,
        heardPlottedCount: 1,
        hasOwnBeacon: true,
        unlocatedCount: 1,
      }),
    ).toBe('Showing 2 of 2 on the map · 1 without a position');
  });

  it('moves session and legend notes into map help text', () => {
    const input = {
      plottedCount: 1,
      heardPlottedCount: 0,
      hasOwnBeacon: true,
      unlocatedCount: 0,
    };

    expect(aprsMapCaption(input)).toBe('Showing 1 of 1 on the map');
    const retention = { expireEnabled: true, expireDays: 15 };

    expect(aprsMapHelpText(input, retention)).toContain('saved from earlier sessions');
    expect(aprsMapHelpText(input, retention)).toContain('15 days unheard');
    expect(aprsMapHelpText({ ...input, plottedCount: 1 }, { expireEnabled: true, expireDays: 1 })).toContain('1 day unheard');
    expect(aprsMapHelpText(input, retention)).toContain('does not export its stored station list');
    expect(aprsMapHelpText(input, retention)).toContain('digipeater that repeats without marking the path');

    const heardOnly = aprsMapHelpText({
      plottedCount: 3,
      heardPlottedCount: 3,
      hasOwnBeacon: false,
      unlocatedCount: 0,
    }, retention);
    expect(heardOnly).toContain('Includes stations saved from earlier sessions');

    const mixed = aprsMapHelpText({
      plottedCount: 2,
      heardPlottedCount: 1,
      hasOwnBeacon: true,
      unlocatedCount: 1,
    }, retention);
    expect(mixed).toContain('Includes this radio’s beacon');

    expect(aprsMapHelpText({
      plottedCount: 3,
      heardPlottedCount: 3,
      hasOwnBeacon: false,
      unlocatedCount: 0,
    }, { expireEnabled: false, expireDays: 15 })).toContain('never removed automatically');
  });
});

describe('APRS map selection dismiss', () => {
  it('clears selectedCall and detailsCall on dismiss', () => {
    expect(aprsMapDismissSelection('K5KTF-4')).toEqual({
      selectedCall: undefined,
      detailsCall: undefined,
    });
  });

  it('keeps no selection without auto-picking the first row', () => {
    expect(aprsMapSelectedCallAfterListChange(undefined, ['K5KTF-4', 'W5XYZ'])).toBeUndefined();
  });

  it('retains an explicit selection while it stays in the list', () => {
    expect(aprsMapSelectedCallAfterListChange('K5KTF-4', ['K5KTF-4', 'W5XYZ'])).toBe('K5KTF-4');
  });

  it('moves selection when the callsign leaves the filtered list', () => {
    expect(aprsMapSelectedCallAfterListChange('N0CALL', ['W5XYZ'])).toBeUndefined();
  });
});

describe('APRS map click result', () => {
  it('selects a heard callsign when present', () => {
    expect(aprsMapClickResult({ heardCallsign: 'N0CALL', ownBeaconHit: false })).toEqual({
      kind: 'select',
      callsign: 'N0CALL',
    });
  });

  it('ignores an own-beacon hit when a heard station is underneath', () => {
    expect(aprsMapClickResult({ heardCallsign: 'W5XYZ', ownBeaconHit: true })).toEqual({
      kind: 'select',
      callsign: 'W5XYZ',
    });
  });

  it('does not dismiss when only the own beacon was hit', () => {
    expect(aprsMapClickResult({ heardCallsign: undefined, ownBeaconHit: true })).toEqual({ kind: 'own-beacon' });
  });

  it('dismisses on empty map', () => {
    expect(aprsMapClickResult({ heardCallsign: undefined, ownBeaconHit: false })).toEqual({ kind: 'dismiss' });
  });
});

describe('APRS map own beacon', () => {
  it('builds a distinct own-beacon feature labeled with My callsign', () => {
    const position = resolveAprsMapOwnBeaconPosition('kf5ufj-1', undefined, homeAntennaStore());

    expect(position).toMatchObject({
      callsign: 'KF5UFJ-1',
      latitude: 30.5187,
      longitude: -97.879,
    });
    expect(position?.label).toContain('30°');

    const feature = aprsMapOwnBeaconFeature(position);

    expect(feature?.properties.callsign).toBe('KF5UFJ-1');
    expect(feature?.geometry.coordinates).toEqual([-97.879, 30.5187]);
    expect(aprsMapFeatures([], 'KF5UFJ-1').features.some((entry) => entry.properties.callsign === 'KF5UFJ-1')).toBe(
      false,
    );
  });

  it('prefers saved aprsBeacon over station prefill', () => {
    const stored = {
      ...defaultSavedRadioAprsBeacon(),
      latitude: 31.1,
      longitude: -96.2,
    };
    const position = resolveAprsMapOwnBeaconPosition('KF5UFJ-1', stored, homeAntennaStore());

    expect(position?.latitude).toBe(31.1);
    expect(position?.longitude).toBe(-96.2);
  });

  it('omits the map pin when station mode has no resolvable location', () => {
    const stored = {
      ...defaultSavedRadioAprsBeacon(),
      locationSource: 'station' as const,
      latitude: 45.5,
      longitude: -122.6,
    };
    const position = resolveAprsMapOwnBeaconPosition(
      'KF5UFJ-1',
      stored,
      defaultStationAntennaStore(),
      'station-missing',
    );

    expect(position).toBeUndefined();
  });

  it('follows a linked station for station-location beacons', () => {
    const stored = {
      ...defaultSavedRadioAprsBeacon(),
      locationSource: 'station' as const,
      latitude: 1,
      longitude: 1,
    };
    const position = resolveAprsMapOwnBeaconPosition('KF5UFJ-1', stored, homeAntennaStore(), HOME_STATION_ID);

    expect(position?.latitude).toBeCloseTo(30.5187, 4);
    expect(position?.longitude).toBeCloseTo(-97.879, 4);
  });

  it('extends fit bounds with the own-beacon point', () => {
    const stationMap = aprsMapFeatures(stationsFrom(`${APRS_MAP_EXAMPLE_TEXT}\n`));
    const withOwn = aprsMapBounds(stationMap, { latitude: 45.5, longitude: -122.6 });
    const withoutOwn = aprsMapBounds(stationMap);

    expect(withOwn?.maxLatitude).toBeGreaterThan(withoutOwn?.maxLatitude ?? 0);
    expect(aprsMapBounds({ type: 'FeatureCollection', features: [] }, { latitude: 30, longitude: -97 })).toEqual({
      minLongitude: -97,
      minLatitude: 30,
      maxLongitude: -97,
      maxLatitude: 30,
    });
  });

  it('layers own-beacon fill, amber ring, and theme outline', () => {
    expect(aprsOwnBeaconFillPaint()['circle-color']).toBeDefined();
    expect(aprsOwnBeaconFillPaint()['circle-stroke-width']).toBe(0);
    expect(aprsOwnBeaconAmberRingPaint()['circle-stroke-color']).toBe(APRS_OWN_BEACON_RING_COLOR);
    expect(aprsOwnBeaconThemeOutlinePaint('#1f2937')['circle-stroke-color']).toBe('#1f2937');
    // Strokes are drawn outside the radius: the amber ring starts at the core edge, the theme outline at the amber edge.
    const core = aprsOwnBeaconFillPaint()['circle-radius'] as number;
    const amber = aprsOwnBeaconAmberRingPaint();
    const outline = aprsOwnBeaconThemeOutlinePaint('#ffffff');

    expect(amber['circle-radius']).toBe(core);
    expect(outline['circle-radius']).toBe(core + (amber['circle-stroke-width'] as number));
    expect(outline['circle-stroke-width']).toBeGreaterThanOrEqual(1.5);
    expect(outline['circle-stroke-width']).toBeLessThanOrEqual(2);
  });
});

describe('APRS map marker outline and shapes', () => {
  it('picks the theme stroke color from basemap brightness', () => {
    expect(aprsMapMarkerOutlineColor(true)).toBe('#ffffff');
    expect(aprsMapMarkerOutlineColor(false)).toBe('#1f2937');
  });

  it('maps each station type to the same marker id as map-marker-shapes', () => {
    expect(aprsMapMarkerShapeForType('mobile')).toBe('aprs-type-mobile');
    expect(aprsMapMarkerShapeForType('fixed')).toBe('aprs-type-fixed');
    expect(aprsMapMarkerShapeForType('wx')).toBe('aprs-type-wx');
    expect(aprsMapMarkerShapeForType('digi')).toBe('aprs-type-digi');
    expect(aprsMapMarkerShapeForType('igate')).toBe('aprs-type-igate');
    expect(aprsMapMarkerShapeForType('other')).toBe('aprs-type-other');
  });

  it('builds a filled alpha mask per type for SDF registration', () => {
    for (const shape of [
      'aprs-type-mobile',
      'aprs-type-fixed',
      'aprs-type-wx',
      'aprs-type-digi',
      'aprs-type-igate',
      'aprs-type-other',
    ] as const) {
      const { data, width } = aprsMapMarkerSdfImage(shape, 64);
      expect(width).toBe(64);
      expect(data).toHaveLength(64 * 64 * 4);
      expect(data.some((_, index) => index % 4 === 3 && data[index]! > 0)).toBe(true);
    }
  });

  it('pads silhouettes so the theme halo is not clipped at the bitmap edge', () => {
    const size = 64;

    for (const shape of APRS_MAP_TYPE_MARKER_SHAPES) {
      const { data } = aprsMapMarkerSdfImage(shape, size);
      const edgeAlpha: number[] = [];

      for (let index = 0; index < size; index += 1) {
        for (const [x, y] of [[index, 0], [index, size - 1], [0, index], [size - 1, index]] as const) {
          edgeAlpha.push(data[(y * size + x) * 4 + 3]!);
        }
      }

      // MapLibre draws a halo of width w where the SDF alpha is at least (6 - w) / 8.
      expect(Math.max(...edgeAlpha)).toBeLessThan(255 * ((6 - APRS_MAP_MARKER_SELECTED_HALO_WIDTH) / 8));
    }
  });

  it('rings only the selected station in #c2410c behind its theme-outlined marker', () => {
    const halo = aprsStationSelectedHaloPaint();
    const selected = ['==', ['get', 'selected'], 1];

    expect(halo['circle-color']).toBe('#c2410c');
    expect(halo['circle-stroke-color']).toBe('#c2410c');
    expect(halo['circle-stroke-opacity']).toEqual(['case', selected, 1, 0]);
    expect(halo['circle-opacity']).toEqual(['case', selected, 0.3, 0]);
    expect(aprsStationMarkerSymbolPaint('#1f2937')['icon-halo-color']).toBe('#1f2937');
  });

  it('draws a 1.5–2 px theme halo at 1x on pixelRatio 2 bitmaps', () => {
    const paint = aprsStationMarkerSymbolPaint('#ffffff');

    expect(paint['icon-halo-width']).toEqual([
      'case',
      ['==', ['get', 'selected'], 1],
      APRS_MAP_MARKER_SELECTED_HALO_WIDTH,
      APRS_MAP_MARKER_HALO_WIDTH,
    ]);
    expect(APRS_MAP_MARKER_HALO_WIDTH / 2).toBeGreaterThanOrEqual(1.5);
    expect(APRS_MAP_MARKER_SELECTED_HALO_WIDTH / 2).toBeLessThanOrEqual(2);
    expect(paint['icon-halo-blur']).toBe(0);
  });
});

describe('APRS map points', () => {
  it('plots only stations with their own finite position', () => {
    const stations = stationsFrom(`${APRS_MAP_EXAMPLE_TEXT}\n`);
    const map = aprsMapFeatures(stations, 'K5KTF-4');

    expect(map.features.map((feature) => feature.properties.callsign).sort()).toEqual(['K5KTF-4', 'N5DIGI', 'W5XYZ']);
    expect(aprsMapUnlocatedCount(stations)).toBe(2);
    const k5ktf = map.features.find((feature) => feature.properties.callsign === 'K5KTF-4');

    expect(k5ktf?.properties).toMatchObject({ selected: 1, label: 'K5KTF-4' });
    expect(k5ktf?.geometry.coordinates[0]).toBeCloseTo(-(97 + 52.74 / 60), 5);
    expect(k5ktf?.geometry.coordinates[1]).toBeCloseTo(30 + 31.12 / 60, 5);
    expect(k5ktf?.properties.heard).toBe('direct');
    expect(isPlottableAprsPosition({ latitude: 91, longitude: 0 })).toBe(false);
    expect(isPlottableAprsPosition({ latitude: Number.NaN, longitude: 0 })).toBe(false);
  });

  it('moves one station without adding a second marker', () => {
    const state = createAprsFoldState();
    const first = 'N0CALL>APRS:!4903.50N/07201.75W-Start';
    const moved = 'N0CALL>APRS:!4904.00N/07202.00W-Moved';
    foldAprsLine(state, first, decodeAprsMonitorLine(first), '2026-11-07T18:00:00.000Z');
    foldAprsLine(state, moved, decodeAprsMonitorLine(moved), '2026-11-07T18:01:00.000Z');

    const map = aprsMapFeatures(state.stations);

    expect(map.features).toHaveLength(1);
    expect(map.features[0]?.geometry.coordinates[1]).toBeCloseTo(49 + 4 / 60, 5);
    expect(map.features[0]?.properties.label).toBe('N0CALL');
    expect(aprsMapBounds(map)?.minLatitude).toBeCloseTo(49 + 4 / 60, 5);
  });

  it('plots object entries and not sender rows without position', () => {
    const objectEntry: AprsStation = {
      callsign: 'N0CALL>OBJECT',
      packetCount: 1,
      lastHeardAt: '2026-11-07T18:00:00.000Z',
      object: { kind: 'object', name: 'OBJECT', sender: 'N0CALL' },
      position: {
        value: { latitude: 30, longitude: -97, label: '30° 00.00′ N 97° 00.00′ W', symbolTable: '/', symbolCode: '/' },
        heardAt: '2026-11-07T18:00:00.000Z',
      },
      lastPacket: decodeAprsMonitorLine('not a packet'),
    };

    expect(aprsMapFeatures([objectEntry]).features).toHaveLength(1);
    expect(aprsMapFeatures([objectEntry]).features[0]?.properties.label).toBe('OBJECT');
    expect(aprsMapFeatures([objectEntry]).features[0]?.properties.markerIcon).toBe('aprs-type-object');

    const senderOnly: AprsStation = {
      callsign: 'N0CALL',
      packetCount: 1,
      lastHeardAt: '2026-11-07T18:00:00.000Z',
      lastPacket: decodeAprsMonitorLine('not a packet'),
    };

    expect(aprsMapFeatures([senderOnly]).features).toEqual([]);
    expect(aprsMapBounds(aprsMapFeatures([]))).toBeUndefined();
    const popupLines = aprsMapPopupLines(senderOnly, mapTimeDisplay, Date.now(), mapTimeZone);

    expect(popupLines).toEqual([
      { text: 'N0CALL' },
      {
        text: 'Last heard 2026-11-07 12:00:00 CST',
        title: tooltip('2026-11-07T18:00:00.000Z', mapTimeDisplay, { timeZone: mapTimeZone }),
      },
    ]);
    expect(popupLines.map((line) => line.text).join(' ')).not.toContain('97');
  });

  it('includes a comment in the selection text only when it was decoded', () => {
    const stations = stationsFrom('K5KTF-4>APRS:!3031.12N/09752.74W-K5KTF TX/RX-iGate\n');
    const station = stations[0];

    expect(station).toBeDefined();
    const heardPopup = aprsMapPopupLines(station!, mapTimeDisplay, Date.parse('2026-11-07T18:00:00.000Z'), mapTimeZone);

    expect(heardPopup.slice(0, 4)).toEqual([
      { text: 'K5KTF-4' },
      { text: '30° 31.12′ N 97° 52.74′ W' },
      { text: 'Heard Direct' },
      {
        text: 'Last heard 2026-11-07 12:00:00 CST',
        title: tooltip('2026-11-07T18:00:00.000Z', mapTimeDisplay, { timeZone: mapTimeZone }),
      },
    ]);
    expect(heardPopup.some((line) => line.text === 'K5KTF TX/RX-iGate')).toBe(true);
  });

  it('paints direct and digipeated heard-path fills on type silhouettes', () => {
    const paint = aprsStationMarkerSymbolPaint('#1f2937');

    expect(paint['icon-color']).toContain(APRS_STATION_DIRECT_MARKER_COLOR);
    expect(paint['icon-color']).toContain(APRS_STATION_DIGI_MARKER_COLOR);
    expect(paint['icon-halo-color']).toBe('#1f2937');
  });

  it('fades stale markers and labels unless selected', () => {
    const staleOpacity = aprsStationStalePaintOpacity();
    const paint = aprsStationMarkerSymbolPaint('#ffffff');
    const labelPaint = aprsStationLabelPaint();

    expect(staleOpacity).toEqual(['case', ['==', ['get', 'selected'], 1], 1, ['==', ['get', 'stale'], 1], APRS_STATION_STALE_OPACITY, 1]);
    expect(paint['icon-opacity']).toEqual(staleOpacity);
    expect(labelPaint['text-opacity']).toEqual(staleOpacity);
  });

  it('sets the stale property from lastHeardAt', () => {
    const state = createAprsFoldState();
    const line = 'N0CALL>APRS:!4903.50N/07201.75W-';
    const now = Date.parse('2026-06-15T12:00:00.000Z');

    foldAprsLine(state, line, decodeAprsMonitorLine(line), '2026-06-14T11:00:00.000Z');

    const stale = aprsMapFeatures(state.stations, undefined, now).features[0];

    expect(stale?.properties.stale).toBe(1);

    foldAprsLine(state, 'fresh', decodeAprsMonitorLine(line), '2026-06-15T11:30:00.000Z');

    const fresh = aprsMapFeatures(state.stations, undefined, now).features[0];

    expect(fresh?.properties.stale).toBe(0);
  });

  it('does not mark the own-beacon feature stale', () => {
    const feature = aprsMapOwnBeaconFeature({
      callsign: 'N0CALL',
      latitude: 49.05,
      longitude: -72.03,
      label: '49° 03.00′ N 72° 01.80′ W',
    });

    expect(feature?.properties.stale).toBe(0);
  });
});

const EXPECTED_LABEL_LAYOUT_SIZE = [
  'interpolate',
  ['linear'],
  ['zoom'],
  8,
  ['case', ['==', ['get', 'selected'], 1], 14, 12],
  12,
  ['case', ['==', ['get', 'selected'], 1], 16, 14],
  16,
  ['case', ['==', ['get', 'selected'], 1], 18, 16],
] as const;

const EXPECTED_LABEL_HALO_WIDTH = ['case', ['==', ['get', 'selected'], 1], 2, 1.75] as const;

describe('APRS map callsign labels', () => {
  it('marks operator-name labels with labelPill and plain labels with 0', () => {
    const stations = [
      {
        callsign: 'N0CALL',
        lastHeardAt: new Date().toISOString(),
        lastPacket: { raw: '', path: [] },
        position: { heardAt: new Date().toISOString(), value: { latitude: 30, longitude: -97, label: 'Austin', grid: 'EM12' } },
      },
    ] as import('../../app/utils/aprs-stations.ts').AprsStation[];

    const plain = aprsMapFeatures(stations).features[0];
    const named = aprsMapFeatures(stations, undefined, Date.now(), () => ({
      operatorName: 'Bryan',
      operatorKind: 'person',
    })).features[0];

    expect(plain?.properties.labelPill).toBe(0);
    expect(named?.properties.labelPill).toBe(1);
    expect(named?.properties.label).toBe('N0CALL · Bryan');
  });

  it('uses Noto Sans Bold and keeps callsign field layout', () => {
    const layout = aprsStationLabelLayout();

    expect(layout['text-font']).toEqual(['Noto Sans Bold']);
    expect(layout['text-field']).toEqual(['get', 'label']);
    expect(layout['text-anchor']).toBe('top');
  });

  it('zoom-interpolates text-size with a selected bump at each stop', () => {
    const size = aprsStationLabelLayout()['text-size'];

    expect(size).toEqual(EXPECTED_LABEL_LAYOUT_SIZE);

    const unselectedStops = [12, 14, 16];
    const selectedStops = [14, 16, 18];

    for (const [index, unselected] of unselectedStops.entries()) {
      expect(unselected).toBeGreaterThan(11);
      const selected = selectedStops[index];
      expect(selected! - unselected).toBe(2);
    }
  });

  it('offsets labels below the circle with room for halo and stroke', () => {
    const layout = aprsStationLabelLayout();
    const yOffsetEms = layout['text-offset']?.[1];

    expect(layout['text-offset']).toEqual([0, 1.4]);

    const cases = [
      { fontSize: 12, radius: 6, halo: 1.75, label: 'unselected at zoom ≤ 8' },
      { fontSize: 14, radius: 8, halo: 2, label: 'selected at zoom ≤ 8' },
    ] as const;

    for (const { fontSize, radius, halo } of cases) {
      const gapPx = yOffsetEms! * fontSize - halo - (radius + 2);
      expect(gapPx, `clearance for ${cases.find((c) => c.fontSize === fontSize)?.label}`).toBeGreaterThanOrEqual(4);
    }
  });

  it('paints near-white type on a solid slate halo without blur', () => {
    const paint = aprsStationLabelPaint();

    expect(paint['text-color']).toBe('#f8fafc');
    expect(paint['text-halo-color']).toBe('#0f172a');
    expect(paint['text-halo-blur']).toBe(0);
    expect(paint['text-halo-width']).toEqual(EXPECTED_LABEL_HALO_WIDTH);

    for (const width of [1.75, 2]) {
      expect(width).toBeGreaterThanOrEqual(1.5);
      expect(width).toBeLessThanOrEqual(2);
      expect(width).toBeLessThanOrEqual(12 / 4);
    }
  });
});

describe('APRS map details card state', () => {
  it('opens and switches on choose', () => {
    expect(aprsMapDetailsCall(undefined, { type: 'choose', callsign: 'N0CALL' })).toBe('N0CALL');
    expect(aprsMapDetailsCall('N0CALL', { type: 'choose', callsign: 'W5XYZ' })).toBe('W5XYZ');
  });

  it('re-chooses the same callsign for reopen after dismiss', () => {
    expect(aprsMapDetailsCall('N0CALL', { type: 'choose', callsign: 'N0CALL' })).toBe('N0CALL');
  });

  it('dismisses', () => {
    expect(aprsMapDetailsCall('N0CALL', { type: 'dismiss' })).toBeUndefined();
  });

  it('retains an open callsign while it stays in the list', () => {
    expect(
      aprsMapDetailsCall('K5KTF-4', { type: 'retain', callsigns: ['K5KTF-4', 'W5XYZ'] }),
    ).toBe('K5KTF-4');
  });

  it('clears when the open callsign is gone', () => {
    expect(aprsMapDetailsCall('N0CALL', { type: 'retain', callsigns: ['W5XYZ'] })).toBeUndefined();
  });

  it('does not open the first row through retain alone', () => {
    expect(aprsMapDetailsCall(undefined, { type: 'retain', callsigns: ['W5XYZ'] })).toBeUndefined();
  });

  it('retains detailsCall when the callsign stays in the list without a plottable position', () => {
    expect(aprsMapDetailsCall('N0MSG', { type: 'retain', callsigns: ['N0MSG', 'W5XYZ'] })).toBe('N0MSG');
  });
});

describe('APRS map click-only details wiring', () => {
  it('closes the Map page inspector on a background click that misses every marker layer', () => {
    const mapPage = readFileSync(new URL('../../app/pages/map.vue', import.meta.url), 'utf8');

    expect(mapPage).toContain('MAP_INSPECTOR_HIT_LAYER_IDS');
    expect(mapPage).toContain('APRS_MARKER_LAYER_ID');
    expect(mapPage).toContain('queryRenderedFeatures(event.point, { layers: hitLayers })');
    expect(mapPage).not.toContain('new Popup(');
  });

  it('uses detailsCall, dismiss, and no hover popup in AprsMap', () => {
    const aprsMap = readFileSync(new URL('../../app/components/AprsMap.vue', import.meta.url), 'utf8');

    expect(aprsMap).toContain('detailsCall');
    expect(aprsMap).toContain("emit('dismiss')");
    expect(aprsMap).toContain("event.key !== 'Escape'");
    expect(aprsMap).toContain('aprsMapClickResult');
    expect(aprsMap).toMatch(/function onMapClick[\s\S]*stopPropagation[\s\S]*emit\('select'/);
    expect(aprsMap).toContain('queryRenderedFeatures(event.point, {');
    expect(aprsMap).toContain('LABEL_PILL_ID');
    expect(aprsMap).toContain('OWN_OUTLINE_ID');
    expect(aprsMap).toContain('@style-load="onStyleLoad"');
    expect(aprsMap).toContain('aprsStationMarkerSymbolLayout');
    expect(aprsMap).toContain('suppressPopupCloseEmit');
    expect(aprsMap).toMatch(/function closePopup\(\)[\s\S]*suppressPopupCloseEmit = true[\s\S]*popup\.remove/);
    expect(aprsMap).toMatch(/popup\.on\('close'[\s\S]*if \(suppressPopupCloseEmit\)/);
    const closePopupSource = aprsMap.match(/function closePopup\(\)[\s\S]*?^}/m)?.[0] ?? '';
    expect(closePopupSource.length).toBeGreaterThan(0);
    expect(closePopupSource).not.toContain("emit('dismiss')");
    expect(aprsMap).toContain("removeEventListener('keydown', onWindowKeydown)");
    expect(aprsMap).toContain('instance.off(');
    expect(aprsMap).toContain('onPointerEnter');
    expect(aprsMap).toContain("instance.off('click', onMapClick)");
    expect(aprsMap).not.toContain('onLayerClick');
    expect(aprsMap).not.toContain('mousemove');
    expect(aprsMap).not.toMatch(/mouseenter[\s\S]*aprsMapPopupLines/);
    expect(aprsMap).toMatch(/if \(!station \|\| !feature/);
  });

  it('passes detailsCall and listens for dismiss in RadioAprs', () => {
    const radioAprs = readFileSync(new URL('../../app/components/RadioAprs.vue', import.meta.url), 'utf8');

    expect(radioAprs).toContain('aprsMapCaption');
    expect(radioAprs).toContain('aprsMapHelpText');
    expect(radioAprs).toContain('<HelpTooltip :text="mapHelp" />');
    expect(radioAprs).toContain(':own-beacon="ownMapBeacon"');
    expect(radioAprs).toContain(':details-call="detailsCall"');
    expect(radioAprs).toContain('@dismiss="dismissMapDetails"');
    expect(radioAprs).toContain('aprsMapDismissSelection');
    expect(radioAprs).toContain('selectionView');
    expect(radioAprs).toContain('aprsMapDetailsCall');
    expect(radioAprs).toMatch(/function dismissMapDetails\(\)[\s\S]*selectedCall\.value = next\.selectedCall/);
    expect(radioAprs).toMatch(/detailsCall\.value = aprsMapDetailsCall[\s\S]*type: 'retain'/);
    expect(radioAprs).toContain('filterAprsStations');
    expect(radioAprs).toContain('UiSegmented');
    expect(radioAprs).not.toContain('APRS_MAP_HEARD_LEGEND_FOOTNOTE');
    expect(radioAprs).toContain('aprsStaleBadgeVisible');
    expect(radioAprs).not.toContain('aprsHeardBadgeText');
    expect(radioAprs).toContain(':now-ms="aprsNowMs"');
  });

  it('keeps entry labels on the symbol layer', () => {
    const source = readFileSync(new URL('../../app/utils/aprs-map.ts', import.meta.url), 'utf8');

    expect(source).toContain("'text-field': ['get', 'label']");
  });

  it('syncs the details popup while the style is still settling', () => {
    const aprsMap = readFileSync(new URL('../../app/components/AprsMap.vue', import.meta.url), 'utf8');
    const popupWatchSource = aprsMap.match(/watch\(popupKey[\s\S]*?^watch\(/m)?.[0] ?? '';
    const detailsCallWatchSource =
      aprsMap.match(/watch\(\s*\n?\s*\(\) => props\.detailsCall[\s\S]*?^\);/m)?.[0] ?? '';

    expect(popupWatchSource.length).toBeGreaterThan(0);
    expect(detailsCallWatchSource.length).toBeGreaterThan(0);
    expect(popupWatchSource).toContain('syncPopupWhenDetailsChange(instance)');
    expect(detailsCallWatchSource).toContain('syncPopupWhenDetailsChange(instance)');
    expect(popupWatchSource).not.toContain('isStyleLoaded');
    expect(detailsCallWatchSource).not.toContain('isStyleLoaded');
  });

  it('keeps isStyleLoaded on the collection watcher only', () => {
    const aprsMap = readFileSync(new URL('../../app/components/AprsMap.vue', import.meta.url), 'utf8');
    const collectionWatchSource = aprsMap.match(/watch\(\[collection, ownCollection\][\s\S]*?^watch\(/m)?.[0] ?? '';

    expect(collectionWatchSource.length).toBeGreaterThan(0);
    expect(collectionWatchSource).toContain('isStyleLoaded');
    expect(collectionWatchSource).toContain('setData(instance)');
  });

  it('does not dismiss details when easeTo starts from focus', () => {
    const aprsMap = readFileSync(new URL('../../app/components/AprsMap.vue', import.meta.url), 'utf8');
    const onMoveStartSource = aprsMap.match(/function onMoveStart\([\s\S]*?^}/m)?.[0] ?? '';

    expect(onMoveStartSource.length).toBeGreaterThan(0);
    expect(onMoveStartSource).not.toContain("emit('dismiss')");
    expect(onMoveStartSource).toContain('originalEvent');
  });

  it('retries popup sync on idle when style is not loaded yet', () => {
    const aprsMap = readFileSync(new URL('../../app/components/AprsMap.vue', import.meta.url), 'utf8');
    const syncWhenDetailsSource =
      aprsMap.match(/function syncPopupWhenDetailsChange\([\s\S]*?^}/m)?.[0] ?? '';

    expect(syncWhenDetailsSource.length).toBeGreaterThan(0);
    expect(syncWhenDetailsSource).toContain("instance.once('idle', attempt)");
    expect(syncWhenDetailsSource).toContain('syncPopup(instance)');
  });
});

describe('aprsMapLabelPillImage', () => {
  it('draws border pixels at alpha 140 and fill at 235', () => {
    const { data } = aprsMapLabelPillImage();
    let borderAlpha140 = 0;
    let fillAlpha235 = 0;

    for (let index = 3; index < data.length; index += 4) {
      const alpha = data[index];

      if (alpha === 140) {
        borderAlpha140 += 1;
      }

      if (alpha === 235) {
        fillAlpha235 += 1;
      }
    }

    expect(borderAlpha140).toBeGreaterThan(0);
    expect(fillAlpha235).toBeGreaterThan(0);
  });

  it('places border pixels on the top edge next to fill pixels', () => {
    const { data, width } = aprsMapLabelPillImage();

    for (let x = 9; x < width - 9; x += 1) {
      const topOffset = (0 * width + x) * 4 + 3;
      const belowOffset = (1 * width + x) * 4 + 3;

      if (data[topOffset] === 140) {
        expect(data[belowOffset]).toBe(235);
        return;
      }
    }

    expect.fail('expected border pixels along the top edge');
  });
});

describe('APRS map details open while map already mounted', () => {
  it('keeps detailsCall through choose then retain in one session', () => {
    let open = aprsMapDetailsCall(undefined, { type: 'choose', callsign: 'N0CALL' });

    expect(open).toBe('N0CALL');

    open = aprsMapDetailsCall(open, { type: 'retain', callsigns: ['N0CALL', 'W5XYZ'] });
    expect(open).toBe('N0CALL');

    open = aprsMapDetailsCall(open, { type: 'dismiss' });
    expect(open).toBeUndefined();

    open = aprsMapDetailsCall(open, { type: 'choose', callsign: 'N0CALL' });
    expect(open).toBe('N0CALL');
  });
});
