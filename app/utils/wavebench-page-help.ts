export type WaveBenchExperiment = 'filters' | 'modulation';

const WAVEBENCH_PAGE_HELP: Record<WaveBenchExperiment, string> = {
  filters:
    'Lumped filter design — schematic, equations, Bode plots, and the same oscilloscope time view.',
  modulation:
    'Start from the sine wave, pick a carrier, then write a tone into AM and FM on a CRT.',
};

export function waveBenchPageHelp(experiment: WaveBenchExperiment): string {
  return WAVEBENCH_PAGE_HELP[experiment];
}
