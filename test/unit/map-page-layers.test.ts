import { describe, expect, it } from 'vitest';
import { tooltip } from '../../app/utils/time-format.ts';
import { decodeAprsMonitorLine } from '../../app/utils/aprs-decode.ts';
import { APRS_MAP_EXAMPLE_TEXT } from '../../app/utils/aprs-map-example.ts';
import { aprsStationCirclePaint, aprsStationLabelLayout, aprsStationLabelPaint } from '../../app/utils/aprs-map.ts';
import { createAprsFoldState, foldAprsLine, type AprsStation } from '../../app/utils/aprs-stations.ts';
import { parseAdifLocationPair } from '../../app/utils/station-log-adif-location.ts';
import { RadioChannelId } from '@springfield/ham-radio-api';
import { CHANNEL_MAP_BAND_COLORS, CHANNEL_MAP_BAND_FALLBACK } from '../../app/utils/channel-map.ts';
import { MAP_PAGE_ALL_STORED_GROUPS } from '../../app/utils/map-page-settings.ts';
import {
  HOME_STATION_ID,
  createStationAntenna,
  type RadioStation,
  type StationAntenna,
} from '../../app/utils/antenna-station.ts';
import {
  mapChannelFeatures,
  mapChannelRows,
  mapChannelUnlocatedCount,
  MAP_QSO_GRID_CENTER_NOTE,
  mapQsoFeatures,
  mapQsoPrecisionLabel,
  mapQsoUnmappedCount,
  mapRepeaterChannels,
  mapRepeaterFeatures,
  mapRepeaterUnlocatedCount,
  mapAprsDismissPopupOnBackgroundClick,
  mapAprsFeatures,
  mapAprsHeardStations,
  mapAprsPopupLines,
  mapStationAntennas,
  mapStationFeatures,
  mapStationHomeUnlocated,
  mapStationOtherUnlocatedCount,
  mapTripFeatures,
  orderTripMapStops,
  resolveSelectedGroupIds,
} from '../../app/utils/map-page-layers.ts';
import { orderTripChannels } from '../../app/utils/trip-channels.ts';
import type { ChannelGroup, ChannelGroupMembership } from '../../app/utils/channel-groups.ts';
import { maidenheadToLatLon } from '../../app/utils/maidenhead.ts';
import { createStationLogQso, type StationLogQso } from '../../app/utils/station-log-db.ts';
import type { SavedChannel } from '../../app/utils/saved-channels-db.ts';

const mapTimeDisplay = { zone: 'local' as const, clock: '24h' as const };
const mapTimeZone = 'America/Chicago';

function contact(overrides: Partial<StationLogQso> = {}): StationLogQso {
  return createStationLogQso({
    startedAt: 1_000,
    theirCallsign: 'W1AW',
    mode: 'FM',
    theirGridsquare: 'FN31',
    ...overrides,
  });
}

const groupA = 'group-a';
const groupB = 'group-b';

const groups: ChannelGroup[] = [
  { id: groupA, name: 'Austin', createdAt: 1, updatedAt: 1 },
  { id: groupB, name: 'Hill Country', createdAt: 1, updatedAt: 1 },
  {
    id: 'builtin:weather',
    name: 'Weather',
    builtin: true,
    createdAt: 1,
    updatedAt: 1,
  },
];

const locatedRepeater: SavedChannel = {
  id: RadioChannelId('repeater-located'),
  kind: 'repeater',
  callsign: 'W5TST',
  transmitFrequency: 146_520_000,
  receiveFrequency: 146_940_000,
  latitude: 30.2672,
  longitude: -97.7431,
  createdAt: 1,
  updatedAt: 1,
};

const ordinaryChannel: SavedChannel = {
  id: RadioChannelId('ordinary'),
  kind: 'channel',
  name: 'Simplex',
  transmitFrequency: 446_000_000,
  receiveFrequency: 446_000_000,
  latitude: 30.28,
  longitude: -97.75,
  createdAt: 1,
  updatedAt: 1,
};

const unlocatedRepeater: SavedChannel = {
  id: RadioChannelId('repeater-null-island'),
  kind: 'repeater',
  callsign: 'N0LOC',
  transmitFrequency: 146_340_000,
  receiveFrequency: 146_940_000,
  latitude: 0,
  longitude: 0,
  createdAt: 1,
  updatedAt: 1,
};

const unlocatedOrdinary: SavedChannel = {
  id: RadioChannelId('ordinary-null-island'),
  kind: 'channel',
  name: 'Unlocated simplex',
  transmitFrequency: 146_520_000,
  receiveFrequency: 146_520_000,
  latitude: 0,
  longitude: 0,
  createdAt: 1,
  updatedAt: 1,
};

const equatorRepeater: SavedChannel = {
  id: RadioChannelId('repeater-equator'),
  kind: 'repeater',
  callsign: 'EQ0',
  transmitFrequency: 146_340_000,
  receiveFrequency: 146_940_000,
  latitude: 0,
  longitude: 40,
  createdAt: 1,
  updatedAt: 1,
};

const channels = [locatedRepeater, ordinaryChannel, unlocatedOrdinary, unlocatedRepeater, equatorRepeater];

const memberships: ChannelGroupMembership[] = [
  { groupId: groupA, channelId: locatedRepeater.id },
  { groupId: groupB, channelId: locatedRepeater.id },
  { groupId: groupA, channelId: ordinaryChannel.id },
  { groupId: groupA, channelId: unlocatedOrdinary.id },
  { groupId: groupA, channelId: unlocatedRepeater.id },
  { groupId: groupA, channelId: equatorRepeater.id },
];

describe('resolveSelectedGroupIds', () => {
  it('returns every stored group for the all-stored sentinel', () => {
    expect(resolveSelectedGroupIds(MAP_PAGE_ALL_STORED_GROUPS, groups)).toEqual([groupA, groupB]);
  });

  it('filters explicit ids to stored groups only', () => {
    expect(resolveSelectedGroupIds([groupB, 'builtin:weather', 'missing'], groups)).toEqual([groupB]);
  });
});

describe('mapRepeaterFeatures', () => {
  it('places a located repeater at longitude-latitude with 2 Meter band color', () => {
    const collection = mapRepeaterFeatures(channels, memberships, groups, MAP_PAGE_ALL_STORED_GROUPS);

    const feature = collection.features.find((entry) => entry.properties.id === String(locatedRepeater.id));

    expect(feature?.geometry.coordinates).toEqual([-97.7431, 30.2672]);
    expect(feature?.properties.band).toBe('2 Meter');
    expect(feature?.properties.bandColor).toBe(CHANNEL_MAP_BAND_COLORS['2 Meter']);
    expect(feature?.properties.bandColor).not.toBe(CHANNEL_MAP_BAND_FALLBACK);
  });

  it('omits ordinary channels but keeps unlocated repeaters for the status line', () => {
    const rows = mapRepeaterChannels(channels, memberships, groups, MAP_PAGE_ALL_STORED_GROUPS);

    expect(rows.map((row) => String(row.id)).sort()).toEqual(
      [String(locatedRepeater.id), String(unlocatedRepeater.id), String(equatorRepeater.id)].sort(),
    );
    expect(mapRepeaterUnlocatedCount(channels, memberships, groups, MAP_PAGE_ALL_STORED_GROUPS)).toBe(1);

    const features = mapRepeaterFeatures(channels, memberships, groups, MAP_PAGE_ALL_STORED_GROUPS);
    expect(features.features.map((feature) => feature.properties.id)).not.toContain(String(unlocatedRepeater.id));
  });

  it('dedupes a repeater that appears in two selected groups', () => {
    const rows = mapRepeaterChannels(channels, memberships, groups, MAP_PAGE_ALL_STORED_GROUPS);
    const located = rows.filter((row) => row.id === locatedRepeater.id);

    expect(located).toHaveLength(1);
  });

  it('limits repeaters to an explicit group list', () => {
    const rows = mapRepeaterChannels(channels, memberships, groups, [groupB]);

    expect(rows.map((row) => String(row.id))).toEqual([String(locatedRepeater.id)]);
  });

  it('keeps a single-axis zero coordinate', () => {
    const collection = mapRepeaterFeatures(channels, memberships, groups, [groupA]);
    const feature = collection.features.find((entry) => entry.properties.id === String(equatorRepeater.id));

    expect(feature?.geometry.coordinates).toEqual([40, 0]);
  });
});

describe('mapChannelFeatures', () => {
  it('includes an ordinary located channel and omits repeaters', () => {
    const collection = mapChannelFeatures(channels, memberships, groups, MAP_PAGE_ALL_STORED_GROUPS);

    expect(collection.features.map((feature) => feature.properties.id)).toEqual([String(ordinaryChannel.id)]);
    expect(collection.features[0]?.properties.band).toBe('70 Centimeter');
  });

  it('limits ordinary channels to an explicit group list', () => {
    const rows = mapChannelRows(channels, memberships, groups, [groupB]);

    expect(rows).toHaveLength(0);
  });

  it('omits (0, 0) from ordinary-channel features and counts it unlocated', () => {
    const collection = mapChannelFeatures(channels, memberships, groups, MAP_PAGE_ALL_STORED_GROUPS);

    expect(collection.features.map((feature) => feature.properties.id)).not.toContain(String(unlocatedOrdinary.id));
    expect(mapChannelUnlocatedCount(channels, memberships, groups, MAP_PAGE_ALL_STORED_GROUPS)).toBe(1);
  });
});

describe('mapQsoFeatures', () => {
  it('places FN31 at the grid center with grid-center metadata', () => {
    const center = maidenheadToLatLon('FN31');
    const collection = mapQsoFeatures([contact()]);
    const feature = collection.features[0];

    expect(collection.features).toHaveLength(1);
    expect(feature?.geometry.coordinates).toEqual([center?.longitude, center?.latitude]);
    expect(feature?.properties).toMatchObject({
      locationKey: 'grid:FN31',
      grid: 'FN31',
      status: 'none',
      count: 1,
      locationKind: 'grid-center',
      precisionLength: 4,
      precisionLabel: 'square center · about 2° × 1°',
    });

    for (const value of Object.values(feature?.properties ?? {})) {
      expect(['string', 'number']).toContain(typeof value);
    }
  });

  it('uses stored coordinates for the map pin when present', () => {
    const adif = parseAdifLocationPair('N030 16.200', 'W097 44.580');
    const feature = mapQsoFeatures([
      contact({
        theirCallsign: 'K5TST',
        theirGridsquare: 'EM10',
        latitude: adif?.latitude,
        longitude: adif?.longitude,
      }),
    ]).features[0];

    expect(feature?.properties.locationKind).toBe('coordinates');
    expect(feature?.properties.precisionLabel).toBe('Exact coordinates');
    expect(feature?.geometry.coordinates).toEqual([adif!.longitude, adif!.latitude]);
  });

  it('labels a 2-character field and a 6-character subsquare', () => {
    const field = mapQsoFeatures([contact({ theirGridsquare: 'FN' })]).features[0];
    const subsquare = mapQsoFeatures([contact({ theirGridsquare: 'FN31ab' })]).features[0];
    const fieldCenter = maidenheadToLatLon('FN');
    const subsquareCenter = maidenheadToLatLon('FN31ab');

    expect(field?.properties.precisionLength).toBe(2);
    expect(field?.properties.precisionLabel).toBe('field center · about 20° × 10°');
    expect(field?.geometry.coordinates).toEqual([fieldCenter?.longitude, fieldCenter?.latitude]);
    expect(subsquare?.properties.precisionLength).toBe(6);
    expect(subsquare?.properties.precisionLabel).toBe('subsquare center · about 5′ × 2.5′');
    expect(subsquare?.geometry.coordinates).toEqual([subsquareCenter?.longitude, subsquareCenter?.latitude]);
    expect(mapQsoPrecisionLabel('not-a-grid')).toBe('');
  });

  it('omits invalid and missing grids', () => {
    const qsos = [
      contact({ theirGridsquare: undefined }),
      contact({ theirCallsign: 'K1ABC', theirGridsquare: 'Connecticut' }),
      contact({ theirCallsign: 'N0ZZ', theirGridsquare: 'FN31' }),
    ];
    const collection = mapQsoFeatures(qsos);

    expect(collection.features.map((feature) => feature.properties.grid)).toEqual(['FN31']);
    expect(mapQsoUnmappedCount(qsos)).toBe(2);
  });

  it('groups two contacts on one grid into one feature', () => {
    const collection = mapQsoFeatures([
      contact(),
      contact({ theirCallsign: 'K1ABC' }),
    ]);

    expect(collection.features).toHaveLength(1);
    expect(collection.features[0]?.properties.count).toBe(2);
    expect(collection.features[0]?.properties.grid).toBe('FN31');
  });

  it('clusters one thousand contacts into three grid features', () => {
    const grids = ['FN31', 'EM48', 'DM04'];
    const qsos: StationLogQso[] = [];

    for (let index = 0; index < 1_000; index += 1) {
      qsos.push(
        contact({
          theirCallsign: `K${index}`,
          theirGridsquare: grids[index % grids.length],
        }),
      );
    }

    const collection = mapQsoFeatures(qsos);

    expect(collection.features).toHaveLength(3);
    expect(collection.features.reduce((sum, feature) => sum + feature.properties.count, 0)).toBe(1_000);
    expect(mapQsoUnmappedCount(qsos)).toBe(0);
  });

  it('lists the three cell spans in the standing note', () => {
    expect(MAP_QSO_GRID_CENTER_NOTE).toContain('stored coordinates');
    expect(MAP_QSO_GRID_CENTER_NOTE).toContain('field center · about 20° × 10°');
    expect(MAP_QSO_GRID_CENTER_NOTE).toContain('square center · about 2° × 1°');
    expect(MAP_QSO_GRID_CENTER_NOTE).toContain('subsquare center · about 5′ × 2.5′');
  });
});

describe('mapStationFeatures', () => {
  const home: RadioStation = {
    id: HOME_STATION_ID,
    nickname: 'Home',
    latitude: 30.27,
    longitude: -97.74,
    createdAt: 1,
    updatedAt: 1,
  };

  const portable: RadioStation = {
    id: 'station-portable',
    nickname: 'Portable',
    gridsquare: 'EM48',
    createdAt: 1,
    updatedAt: 1,
  };

  const unlocated: RadioStation = {
    id: 'station-missing',
    nickname: 'Missing',
    createdAt: 1,
    updatedAt: 1,
  };

  const stations = [home, portable, unlocated];

  it('marks Home as home and another located site as station', () => {
    const collection = mapStationFeatures(stations);

    expect(collection.features.map((feature) => feature.properties.role)).toEqual(['home', 'station']);
    expect(collection.features[0]?.properties.id).toBe(HOME_STATION_ID);
    expect(collection.features[1]?.properties.id).toBe('station-portable');
  });

  it('uses stored coordinates instead of the grid center', () => {
    const collection = mapStationFeatures([
      {
        ...home,
        gridsquare: 'FN31',
        latitude: 41.7,
        longitude: -72.5,
      },
    ]);

    expect(collection.features[0]?.geometry.coordinates).toEqual([-72.5, 41.7]);
  });

  it('omits Null Island and stations with no location', () => {
    expect(
      mapStationFeatures([{ id: 'null', nickname: 'Null', latitude: 0, longitude: 0, createdAt: 1, updatedAt: 1 }])
        .features,
    ).toHaveLength(0);
    expect(mapStationFeatures([unlocated]).features).toHaveLength(0);
    expect(mapStationHomeUnlocated(stations)).toBe(false);
    expect(mapStationOtherUnlocatedCount(stations)).toBe(1);
  });

  it('returns only antennas assigned to a station', () => {
    const atHome = createStationAntenna({
      stationId: HOME_STATION_ID,
      nickname: 'Dipole',
      typeId: 'dipole',
      heightAglM: 10,
      headingDeg: 90,
      bands: ['20m'],
    });
    const onRadio = createStationAntenna({
      radioId: 'radio-1',
      nickname: 'Whip',
      typeId: 'dual-band-vertical',
      heightAglM: 1.5,
      bands: ['2m', '70cm'],
    });
    const antennas: StationAntenna[] = [atHome, onRadio];

    expect(mapStationAntennas(HOME_STATION_ID, antennas)).toEqual([atHome]);
    expect(mapStationAntennas('station-portable', antennas)).toEqual([]);
  });
});

describe('mapTripFeatures', () => {
  const tripGroupId = 'trip-austin';
  const groups: ChannelGroup[] = [
    { id: tripGroupId, name: 'Hill Country', kind: 'trip', createdAt: 1, updatedAt: 1 },
    { id: 'group-library', name: 'Library', createdAt: 1, updatedAt: 1 },
  ];

  const near = {
    id: RadioChannelId('trip-near'),
    kind: 'repeater' as const,
    transmitFrequency: 146_520_000,
    receiveFrequency: 146_520_000,
    latitude: 30.275,
    longitude: -97.745,
    createdAt: 1,
    updatedAt: 1,
  };
  const mid = {
    id: RadioChannelId('trip-mid'),
    kind: 'repeater' as const,
    transmitFrequency: 146_520_000,
    receiveFrequency: 146_520_000,
    latitude: 30.29,
    longitude: -97.72,
    createdAt: 1,
    updatedAt: 1,
  };
  const far = {
    id: RadioChannelId('trip-far'),
    kind: 'repeater' as const,
    transmitFrequency: 146_520_000,
    receiveFrequency: 146_520_000,
    latitude: 30.32,
    longitude: -97.68,
    createdAt: 1,
    updatedAt: 1,
  };
  const unlocated = {
    id: RadioChannelId('trip-null'),
    kind: 'repeater' as const,
    transmitFrequency: 146_520_000,
    receiveFrequency: 146_520_000,
    latitude: 0,
    longitude: 0,
    createdAt: 1,
    updatedAt: 1,
  };

  const channels = [far, unlocated, near, mid];
  const memberships: ChannelGroupMembership[] = [
    { groupId: tripGroupId, channelId: far.id },
    { groupId: tripGroupId, channelId: unlocated.id },
    { groupId: tripGroupId, channelId: near.id },
    { groupId: tripGroupId, channelId: mid.id },
  ];

  const start = { latitude: 30.27, longitude: -97.74 };

  it('draws a dashed line and stop dots through located stops without distance sorting', () => {
    const collection = mapTripFeatures(groups, channels, memberships, [tripGroupId], start);

    const line = collection.features.find((feature) => feature.geometry.type === 'LineString');
    const stops = collection.features.filter((feature) => feature.geometry.type === 'Point');

    expect(line?.properties).toEqual({
      featureType: 'trip-line',
      groupId: tripGroupId,
      groupName: 'Hill Country',
      straightLine: true,
      lineColor: expect.any(String),
    });
    expect(line?.geometry.coordinates).toEqual([
      [-97.68, 30.32],
      [-97.72, 30.29],
      [-97.745, 30.275],
    ]);
    expect(line?.geometry.coordinates).not.toContainEqual([0, 0]);
    expect(stops).toHaveLength(3);
    expect(stops.every((feature) => feature.properties.featureType === 'trip-stop')).toBe(true);
  });

  it('skips a trip that is not selected and a selected group that is not a trip', () => {
    expect(mapTripFeatures(groups, channels, memberships, ['group-library'], start).features).toHaveLength(0);
    expect(mapTripFeatures(groups, channels, memberships, [], start).features).toHaveLength(0);
  });

  it('omits a line without a start or with fewer than two located stops', () => {
    expect(mapTripFeatures(groups, channels, memberships, [tripGroupId], undefined).features).toHaveLength(0);
    expect(
      mapTripFeatures(groups, [near], [{ groupId: tripGroupId, channelId: near.id }], [tripGroupId], start).features,
    ).toHaveLength(0);
  });
});

describe('orderTripMapStops', () => {
  const austinHome = { latitude: 30.2672, longitude: -97.7431 };

  const i35TexasStops = [
    { key: 'san-antonio', coordinate: [-98.4936, 29.4241] as [number, number] },
    { key: 'canyon-lake', coordinate: [-98.2625, 29.8754] as [number, number] },
    { key: 'walburg', coordinate: [-97.6336, 30.8167] as [number, number] },
    { key: 'belton-a', coordinate: [-97.4642, 31.056] as [number, number] },
    { key: 'belton-b', coordinate: [-97.465, 31.057] as [number, number] },
    { key: 'rosston', coordinate: [-97.8584, 33.4765] as [number, number] },
    { key: 'denton', coordinate: [-97.1331, 33.2148] as [number, number] },
    { key: 'dallas', coordinate: [-96.797, 32.7767] as [number, number] },
  ];

  function pathLength(coords: [number, number][]): number {
    let sum = 0;

    for (let index = 1; index < coords.length; index += 1) {
      const left = coords[index - 1];
      const right = coords[index];
      const dLat = right[1] - left[1];
      const dLng = right[0] - left[0];

      sum += Math.hypot(dLat, dLng);
    }

    return sum;
  }

  function corridorProjection(coordinate: [number, number]): number {
    const axisTo = i35TexasStops.find((stop) => stop.key === 'rosston')!.coordinate;
    const vector = [axisTo[0] - austinHome.longitude, axisTo[1] - austinHome.latitude];
    const length = Math.hypot(vector[0], vector[1]);

    if (length === 0) {
      return 0;
    }

    const unit = [vector[0] / length, vector[1] / length];

    return (coordinate[0] - austinHome.longitude) * unit[0] + (coordinate[1] - austinHome.latitude) * unit[1];
  }

  function doesNotDoubleBack(coords: [number, number][]): boolean {
    const projections = coords.map((coordinate) => corridorProjection(coordinate));
    let increasing = true;
    let decreasing = true;

    for (let index = 1; index < projections.length; index += 1) {
      if (projections[index] + 1e-6 < projections[index - 1]) {
        increasing = false;
      }

      if (projections[index] - 1e-6 > projections[index - 1]) {
        decreasing = false;
      }
    }

    return increasing || decreasing;
  }

  it('orders the I-35 Texas corridor without doubling back', () => {
    const ordered = orderTripMapStops(i35TexasStops, austinHome);
    const orderedCoords = ordered.map((stop) => stop.coordinate);

    expect(doesNotDoubleBack(orderedCoords)).toBe(true);

    const distanceSorted = orderTripChannels(
      i35TexasStops.map((stop) => ({
        latitude: stop.coordinate[1],
        longitude: stop.coordinate[0],
        key: stop.key,
      })),
      austinHome,
      'asc',
    ).map((stop) => [stop.longitude!, stop.latitude!] as [number, number]);

    expect(pathLength(orderedCoords)).toBeLessThan(pathLength(distanceSorted));

    const walburgIndex = ordered.findIndex((stop) => stop.key === 'walburg');
    const beltonIndices = ordered
      .map((stop, index) => (stop.key.startsWith('belton') ? index : -1))
      .filter((index) => index >= 0);

    expect(beltonIndices.every((index) => Math.abs(index - walburgIndex) <= 2)).toBe(true);
  });
});

function heardStations(text: string, receivedAt = '2026-11-07T18:00:00.000Z'): AprsStation[] {
  const state = createAprsFoldState();

  for (const line of text.split('\n')) {
    if (line.length === 0) {
      continue;
    }

    foldAprsLine(state, line, decodeAprsMonitorLine(line), receivedAt);
  }

  return state.stations;
}

describe('mapAprsDismissPopupOnBackgroundClick', () => {
  it('closes only when a popup is open and the click missed APRS pins', () => {
    expect(mapAprsDismissPopupOnBackgroundClick(0, 'K5KTF-4')).toBe(true);
    expect(mapAprsDismissPopupOnBackgroundClick(1, 'K5KTF-4')).toBe(false);
    expect(mapAprsDismissPopupOnBackgroundClick(0, undefined)).toBe(false);
  });
});

describe('mapAprsFeatures', () => {
  it('plots the same positioned stations the APRS map plots, with the decoded comment', () => {
    const stations = heardStations(`${APRS_MAP_EXAMPLE_TEXT}\n`);
    const features = mapAprsFeatures(stations);

    expect(features.features.map((feature) => feature.properties.callsign).sort()).toEqual(['K5KTF-4', 'N5DIGI', 'W5XYZ']);
    const k5ktf = features.features.find((feature) => feature.properties.callsign === 'K5KTF-4');

    expect(k5ktf?.properties.comment).toBe('K5KTF TX/RX-iGate');
    expect(k5ktf?.properties.selected).toBe(0);
    expect(k5ktf?.properties.lastHeardAt).toBe('2026-11-07T18:00:00.000Z');
    expect(k5ktf?.geometry.coordinates[0]).toBeCloseTo(-(97 + 52.74 / 60), 5);
    expect(k5ktf?.geometry.coordinates[1]).toBeCloseTo(30 + 31.12 / 60, 5);
    const k5ktfPopup = mapAprsPopupLines(k5ktf!.properties, mapTimeDisplay, undefined, Date.now(), mapTimeZone);

    expect(k5ktfPopup).toEqual([
      { text: 'K5KTF-4' },
      {
        text: 'Last heard 2026-11-07 12:00:00 CST',
        title: tooltip('2026-11-07T18:00:00.000Z', mapTimeDisplay, { timeZone: mapTimeZone }),
      },
      { text: 'K5KTF TX/RX-iGate' },
    ]);
  });

  it('uses the latest heard time after a later packet and omits a blank comment', () => {
    const state = createAprsFoldState();
    const position = 'N0CALL>APRS:!4903.50N/07201.75W-';
    const message = 'N0CALL>APRS::W5XYZ    :Hello{1';
    foldAprsLine(state, position, decodeAprsMonitorLine(position), '2026-11-07T18:00:00.000Z');
    foldAprsLine(state, message, decodeAprsMonitorLine(message), '2026-11-07T18:05:00.000Z');

    const feature = mapAprsFeatures(state.stations).features[0];

    expect(feature?.properties.callsign).toBe('N0CALL');
    expect(feature?.properties.lastHeardAt).toBe('2026-11-07T18:05:00.000Z');
    expect(feature?.properties.comment).toBe('');
    const n0callPopup = mapAprsPopupLines(feature!.properties, mapTimeDisplay, undefined, Date.now(), mapTimeZone);

    expect(n0callPopup).toEqual([
      { text: 'N0CALL' },
      {
        text: 'Last heard 2026-11-07 12:05:00 CST',
        title: tooltip('2026-11-07T18:05:00.000Z', mapTimeDisplay, { timeZone: mapTimeZone }),
      },
    ]);
  });

  it('keeps both feeds and the later copy of a shared callsign', () => {
    const passive = heardStations('N0CALL>APRS:!4903.50N/07201.75W-First\n', '2026-11-07T18:00:00.000Z');
    const kiss = heardStations('N0CALL>APRS:!4904.00N/07202.00W-Second\nW5XYZ>APRS:!3028.00N/09740.00W-Example\n', '2026-11-07T18:10:00.000Z');
    const merged = mapAprsHeardStations([passive, kiss]);

    expect(merged.map((station) => station.callsign).sort()).toEqual(['N0CALL', 'W5XYZ']);
    expect(merged.find((station) => station.callsign === 'N0CALL')?.comment?.value).toBe('Second');

    const features = mapAprsFeatures(merged);
    expect(features.features).toHaveLength(2);
    expect(features.features.find((feature) => feature.properties.callsign === 'N0CALL')?.properties.comment).toBe('Second');
  });

  it('reuses the APRS map callsign label and marker paint', () => {
    expect(aprsStationLabelLayout()['text-field']).toEqual(['get', 'callsign']);
    expect(aprsStationLabelLayout()['text-font']).toEqual(['Noto Sans Bold']);
    expect(aprsStationLabelPaint()['text-color']).toBe('#f8fafc');
    expect(aprsStationCirclePaint()['circle-stroke-color']).toBe('#ffffff');
    expect(aprsStationCirclePaint()['circle-color']?.[0]).toBe('case');
    expect(aprsStationCirclePaint()['circle-color']).toContain('#22c55e');
    expect(aprsStationCirclePaint()['circle-color']).toContain('#a855f7');
  });
});
