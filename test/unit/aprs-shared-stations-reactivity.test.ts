import { computed, nextTick, ref, watch } from 'vue';
import { beforeEach, describe, expect, it } from 'vitest';
import { decodeAprsMonitorLine } from '~/utils/aprs-decode';
import {
  aprsSharedStationList,
  aprsSharedStationsGeneration,
  aprsSharedStationsPublished,
  clearAprsSharedStations,
  createAprsSessionFoldState,
  notifyAprsSharedStationsChanged,
} from '~/utils/aprs-shared-stations';
import type { AprsStation } from '~/utils/aprs-stations';

function sampleStation(call: string): AprsStation {
  const lastHeardAt = '2026-01-01T00:00:00.000Z';

  return {
    callsign: call,
    packetCount: 1,
    lastHeardAt,
    firstHeardAt: lastHeardAt,
    lastPacket: decodeAprsMonitorLine(`${call}>APRS:>heard`),
  };
}

/** Mirrors `useAprsSharedStations` without Nuxt auto-imports. */
function sharedStationsComputed() {
  return computed(() => {
    aprsSharedStationsGeneration.value;
    return aprsSharedStationsPublished;
  });
}

describe('APRS shared station list reactivity', () => {
  beforeEach(() => {
    clearAprsSharedStations();
    createAprsSessionFoldState();
  });

  it('updates a computed length and a watch after notify', async () => {
    const stations = sharedStationsComputed();
    let watchRuns = 0;

    watch(stations, () => {
      watchRuns += 1;
    });

    expect(stations.value.length).toBe(0);

    aprsSharedStationList.push(sampleStation('N0CALL'));
    notifyAprsSharedStationsChanged();
    await nextTick();

    expect(stations.value.length).toBe(1);
    expect(watchRuns).toBe(1);
  });
});
