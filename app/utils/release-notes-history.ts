import releaseNotesMarkdown from '../../RELEASE_NOTES.md?raw';
import { NO_USER_VISIBLE_CHANGES, parseReleaseNotes, type ReleaseNotesEntry } from '~/utils/release-notes';

function parseBundledReleaseNotes(markdown: string): ReleaseNotesEntry[] {
  try {
    return parseReleaseNotes(markdown);
  } catch (error) {
    console.error('Failed to parse bundled RELEASE_NOTES.md', error);
    return [];
  }
}

const bundledReleaseNotesHistory = parseBundledReleaseNotes(releaseNotesMarkdown);

export function releaseNotesHistory(): ReleaseNotesEntry[] {
  return bundledReleaseNotesHistory;
}

export function releaseNotesFor(version: string): ReleaseNotesEntry | undefined {
  return bundledReleaseNotesHistory.find((entry) => entry.version === version);
}

export function releaseNotesHaveUserFacingNotes(version: string): boolean {
  const entry = releaseNotesFor(version);

  if (!entry || entry.items.length === 0) {
    return false;
  }

  return !(entry.items.length === 1 && entry.items[0] === NO_USER_VISIBLE_CHANGES);
}
