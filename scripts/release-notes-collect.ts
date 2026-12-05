import {
  collectNoteFromPullRequestBody,
  compareReleaseVersions,
  NO_USER_VISIBLE_CHANGES,
  parseReleaseNotes,
  removeVersionEntry,
  type ReleaseNotesEntry,
  upsertVersionEntry,
  validatePullRequestReleaseNote,
} from '../app/utils/release-notes.ts';

export interface ReleasePullRequestRef {
  number: number;
  title: string;
  headRefName: string;
  baseRefName: string;
}

export interface MergedPullRequest {
  number: number;
  body: string | null;
  mergedAt: string | null;
  baseRefName: string;
  headRefName: string;
}

const RELEASE_TITLE = /^chore\(main\): release (\d+\.\d+\.\d+)$/;

export function releaseVersionFromTitle(title: string): string | undefined {
  const match = RELEASE_TITLE.exec(title.trim());
  return match?.[1];
}

export function findReleasePullRequest(
  pullRequests: ReleasePullRequestRef[],
): ReleasePullRequestRef | undefined {
  const matches = pullRequests.filter(
    (pullRequest) =>
      pullRequest.headRefName.startsWith('release-please--') &&
      pullRequest.baseRefName === 'main',
  );

  if (matches.length === 0) {
    return undefined;
  }

  if (matches.length > 1) {
    throw new Error(
      `expected one open release-please pull request, found ${matches.length}`,
    );
  }

  return matches[0];
}

export function releaseNoteItems(pullRequests: MergedPullRequest[]): string[] {
  const sorted = pullRequests
    .filter(
      (pullRequest) =>
        pullRequest.mergedAt !== null &&
        pullRequest.baseRefName === 'main' &&
        !pullRequest.headRefName.startsWith('release-please--'),
    )
    .sort((left, right) => (right.mergedAt ?? '').localeCompare(left.mergedAt ?? ''));

  const seen = new Set<number>();
  const items: string[] = [];

  for (const pullRequest of sorted) {
    if (seen.has(pullRequest.number)) {
      continue;
    }
    seen.add(pullRequest.number);

    const body = pullRequest.body ?? '';
    const errors = validatePullRequestReleaseNote(body);
    if (errors.length > 0) {
      throw new Error(`PR #${pullRequest.number} ${errors.join('; ')}`);
    }

    const note = collectNoteFromPullRequestBody(body);
    if (note) {
      items.push(/\(#\d+\)$/.test(note) ? note : `${note} (#${pullRequest.number})`);
    }
  }

  return items;
}

export function releaseNotesEntry(
  version: string,
  date: string,
  items: string[],
): ReleaseNotesEntry {
  return {
    version,
    date,
    items: items.length > 0 ? items : [NO_USER_VISIBLE_CHANGES],
  };
}

export function chicagoDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Chicago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function applyReleaseNotesEntry(
  markdown: string,
  entry: ReleaseNotesEntry,
  lastReleasedVersion: string,
): string {
  let result = markdown;
  const existing = parseReleaseNotes(markdown);

  for (const versionEntry of existing) {
    if (
      versionEntry.version !== entry.version &&
      compareReleaseVersions(versionEntry.version, lastReleasedVersion) > 0
    ) {
      result = removeVersionEntry(result, versionEntry.version);
    }
  }

  // The heading date only moves when the bullets change.
  const current = existing.find((versionEntry) => versionEntry.version === entry.version);
  if (current && current.items.join('\n') === entry.items.join('\n')) {
    return result;
  }

  return upsertVersionEntry(result, entry);
}