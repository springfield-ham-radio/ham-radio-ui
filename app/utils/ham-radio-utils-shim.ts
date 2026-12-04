export { toHexWords } from '../../node_modules/@springfield/ham-radio-utils/dist/utils/to-hex-words.js';
export { BandPlan } from '../../node_modules/@springfield/ham-radio-utils/dist/utils/band-plan.js';
export { operatorClassToLicenseClassId } from '../../node_modules/@springfield/ham-radio-utils/dist/utils/operator-class-mapper.js';
export {
  decodeMemoryMap,
  encodeMemoryMap,
  parseSeekAddress,
  radioAddressToBufferOffset,
  structInstanceAddress,
} from '../../node_modules/@springfield/ham-radio-utils/dist/memory/memory-map-codec.js';
export {
  isSpecialChannelIndex,
  memoryMapChannelRecordCount,
  memoryMapRegularChannelCapacity,
  memoryMapSpecialChannelLabel,
} from '../../node_modules/@springfield/ham-radio-utils/dist/memory/memory-map-specials.js';
export {
  bindingsToChannels,
  decodeRadioProgram,
  encodeRadioProgram,
  programToChannelSettings,
  settingsWithoutChannels,
} from '../../node_modules/@springfield/ham-radio-utils/dist/memory/memory-map-channels.js';
export {
  collectChannelMemoryMapUiFields,
  collectMemoryMapUiFields,
  displayUnitsToStored,
  formatMemoryMapFieldValue,
  groupMemoryMapUiFields,
  memoryMapStorageOffset,
  storedUnitsToDisplay,
} from '../../node_modules/@springfield/ham-radio-utils/dist/memory/memory-map-ui.js';
export type { RadioMemoryMapUiField } from '../../node_modules/@springfield/ham-radio-utils/dist/memory/memory-map-ui.js';
export {
  createEmptyMemoryImage,
  createMemoryMapCodec,
  memoryImageSize,
  MemoryMapRadioCodec,
} from '../../node_modules/@springfield/ham-radio-utils/dist/memory/memory-map-radio-codec.js';
export { default as licenseClasses } from '../../node_modules/@springfield/ham-radio-utils/dist/db/license-classes.json' with { type: 'json' };
export { default as bands } from '../../node_modules/@springfield/ham-radio-utils/dist/db/bands.json' with { type: 'json' };

import { toHexWords } from '../../node_modules/@springfield/ham-radio-utils/dist/utils/to-hex-words.js';

export function formatChannel(channelNumber: number, data: Uint8Array | number[]): string {
  return `${String(channelNumber).padStart(2, ' ')} : ${toHexWords(data)}`;
}
