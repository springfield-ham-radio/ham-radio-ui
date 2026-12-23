import { Frequency, RadioToneType } from '@springfield/ham-radio-api';
import type { RadioProgram } from '@springfield/ham-radio-api';
import { createEmptyMemoryImage, decodeRadioProgram, encodeRadioProgram, memoryImageSize } from '@springfield/ham-radio-utils';
import type { LoadedRadioConfig } from '~/utils/radio-catalog-db';
import { addToRadioFixtureConfig } from '~/utils/add-to-radio-dev-radio';
import { programLibraryChannelsIntoSlots } from '~/utils/channel-edit';
import tmD710Driver from '../../test/fixtures/kenwood/tm-d710a-driver-config.json' with { type: 'json' };
import tmD710Map from '../../test/fixtures/kenwood/tm-d710a-settings.json' with { type: 'json' };
import uvk5StockMap from '../../test/fixtures/quansheng/uvk5-stock.json' with { type: 'json' };

export const DRIVER_CODEC_FIXTURE_MODEL = 'dev-driver-codec-tmd710a';
export const DRIVER_CODEC_EMPTY_MODEL = 'dev-driver-codec-uvk5';

export function driverCodecFixtureConfig(): LoadedRadioConfig {
  const base = addToRadioFixtureConfig();

  return {
    ...base,
    id: {
      ...base.id,
      model: DRIVER_CODEC_FIXTURE_MODEL,
      name: 'TM-D710A',
      manufacturer: 'Kenwood',
    },
    memoryMap: tmD710Map,
    memoryConfig: tmD710Driver.memoryConfig,
    capabilities: {
      ...(base.capabilities ?? {}),
      liveControl: true,
      aprsReceive: true,
    },
  };
}

export function driverCodecEmptyFixtureConfig(): LoadedRadioConfig {
  const base = addToRadioFixtureConfig();

  return {
    ...base,
    id: {
      ...base.id,
      model: DRIVER_CODEC_EMPTY_MODEL,
      name: 'UV-K5',
      manufacturer: 'Quansheng',
    },
    memoryMap: uvk5StockMap,
    capabilities: base.capabilities,
  };
}

export function driverCodecFixtureMemory(config: LoadedRadioConfig): {
  memory: Uint8Array;
  program: RadioProgram;
} {
  const memoryMap = config.memoryMap;
  const memoryConfig = config.memoryConfig;

  if (!memoryMap || !memoryConfig) {
    throw new Error('driver codec fixture requires memoryMap and memoryConfig');
  }

  const memory = createEmptyMemoryImage(memoryImageSize(memoryConfig));
  const emptyProgram = decodeRadioProgram(memoryMap, memory, memoryConfig);
  const assignment = programLibraryChannelsIntoSlots(
    [
      {
        name: 'PTOWNV',
        receiveFrequency: Frequency(145_150_000),
        transmitFrequency: Frequency(144_550_000),
        receiveTone: { tone: 0, type: RadioToneType.CTCSS },
        transmitTone: { tone: 0, type: RadioToneType.CTCSS },
      },
    ],
    [1],
    memoryMap,
  );

  const settings = { ...emptyProgram.settings };

  if (Array.isArray(settings.pm0)) {
    const copy = [...settings.pm0];

    if (copy[0] && typeof copy[0] === 'object' && !Array.isArray(copy[0])) {
      copy[0] = { ...(copy[0] as Record<string, unknown>), pf1key: 'WX CH' };
    }

    settings.pm0 = copy;
  }

  encodeRadioProgram(
    memoryMap,
    {
      channels: assignment.programmed,
      settings,
    },
    memory,
    memoryConfig,
  );

  return {
    memory,
    program: decodeRadioProgram(memoryMap, memory, memoryConfig),
  };
}

/** UV-K5 EEPROM for an idle “empty settings” driver screenshot (no TM-D710A map). */
export function driverCodecEmptyFixtureMemory(config: LoadedRadioConfig): {
  memory: Uint8Array;
  program: RadioProgram;
} {
  const memoryMap = config.memoryMap;
  const memoryConfig = config.memoryConfig;

  if (!memoryMap || !memoryConfig) {
    throw new Error('driver codec empty fixture requires memoryMap and memoryConfig');
  }

  const memory = createEmptyMemoryImage(memoryImageSize(memoryConfig));

  return {
    memory,
    program: decodeRadioProgram(memoryMap, memory, memoryConfig),
  };
}