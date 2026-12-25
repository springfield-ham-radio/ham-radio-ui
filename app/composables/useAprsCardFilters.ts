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

    function setHeard(heard: AprsHeardFilter): void {
      source.value = { ...source.value, heard };
    }

    function setLastHeardMs(lastHeardMs: AprsLastHeardMs): void {
      source.value = { ...source.value, lastHeardMs };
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
      filter: source,
      hiddenTypes,
      heard,
      lastHeardMs,
      typeShown,
      toggleType,
      setHeard,
      setLastHeardMs,
      reset,
    };
  }

  const list = bindViewFilter(listFilter);
  const map = bindViewFilter(mapFilter);

  const typeChipItems = computed(() =>
    APRS_STATION_TYPES.map((key) => ({
      key,
      label: APRS_STATION_TYPE_LABEL[key],
      shape: mapAprsTypeShape(key),
    })),
  );

  return {
    list,
    map,
    typeChipItems,
    load,
  };
}

/** @deprecated Use {@link useAprsCardFilters}. */
export function useAprsCardTypeFilters(cardId: Ref<string | undefined>) {
  const { list, map, typeChipItems, load } = useAprsCardFilters(cardId);

  return {
    hiddenTypes: list.hiddenTypes,
    heard: list.heard,
    typeShown: list.typeShown,
    toggleType: list.toggleType,
    resetTypes: () => list.reset(),
    typeChipItems,
    load,
    mapHiddenTypes: map.hiddenTypes,
    mapHeard: map.heard,
    mapLastHeardMs: map.lastHeardMs,
  };
}