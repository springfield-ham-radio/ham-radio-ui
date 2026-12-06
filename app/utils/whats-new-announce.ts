import { compareReleaseVersions } from '~/utils/release-notes';

export interface WhatsNewAnnounceInput {
  current: string;
  lastSeen: string | undefined;
  onboardingDone: boolean;
  onboardingOpen: boolean;
  currentHasUserFacingNotes: boolean;
}

export type WhatsNewAnnounceResult = { announce: boolean; record: boolean };

export function decideWhatsNewAnnouncement(input: WhatsNewAnnounceInput): WhatsNewAnnounceResult {
  if (input.onboardingOpen) {
    return { announce: false, record: false };
  }

  if (input.lastSeen === undefined) {
    return {
      announce: input.onboardingDone && input.currentHasUserFacingNotes,
      record: true,
    };
  }

  if (compareReleaseVersions(input.current, input.lastSeen) <= 0) {
    return { announce: false, record: false };
  }

  return {
    announce: input.currentHasUserFacingNotes,
    record: true,
  };
}
