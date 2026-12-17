import { describe, expect, it } from 'vitest';
import {
  formatVersionWithOptionalCommit,
  headerVersionBadgeLabel,
  headerVersionBadgeTooltip,
  preferencesLocalVersionLabel,
} from '../../app/utils/app-version-label.ts';

describe('app-version-label', () => {
  it('formats version and commit with a middle dot when commit is present', () => {
    expect(formatVersionWithOptionalCommit('3.35.0', 'abc1234')).toBe('3.35.0 · abc1234');
  });

  it('omits the commit segment when commit is empty', () => {
    expect(formatVersionWithOptionalCommit('3.35.0', '')).toBe('3.35.0');
    expect(formatVersionWithOptionalCommit('3.35.0', '   ')).toBe('3.35.0');
  });

  it('uses Local for non-release header badges and v-prefix for release builds', () => {
    expect(headerVersionBadgeLabel(false, '3.35.0')).toBe('Local');
    expect(headerVersionBadgeLabel(true, '3.35.0')).toBe('v3.35.0');
  });

  it('builds header tooltips and preferences labels for local builds', () => {
    expect(headerVersionBadgeTooltip('3.35.0', 'abc1234')).toBe('Local build · 3.35.0 · abc1234');
    expect(headerVersionBadgeTooltip('3.35.0', '')).toBe('Local build · 3.35.0');
    expect(preferencesLocalVersionLabel('HamBench', '3.35.0', 'abc1234')).toBe(
      'HamBench Local (3.35.0 · abc1234)',
    );
    expect(preferencesLocalVersionLabel('HamBench', '3.35.0', '')).toBe('HamBench Local (3.35.0)');
  });
});
