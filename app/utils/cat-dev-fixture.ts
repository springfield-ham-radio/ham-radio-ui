import { createCatSerialLog } from '~/utils/cat-serial-log';
import type { CatLiveRadio } from '~/composables/useCat';

/** Dev-only live CAT snapshot for landing `tab=cat` screenshots. */
export function catDevFixtureLiveRadio(port: string): CatLiveRadio {
  return {
    port,
    busy: false,
    error: null,
    radio: {
      name: 'TM-D710A',
      manufacturer: 'Kenwood',
      model: 'tm-d710a',
    },
    status: {
      radioIdentity: 'TM-D710',
      dualBand: true,
      modes: ['FM', 'DV'],
      powers: ['LOW', 'MID', 'HIGH'],
      controlBand: 0,
      transmitting: false,
      vfos: [
        {
          band: 0,
          label: 'A',
          frequencyHz: 146_520_000,
          mode: 'FM',
          power: 'HIGH',
          modes: ['FM', 'DV'],
          signal: 7,
          busy: true,
        },
        {
          band: 1,
          label: 'B',
          frequencyHz: 446_000_000,
          mode: 'FM',
          power: 'MID',
          modes: ['FM'],
          signal: 4,
          busy: false,
        },
      ],
    },
    serialLog: createCatSerialLog().snapshot(),
  };
}