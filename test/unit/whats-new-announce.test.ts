import { describe, expect, it } from 'vitest';
import { decideWhatsNewAnnouncement } from '../../app/utils/whats-new-announce.ts';

function input(
  overrides: Partial<Parameters<typeof decideWhatsNewAnnouncement>[0]> = {},
): Parameters<typeof decideWhatsNewAnnouncement>[0] {
  return {
    current: '3.34.0',
    lastSeen: undefined,
    onboardingDone: true,
    onboardingOpen: false,
    currentHasUserFacingNotes: true,
    ...overrides,
  };
}

describe('decideWhatsNewAnnouncement', () => {
  it('should do nothing while onboarding is open', () => {
    expect(decideWhatsNewAnnouncement(input({ onboardingOpen: true }))).toEqual({
      announce: false,
      record: false,
    });
  });

  it('should record only on first run when onboarding is not done', () => {
    expect(
      decideWhatsNewAnnouncement(
        input({
          lastSeen: undefined,
          onboardingDone: false,
          currentHasUserFacingNotes: true,
        }),
      ),
    ).toEqual({
      announce: false,
      record: true,
    });
  });

  it('should announce and record on first run for an existing user with notes', () => {
    expect(decideWhatsNewAnnouncement(input({ lastSeen: undefined }))).toEqual({
      announce: true,
      record: true,
    });
  });

  it('should record without announcing on first run when notes are not user-facing', () => {
    expect(
      decideWhatsNewAnnouncement(
        input({
          lastSeen: undefined,
          currentHasUserFacingNotes: false,
        }),
      ),
    ).toEqual({
      announce: false,
      record: true,
    });
  });

  it('should do nothing when the current version is not newer than last seen', () => {
    expect(decideWhatsNewAnnouncement(input({ lastSeen: '3.34.0' }))).toEqual({
      announce: false,
      record: false,
    });

    expect(decideWhatsNewAnnouncement(input({ current: '3.33.0', lastSeen: '3.34.0' }))).toEqual({
      announce: false,
      record: false,
    });
  });

  it('should record silently when jumping ahead without user-facing notes', () => {
    expect(
      decideWhatsNewAnnouncement(
        input({
          lastSeen: '3.32.0',
          currentHasUserFacingNotes: false,
        }),
      ),
    ).toEqual({
      announce: false,
      record: true,
    });
  });

  it('should announce when jumping ahead with user-facing notes', () => {
    expect(
      decideWhatsNewAnnouncement(
        input({
          lastSeen: '3.32.0',
          currentHasUserFacingNotes: true,
        }),
      ),
    ).toEqual({
      announce: true,
      record: true,
    });
  });
});
