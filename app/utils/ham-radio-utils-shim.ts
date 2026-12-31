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
  memoryMapChannelDisplayLabel,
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
export { applyExtracts } from '../../node_modules/@springfield/ham-radio-utils/dist/framing/extract.js';
export {
  numberToBytes,
  parseLiteralByte,
} from '../../node_modules/@springfield/ham-radio-utils/dist/framing/byte-tokens.js';
export {
  decodeInteger,
  encodeInteger,
  integerTypeWidth,
  parsePlaceholderToken,
} from '../../node_modules/@springfield/ham-radio-utils/dist/framing/placeholders.js';
export {
  applyTransformsDecode,
  applyTransformsEncode,
} from '../../node_modules/@springfield/ham-radio-utils/dist/framing/transforms.js';
export {
  computeChecksum,
  crcRocksoft,
  createFrameCodec,
  selfTestAllPresets,
} from '../../node_modules/@springfield/ham-radio-utils/dist/framing/index.js';
export {
  checksumByteSize,
  resolveCrcParameters,
  selfTestChecksum,
} from '../../node_modules/@springfield/ham-radio-utils/dist/framing/checksums.js';
export { FrameDecodeError, PlaceholderRangeError } from '../../node_modules/@springfield/ham-radio-utils/dist/framing/errors.js';
export { default as licenseClasses } from '../../node_modules/@springfield/ham-radio-utils/dist/db/license-classes.json' with { type: 'json' };
export { default as bands } from '../../node_modules/@springfield/ham-radio-utils/dist/db/bands.json' with { type: 'json' };

import { toHexWords } from '../../node_modules/@springfield/ham-radio-utils/dist/utils/to-hex-words.js';

export function formatChannel(channelNumber: number, data: Uint8Array | number[]): string {
  return `${String(channelNumber).padStart(2, ' ')} : ${toHexWords(data)}`;
}
