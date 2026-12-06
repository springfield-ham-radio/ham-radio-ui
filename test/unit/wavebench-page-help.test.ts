import { describe, expect, it } from 'vitest';
import { waveBenchPageHelp } from '../../app/utils/wavebench-page-help.ts';

describe('wavebench page help', () => {
  it('should describe each experiment for the page header help tooltip', () => {
    expect(waveBenchPageHelp('filters')).toContain('Lumped filter design');
    expect(waveBenchPageHelp('modulation')).toContain('sine wave');
  });
});
