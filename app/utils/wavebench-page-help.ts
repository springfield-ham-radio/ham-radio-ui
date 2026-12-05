export type WaveBenchExperiment = 'filters' | 'modulation';

export function waveBenchPageHelp(experiment: WaveBenchExperiment): string {
  if (experiment === 'modulation') {
    return 'Start from the sine wave, pick a carrier, then write a tone into AM and FM on a CRT.';
  }

  return 'Lumped filter design — schematic, equations, Bode plots, and the same oscilloscope time view.';
}