import { NO_USER_VISIBLE_CHANGES, type ReleaseNotesEntry } from '~/utils/release-notes';

const PULL_REQUEST_SUFFIX = / \(#(\d+)\)$/;

export function releaseNotesEntryHasUserFacingNotes(entry: ReleaseNotesEntry | undefined): boolean {
  if (!entry || entry.items.length === 0) {
    return false;
  }

  return !(entry.items.length === 1 && entry.items[0] === NO_USER_VISIBLE_CHANGES);
}

export function releaseNotesBulletParts(text: string): { body: string; pullRequestNumber?: number } {
  const match = text.match(PULL_REQUEST_SUFFIX);

  if (!match) {
    return { body: text };
  }

  return {
    body: text.slice(0, match.index),
    pullRequestNumber: Number(match[1]),
  };
}

export const RELEASE_NOTES_PULL_REQUEST_BASE =
  'https://github.com/springfield-ham-radio/ham-radio-ui/pull/';
