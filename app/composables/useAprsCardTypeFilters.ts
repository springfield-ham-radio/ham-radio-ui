import {
  APRS_STATION_TYPE_LABEL,
  APRS_STATION_TYPES,
  DEFAULT_APRS_TYPE_FILTER_CARD,
  readAprsTypeFilterCardState,
  writeAprsTypeFilterCardState,
  type AprsHeardFilter,
  type AprsStationType,
} from '~/utils/aprs-type-filter';
import { mapAprsTypeShape } from '~/utils/map-marker-shapes';

export function useAprsCardTypeFilters(cardId: Ref<string | undefined>) {
  const hiddenTypes = ref<AprsStationType[]>([...DEFAULT_APRS_TYPE_FILTER_CARD.hiddenTypes]);
  const heard = ref<AprsHeardFilter>(DEFAULT_APRS_TYPE_FILTER_CARD.heard);

  function load(): void {
    if (!import.meta.client) {
      return;
    }

    const state = readAprsTypeFilterCardState(cardId.value, localStorage);

    hiddenTypes.value = [...state.hiddenTypes];
    heard.value = state.heard;
  }

  function persist(): void {
    if (!import.meta.client || !cardId.value) {
      return;
    }

    writeAprsTypeFilterCardState(cardId.value, { hiddenTypes: hiddenTypes.value, heard: heard.value }, localStorage);
  }

  watch(cardId, () => {
    load();
  }, { immediate: true });

  watch([hiddenTypes, heard], () => {
    persist();
  }, { deep: true });

  function typeShown(type: AprsStationType): boolean {
    return !hiddenTypes.value.includes(type);
  }

  function toggleType(type: AprsStationType): void {
    if (hiddenTypes.value.includes(type)) {
      hiddenTypes.value = hiddenTypes.value.filter((entry) => entry !== type);
      return;
    }

    hiddenTypes.value = [...hiddenTypes.value, type];
  }

  function resetTypes(): void {
    hiddenTypes.value = [];
  }

  const typeChipItems = computed(() =>
    APRS_STATION_TYPES.map((key) => ({
      key,
      label: APRS_STATION_TYPE_LABEL[key],
      shape: mapAprsTypeShape(key),
    })),
  );

  return {
    hiddenTypes,
    heard,
    typeShown,
    toggleType,
    resetTypes,
    typeChipItems,
    load,
  };
}