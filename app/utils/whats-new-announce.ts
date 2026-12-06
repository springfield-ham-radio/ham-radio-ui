import { compareReleaseVersions, ReleaseNotesFormatError } from '~/utils/release-notes';

export interface WhatsNewAnnounceInput {
  current: string;
  lastSeen: string | undefined;
  onboardingDone: boolean;
  onboardingOpen: boolean;
  currentHasUserFacingNotes: boolean;
}

export type WhatsNewAnnounceResult = { announce: boolean; record: boolean };

function compareVersionsSafe(left: string, right: string): number | undefined {
  try {
    return compareReleaseVersions(left, right);
  } catch (error) {
    if (error instanceof ReleaseNotesFormatError) {
      return undefined;
    }

    throw error;
  }
}

export function decideWhatsNewAnnouncement(input: WhatsNewAnnounceInput): WhatsNewAnnounceResult {
  if (input.onboardingOpen) {
    return { announce: false, record: false };
  }

  if (input.lastSeen !== undefined) {
    const compared = compareVersionsSafe(input.current, input.lastSeen);

    if (compared !== undefined && compared <= 0) {
      return { announce: false, record: false };
    }
  }

  if (input.lastSeen === undefined) {
    return {
      announce: input.onboardingDone && input.currentHasUserFacingNotes,
      record: true,
    };
  }

  if (!input.currentHasUserFacingNotes) {
    return { announce: false, record: true };
  }

  return { announce: true, record: true };
}