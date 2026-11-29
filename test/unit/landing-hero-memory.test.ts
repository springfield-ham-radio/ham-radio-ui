import { describe, expect, it } from 'vitest';
import { memoryMapFromConfig } from '../../app/utils/radio-catalog-db.ts';
import {
  applyLandingHeroChannelEdit,
  interleaveLandingBandChannelSources,
  landingBandMixHasVhfAndUhf,
  landingHeroEditedName,
  LANDING_HERO_CHANNEL_NUMBER,
  programLandingRadioMemory,
} from '../../app/utils/landing-hero-memory.ts';
import {
  clearLandingDevFixtureCacheForTests,
  landingRadioMemoryChannelSources,
} from '../../app/utils/landing-dev-fixture.ts';
import { landingTmD710FixtureConfig, landingTmD710FixtureMemory } from '../../app/utils/landing-tm-d710-dev-fixture.ts';
import {
  isRadioMemoryHistoryUnsaved,
  undoLabelForHistory,
} from '../../app/utils/radio-memory-history.ts';

describe('landing hero memory', () => {
  it('interleaves 2 m and 70 cm sources from the Austin library', () => {
    clearLandingDevFixtureCacheForTests();
    const sources = landingRadioMemoryChannelSources();

    expect(landingBandMixHasVhfAndUhf(sources)).toBe(true);

    const interleaved = interleaveLandingBandChannelSources(sources);
    const vhf = interleaved.filter(
      (row) => row.receiveFrequency !== undefined && row.receiveFrequency >= 144_000_000 && row.receiveFrequency <= 148_000_000,
    );
    const uhf = interleaved.filter(
      (row) => row.receiveFrequency !== undefined && row.receiveFrequency >= 420_000_000 && row.receiveFrequency <= 450_000_000,
    );

    expect(vhf.length).toBeGreaterThan(0);
    expect(uhf.length).toBeGreaterThan(0);
    expect(interleaved.length).toBeGreaterThanOrEqual(15);

    for (let index = 1; index < Math.min(6, interleaved.length); index += 2) {
      const previous = interleaved[index - 1];
      const current = interleaved[index];
      const previousIsVhf =
        previous.receiveFrequency !== undefined &&
        previous.receiveFrequency >= 144_000_000 &&
        previous.receiveFrequency <= 148_000_000;
      const currentIsUhf =
        current.receiveFrequency !== undefined &&
        current.receiveFrequency >= 420_000_000 &&
        current.receiveFrequency <= 450_000_000;

      if (previousIsVhf) {
        expect(currentIsUhf).toBe(true);
      }
    }
  });

  it('records a hero name edit on radioChannel with undo available', () => {
    const config = landingTmD710FixtureConfig();
    const memoryMap = memoryMapFromConfig(config);
    const { program } = landingTmD710FixtureMemory(config);
    const sources = landingRadioMemoryChannelSources();
    const programmed = programLandingRadioMemory(program, sources, memoryMap);
    const { edited, history, channelNumber } = applyLandingHeroChannelEdit(programmed, memoryMap);

    expect(channelNumber).toBe(LANDING_HERO_CHANNEL_NUMBER);

    const row = edited.channels.find((channel) => channel.channelNumber === channelNumber);

    expect(row).toBeDefined();
    expect(typeof row!.radioChannel).toBe('object');

    const radioChannel = row!.radioChannel as { name: string };

    expect(radioChannel.name).toBe(landingHeroEditedName(memoryMap));
    expect(isRadioMemoryHistoryUnsaved(history)).toBe(true);
    expect(undoLabelForHistory(history)).toBeDefined();
  });
});