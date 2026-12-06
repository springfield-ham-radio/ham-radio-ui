import releaseNotesMarkdown from '../../RELEASE_NOTES.md?raw';
import { parseReleaseNotes, type ReleaseNotesEntry } from '~/utils/release-notes';

export function releaseNotesHistory(): ReleaseNotesEntry[] {
  try {
    return parseReleaseNotes(releaseNotesMarkdown);
  } catch (error) {
    console.error('Failed to parse bundled RELEASE_NOTES.md', error);
    return [];
  }
}

export function releaseNotesFor(version: string): ReleaseNotesEntry | undefined {
  return releaseNotesHistory().find((entry) => entry.version === version);
}