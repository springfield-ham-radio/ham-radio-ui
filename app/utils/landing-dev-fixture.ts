import { RadioChannelId } from '@springfield/ham-radio-api';
import type { ChannelGroup, ChannelGroupMembership } from '~/utils/channel-groups';
import type { AprsHostMessage } from '~/utils/aprs-host-session';
import {
  importedRepeaterNotes,
  importedRepeaterToRadioChannel,
  parseRepeaterImportCsv,
  type ParsedRepeater,
} from '~/utils/repeater-import';
import type { RadioStation } from '~/utils/antenna-station';
import type { RadioImageBackupListing } from '~/utils/radio-image-backup';
import { radioChannelToSavedChannel, type SavedChannel } from '~/utils/saved-channels-db';
// Dev-only fixture data; not shipped when `import.meta.dev` is false.
import austinRepeatersCsv from '../../test/fixtures/austin-repeaters.csv?raw';

const LANDING_NOW = 1_700_000_000_000;

export const LANDING_GROUP_AUSTIN = 'landing-group-austin';
export const LANDING_GROUP_TRIP = 'landing-group-trip';
export const LANDING_STATION_BUCKMAN_ID = 'landing-station-buckman';

/** RepeaterBook listing coordinates (public), keyed by callsign|output MHz|location. */
const LANDING_REPEATER_COORDINATES: Record<string, { latitude: number; longitude: number }> = {
  'W5KA|146.94|Austin - Buckman Mtn': { latitude: 30.3238, longitude: -97.7987 },
  'W5KA|146.88|Austin - Pickle Research Center': { latitude: 30.388, longitude: -97.667 },
  'N5OAK|147.32|Austin - Oak Hill': { latitude: 30.229, longitude: -97.877 },
  'N5OAK|441.775|Austin - UT Austin': { latitude: 30.285, longitude: -97.739 },
  'N5ZUA|145.11|Austin - Westlake Hills': { latitude: 30.295, longitude: -97.802 },
  'KA5D|441.325|Austin - UT Austin': { latitude: 30.285, longitude: -97.739 },
  'KA5D|927.075|Austin - UT Austin': { latitude: 30.285, longitude: -97.739 },
  'AA5R|444.775|Austin': { latitude: 30.2672, longitude: -97.7431 },
  'K5TRA|927.1875|Austin': { latitude: 30.271, longitude: -97.74 },
  'K5TRA|443.075|Austin': { latitude: 30.271, longitude: -97.74 },
  'K5TRA|927.0125|Austin - Arboretum': { latitude: 30.395, longitude: -97.748 },
  'AI5A|441.35|Austin': { latitude: 30.275, longitude: -97.715 },
  'KC5WLF|444.95|Austin': { latitude: 30.26, longitude: -97.752 },
};

/** Trip stops for marketing map screenshots. */
const LANDING_TRIP_CALLS = [
  { callsign: 'W5KA', outputMhz: 146.94, location: 'Austin - Buckman Mtn' },
  { callsign: 'N5OAK', outputMhz: 147.32, location: 'Austin - Oak Hill' },
  { callsign: 'N5ZUA', outputMhz: 145.11, location: 'Austin - Westlake Hills' },
  { callsign: 'KA5D', outputMhz: 441.325, location: 'Austin - UT Austin' },
] as const;

export function landingRepeaterCoordinateKey(repeater: ParsedRepeater): string {
  const outputMhz = repeater.receiveFrequency / 1_000_000;
  const location = (repeater.city ?? '').trim();
  return `${repeater.callsign}|${roundMHz(outputMhz)}|${location}`;
}

function roundMHz(mhz: number): number {
  return Math.round(mhz * 1_000_000) / 1_000_000;
}

export function lookupLandingRepeaterCoordinate(
  repeater: ParsedRepeater,
  rowIndex: number,
): { latitude: number; longitude: number } {
  const key = landingRepeaterCoordinateKey(repeater);
  const known = LANDING_REPEATER_COORDINATES[key];

  if (known) {
    return known;
  }

  const altKey = Object.keys(LANDING_REPEATER_COORDINATES).find((candidate) => {
    const [call, mhz] = candidate.split('|');

    return call === repeater.callsign && Math.abs(Number(mhz) - repeater.receiveFrequency / 1_000_000) < 0.02;
  });

  if (altKey) {
    return LANDING_REPEATER_COORDINATES[altKey]!;
  }

  const latitude = 30.3 + ((rowIndex % 11) * 0.015);
  const longitude = -97.74 - ((rowIndex % 9) * 0.028);

  return { latitude, longitude };
}

function savedChannelFromParsedRepeater(repeater: ParsedRepeater, rowIndex: number, id: string): SavedChannel {
  const { latitude, longitude } = lookupLandingRepeaterCoordinate(repeater, rowIndex);

  return radioChannelToSavedChannel(importedRepeaterToRadioChannel(repeater), {
    id: RadioChannelId(id),
    notes: importedRepeaterNotes(repeater),
    kind: 'repeater',
    use: repeater.use,
    onAir: repeater.onAir,
    callsign: repeater.callsign || undefined,
    latitude,
    longitude,
    allstarNode: repeater.allstarNode,
    echolinkNode: repeater.echolinkNode,
    irlpNode: repeater.irlpNode,
    wiresNode: repeater.wiresNode,
    allstar: repeater.allstar,
    echolink: repeater.echolink,
    irlp: repeater.irlp,
    wires: repeater.wires,
    sourceKey: repeater.sourceKey,
    sourceFormat: repeater.sourceFormat,
    city: repeater.city,
    county: repeater.county,
    state: repeater.state,
    country: repeater.country,
    landmark: repeater.landmark,
    modes: repeater.modes,
    lastUpdate: repeater.lastUpdate,
    createdAt: LANDING_NOW,
    updatedAt: LANDING_NOW,
  });
}

function isTripRepeater(repeater: ParsedRepeater, channel: SavedChannel): boolean {
  const output = channel.receiveFrequency / 1_000_000;

  return LANDING_TRIP_CALLS.some(
    (stop) =>
      stop.callsign === repeater.callsign &&
      Math.abs(output - stop.outputMhz) < 0.01 &&
      (repeater.city ?? '').trim() === stop.location,
  );
}

export interface LandingDevFixture {
  channels: SavedChannel[];
  groups: ChannelGroup[];
  memberships: ChannelGroupMembership[];
  stations: RadioStation[];
  aprsPacketText: string;
  aprsMessages: AprsHostMessage[];
  backupListings: RadioImageBackupListing[];
}

let cachedLandingFixture: LandingDevFixture | undefined;

/** @internal Vitest only */
export function clearLandingDevFixtureCacheForTests(): void {
  cachedLandingFixture = undefined;
}

export function landingDevFixture(): LandingDevFixture {
  if (cachedLandingFixture) {
    return cachedLandingFixture;
  }

  const parsed = parseRepeaterImportCsv(austinRepeatersCsv);
  const channels = parsed.repeaters.map((repeater, index) =>
    savedChannelFromParsedRepeater(repeater, index, `landing-repeater-${index}`),
  );

  const channelByIndex = new Map(channels.map((channel, index) => [index, channel]));

  const groups: ChannelGroup[] = [
    {
      id: LANDING_GROUP_AUSTIN,
      name: 'Austin',
      createdAt: LANDING_NOW,
      updatedAt: LANDING_NOW,
    },
    {
      id: LANDING_GROUP_TRIP,
      name: 'Austin trip',
      kind: 'trip',
      createdAt: LANDING_NOW,
      updatedAt: LANDING_NOW,
    },
  ];

  const memberships: ChannelGroupMembership[] = [];

  for (let index = 0; index < parsed.repeaters.length; index += 1) {
    const repeater = parsed.repeaters[index]!;
    const channel = channelByIndex.get(index)!;

    memberships.push({ groupId: LANDING_GROUP_AUSTIN, channelId: channel.id });

    if (isTripRepeater(repeater, channel)) {
      memberships.push({ groupId: LANDING_GROUP_TRIP, channelId: channel.id });
    }
  }

  const buckman = lookupLandingRepeaterCoordinate(
    parsed.repeaters.find((row) => row.callsign === 'W5KA' && row.receiveFrequency === 146_940_000) ?? parsed.repeaters[0]!,
    0,
  );

  const stations: RadioStation[] = [
    {
      id: LANDING_STATION_BUCKMAN_ID,
      nickname: 'Austin - Buckman Mtn',
      latitude: buckman.latitude,
      longitude: buckman.longitude,
      createdAt: LANDING_NOW,
      updatedAt: LANDING_NOW,
    },
  ];

  const aprsPacketText = [
    'W5XYZ>APRS:!3029.25N/09752.80W-Direct station (fixture)',
    'N0CALL>APRS,N0DIGI-1*,WIDE2-1:!3031.40N/09743.60W-Digipeated station (fixture)',
  ].join('\n');

  const aprsMessages: AprsHostMessage[] = [
    {
      key: 'landing-msg-in',
      direction: 'in',
      other: 'W5XYZ',
      text: 'Heading to the club site. QRV on 146.94.',
      addressee: 'N0CALL',
      status: 'heard',
      at: LANDING_NOW,
    },
    {
      key: 'landing-msg-out',
      direction: 'out',
      other: 'W5XYZ',
      text: 'Acknowledged. Fixture only — not transmitted.',
      addressee: 'W5XYZ',
      status: 'blocked',
      detail: 'Fixture only. Send was not used.',
      at: LANDING_NOW + 60_000,
    },
  ];

  const backupListings: RadioImageBackupListing[] = [
    { fileName: 'Kenwood_TM-D710A_20261128-143000_read.img', modifiedAtMs: LANDING_NOW },
    { fileName: 'Icom_ID-5100_20261127-090000_read.img', modifiedAtMs: LANDING_NOW - 86_400_000 },
    { fileName: 'Yaesu_FTM-400_20261126-180000_read.img', modifiedAtMs: LANDING_NOW - 172_800_000 },
  ];

  cachedLandingFixture = {
    channels,
    groups,
    memberships,
    stations,
    aprsPacketText,
    aprsMessages,
    backupListings,
  };

  return cachedLandingFixture;
}

export function landingAprsExampleMessages(): AprsHostMessage[] {
  return landingDevFixture().aprsMessages;
}