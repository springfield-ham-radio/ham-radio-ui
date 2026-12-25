import { computed, ref, watch, type Ref } from 'vue';
import {
  APRS_STATION_TYPE_LABEL,
  APRS_STATION_TYPES,
  defaultAprsViewFilter,
  readAprsFilterCardState,
  writeAprsFilterCardState,
  type AprsHeardFilter,
  type AprsLastHeardMs,
  type AprsStationType,
  type AprsViewFilter,
} from '~/utils/aprs-type-filter';
import { mapAprsTypeShape } from '~/utils/map-marker-shapes';

function cloneViewFilter(state: AprsViewFilter): AprsViewFilter {
  return {
    heard: state.heard,
    hiddenTypes: [...state.hiddenTypes],
    lastHeardMs: state.lastHeardMs,
  };
}

export function useAprsCardFilters(cardId: Ref<string | undefined>) {
  const defaults = defaultAprsViewFilter();
  const listFilter = ref<AprsViewFilter>(cloneViewFilter(defaults));
  const mapFilter = ref<AprsViewFilter>(cloneViewFilter(defaults));

  function load(): void {
    if (!import.meta.client) {
      return;
    }

    const state = readAprsFilterCardState(cardId.value, localStorage);

    listFilter.value = cloneViewFilter(state.list);
    mapFilter.value = cloneViewFilter(state.map);
  }

  function persist(): void {
    if (!import.meta.client || !cardId.value) {
      return;
    }

    writeAprsFilterCardState(
      cardId.value,
      {
        list: cloneViewFilter(listFilter.value),
        map: cloneViewFilter(mapFilter.value),
      },
      localStorage,
    );
  }

  watch(cardId, () => {
    load();
  }, { immediate: true });

  watch([listFilter, mapFilter], () => {
    persist();
  }, { deep: true });

  function bindViewFilter(source: Ref<AprsViewFilter>) {
    function typeShown(type: AprsStationType): boolean {
      return !source.value.hiddenTypes.includes(type);
    }

    function toggleType(type: AprsStationType): void {
      const hidden = source.value.hiddenTypes;

      if (hidden.includes(type)) {
        source.value = { ...source.value, hiddenTypes: hidden.filter((entry) => entry !== type) };
        return;
      }

      source.value = { ...source.value, hiddenTypes: [...hidden, type] };
    }

    function reset(): void {
      source.value = cloneViewFilter(defaultAprsViewFilter());
    }

    const hiddenTypes = computed({
      get: () => source.value.hiddenTypes,
      set: (value: AprsStationType[]) => {
        source.value = { ...source.value, hiddenTypes: [...value] };
      },
    });

    const heard = computed({
      get: () => source.value.heard,
      set: (value: AprsHeardFilter) => {
        source.value = { ...source.value, heard: value };
      },
    });

    const lastHeardMs = computed({
      get: () => source.value.lastHeardMs,
      set: (value: AprsLastHeardMs) => {
        source.value = { ...source.value, lastHeardMs: value };
      },
    });

    return {
      hiddenTypes,
      heard,
      lastHeardMs,
      typeShown,
      toggleType,
      reset,
    };
  }

  const listView = bindViewFilter(listFilter);
  const mapView = bindViewFilter(mapFilter);

  const typeChipItems = computed(() =>
    APRS_STATION_TYPES.map((key) => ({
      key,
      label: APRS_STATION_TYPE_LABEL[key],
      shape: mapAprsTypeShape(key),
    })),
  );

  return {
    listHiddenTypes: listView.hiddenTypes,
    listHeard: listView.heard,
    listLastHeardMs: listView.lastHeardMs,
    listTypeShown: listView.typeShown,
    listToggleType: listView.toggleType,
    listReset: listView.reset,
    mapHiddenTypes: mapView.hiddenTypes,
    mapHeard: mapView.heard,
    mapLastHeardMs: mapView.lastHeardMs,
    mapTypeShown: mapView.typeShown,
    mapToggleType: mapView.toggleType,
    mapReset: mapView.reset,
    typeChipItems,
    load,
  };
}

/** @deprecated Use {@link useAprsCardFilters}. */
export function useAprsCardTypeFilters(cardId: Ref<string | undefined>) {
  const filters = useAprsCardFilters(cardId);

  return {
    hiddenTypes: filters.listHiddenTypes,
    heard: filters.listHeard,
    typeShown: filters.listTypeShown,
    toggleType: filters.listToggleType,
    resetTypes: filters.listReset,
    typeChipItems: filters.typeChipItems,
    load: filters.load,
    mapHiddenTypes: filters.mapHiddenTypes,
    mapHeard: filters.mapHeard,
    mapLastHeardMs: filters.mapLastHeardMs,
  };
}