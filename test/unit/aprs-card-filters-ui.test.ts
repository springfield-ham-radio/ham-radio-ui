// @vitest-environment happy-dom
import { defineComponent, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import AprsLastHeardMenu from '~/components/AprsLastHeardMenu.vue';
import AprsTypesMenu from '~/components/AprsTypesMenu.vue';
import { useAprsCardFilters } from '~/composables/useAprsCardFilters';
import { APRS_LAST_HEARD_DEFAULT_MS } from '~/utils/aprs-type-filter';
import { aprsLastHeardMenuButtonLabel } from '~/utils/aprs-last-heard';
import { decodeAprsMonitorLine } from '~/utils/aprs-decode';
import { createAprsFoldState, foldAprsLine } from '~/utils/aprs-stations';
import { filterAprsStations } from '~/utils/aprs-station-filter';

const FilterHarness = defineComponent({
  components: { AprsTypesMenu, AprsLastHeardMenu },
  setup() {
    const cardId = ref('ui-test-card');
    const {
      listHiddenTypes,
      listHeard,
      listLastHeardMs,
      listTypeShown,
      mapHeard,
      typeChipItems,
    } = useAprsCardFilters(cardId);

    return {
      listHiddenTypes,
      listHeard,
      listLastHeardMs,
      listTypeShown,
      mapHeard,
      typeChipItems,
    };
  },
  template: `
    <div>
      <AprsTypesMenu
        :items="typeChipItems"
        :hidden-types="listHiddenTypes"
        :type-shown="listTypeShown"
      />
      <AprsLastHeardMenu v-model="listLastHeardMs" />
      <button type="button" data-testid="set-direct" @click="listHeard = 'direct'">Direct</button>
      <span data-testid="map-heard">{{ mapHeard }}</span>
    </div>
  `,
});

function stationFrom(line: string, heardAt: string) {
  const fold = createAprsFoldState();
  foldAprsLine(fold, line, decodeAprsMonitorLine(line), heardAt);

  return fold.stations[0]!;
}

describe('useAprsCardFilters with filter menus', () => {
  it('binds real arrays and last-heard default without NaN or Custom', async () => {
    const wrapper = mount(FilterHarness, {
      global: {
        stubs: {
          UDropdownMenu: { template: '<div><slot /></div>' },
          UButton: { template: '<button><slot /></button>' },
          UModal: true,
          UInput: true,
          USelectMenu: true,
          UIcon: true,
        },
      },
    });

    expect(wrapper.text()).toContain('All 7 shown');
    expect(wrapper.text()).not.toContain('NaN');
    expect(wrapper.vm.listLastHeardMs).toBe(APRS_LAST_HEARD_DEFAULT_MS);
    expect(aprsLastHeardMenuButtonLabel(wrapper.vm.listLastHeardMs as number | null)).toBe('Last heard: 24 hours');
    expect(wrapper.get('[data-testid="map-heard"]').text()).toBe('any');
  });

  it('list Direct filter reduces rows while map heard stays any', async () => {
    const wrapper = mount(FilterHarness, {
      global: {
        stubs: {
          UDropdownMenu: { template: '<div><slot /></div>' },
          UButton: { template: '<button><slot /></button>' },
          UModal: true,
          UInput: true,
          USelectMenu: true,
          UIcon: true,
        },
      },
    });

    await wrapper.get('[data-testid="set-direct"]').trigger('click');
    expect(wrapper.get('[data-testid="map-heard"]').text()).toBe('any');

    const nowMs = Date.parse('2026-11-07T19:00:00.000Z');
    const heardAt = new Date(nowMs - 60_000).toISOString();
    const direct = stationFrom('N0CALL>APRS:!4903.50N/07201.75W-Direct', heardAt);
    const digi = stationFrom('W5XYZ>APRS,WIDE1*:!3028.00N/09740.00W-Digi', heardAt);
    const stations = Array.from({ length: 9 }, (_, index) => ({
      ...direct,
      callsign: `DIR${index}`,
    })).concat(
      Array.from({ length: 2 }, (_, index) => ({
        ...digi,
        callsign: `DIGI${index}`,
      })),
    );

    const listHeard = wrapper.vm.listHeard as string;
    const listLastHeardMs = wrapper.vm.listLastHeardMs as number | null;
    const listHiddenTypes = wrapper.vm.listHiddenTypes as string[];

    const filtered = filterAprsStations(stations, {
      query: '',
      hiddenTypes: listHiddenTypes,
      heard: listHeard as 'direct',
      lastHeardMs: listLastHeardMs,
      nowMs,
    });

    expect(listHeard).toBe('direct');
    expect(listLastHeardMs).toBe(APRS_LAST_HEARD_DEFAULT_MS);
    expect(filtered).toHaveLength(9);
    expect(stations).toHaveLength(11);
  });
});