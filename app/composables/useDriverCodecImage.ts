import type { RadioMemoryMap, RadioProgram, RadioSettings } from '@springfield/ham-radio-api';
import { bindingsToChannels, decodeMemoryMap } from '@springfield/ham-radio-utils';
import type { Ref } from 'vue';
import { memoryMapFromConfig } from '~/utils/radio-catalog-db';

export function useDriverCodecImage(modelId: Ref<string | undefined>) {
  const { configurations, memory, activeRadioId } = useRadio();

  const selectedConfig = computed(() => {
    const id = modelId.value;

    if (!id) {
      return undefined;
    }

    return configurations.value.find((config) => String(config.id.model) === id);
  });

  const fullMemoryMap = computed<RadioMemoryMap | undefined>(() =>
    selectedConfig.value ? memoryMapFromConfig(selectedConfig.value) : undefined,
  );

  const memoryConfig = computed(() => selectedConfig.value?.memoryConfig);

  const contents = computed<Uint8Array | undefined>(() => {
    if (!memory.value || !activeRadioId.value || String(activeRadioId.value.model) !== modelId.value) {
      return undefined;
    }

    return memory.value;
  });

  const decoded = computed<RadioSettings | undefined>(() => {
    if (!fullMemoryMap.value || !contents.value || !memoryConfig.value) {
      return undefined;
    }

    try {
      return markRaw(decodeMemoryMap(fullMemoryMap.value, contents.value, memoryConfig.value));
    } catch {
      return undefined;
    }
  });

  const programmedChannels = computed(() => {
    if (!fullMemoryMap.value || !decoded.value) {
      return [];
    }

    return bindingsToChannels(fullMemoryMap.value, decoded.value);
  });

  const programPreview = computed<RadioProgram | undefined>(() => {
    if (!decoded.value) {
      return undefined;
    }

    return {
      channels: programmedChannels.value,
      settings: decoded.value,
    };
  });

  return {
    selectedConfig,
    fullMemoryMap,
    memoryConfig,
    contents,
    decoded,
    programmedChannels,
    programPreview,
    imageReady: computed(() => Boolean(contents.value)),
  };
}