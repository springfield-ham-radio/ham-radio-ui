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
      modes: ['FM', 'AM'],
      powers: ['High', 'Mid', 'Low'],
      controlBand: 0,
      transmitting: false,
      vfos: [
        {
          band: 0,
          label: 'A',
          frequencyHz: 146_940_000,
          mode: 'FM',
          power: 'High',
          modes: ['FM', 'AM'],
          signal: 7,
          busy: true,
        },
        {
          band: 1,
          label: 'B',
          frequencyHz: 144_390_000,
          mode: 'FM',
          power: 'Low',
          modes: ['FM', 'AM'],
          signal: 2,
          busy: false,
        },
      ],
    },
    serialLog: createCatSerialLog().snapshot(),
  };
}

/**
 * Which writes the landing CAT seed still needs. Each write changes reactive state the
 * seed reads, so a seed that always writes re-triggers itself without end.
 */
export function catDevFixtureSeedPlan(input: {
  port: string | undefined;
  cardCatPort: string | undefined;
  livePorts: readonly string[];
}): { bindPort: boolean; seedRadio: boolean } {
  const port = input.port;

  if (!port) {
    return { bindPort: false, seedRadio: false };
  }

  return {
    bindPort: input.cardCatPort !== port,
    seedRadio: !input.livePorts.includes(port),
  };
}
