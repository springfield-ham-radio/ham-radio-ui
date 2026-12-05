import { describe, expect, it } from 'vitest';
import { NO_USER_VISIBLE_CHANGES } from '../../app/utils/release-notes.ts';
import {
  applyReleaseNotesEntry,
  chicagoDate,
  findReleasePullRequest,
  releaseNoteItems,
  releaseNotesEntry,
  releaseVersionFromTitle,
  type MergedPullRequest,
} from '../../scripts/release-notes-collect.ts';

const SEED = `# Release notes

User-facing changes in each HamBench release. Newest first.
`;

describe('releaseVersionFromTitle', () => {
  it('parses release-please titles', () => {
    expect(releaseVersionFromTitle('chore(main): release 3.33.1')).toBe('3.33.1');
    expect(releaseVersionFromTitle('chore: release 3.33.1')).toBeUndefined();
    expect(releaseVersionFromTitle('chore(main): release v3.33.1')).toBeUndefined();
    expect(releaseVersionFromTitle('feat: x')).toBeUndefined();
  });
});

describe('findReleasePullRequest', () => {
  it('finds the release-please pull request into main', () => {
    const pullRequests = [
      {
        number: 1,
        title: 'feat: x',
        headRefName: 'feature',
        baseRefName: 'main',
      },
      {
        number: 298,
        title: 'chore(main): release 3.33.1',
        headRefName: 'release-please--branches--main--components--ham-radio-ui',
        baseRefName: 'main',
      },
    ];

    expect(findReleasePullRequest(pullRequests)?.number).toBe(298);
    expect(findReleasePullRequest([])).toBeUndefined();
    expect(findReleasePullRequest([{ ...pullRequests[1], baseRefName: 'next' }])).toBeUndefined();
    expect(() =>
      findReleasePullRequest([
        pullRequests[1],
        { ...pullRequests[1], number: 299 },
      ]),
    ).toThrow(/expected one open/);
  });
});

describe('releaseNoteItems', () => {
  const pullRequests: MergedPullRequest[] = [
    {
      number: 10,
      body: '## Release note\n\nOlder note.',
      mergedAt: '2026-12-04T12:00:00Z',
      baseRefName: 'main',
      headRefName: 'feature-a',
    },
    {
      number: 11,
      body: '## Release note\n\nNewer note.',
      mergedAt: '2026-12-05T12:00:00Z',
      baseRefName: 'main',
      headRefName: 'feature-b',
    },
    {
      number: 12,
      body: '## Release note\n\nAlready tagged (#12)',
      mergedAt: '2026-12-06T12:00:00Z',
      baseRefName: 'main',
      headRefName: 'feature-c',
    },
    {
      number: 13,
      body: '## Release note\n\nnone',
      mergedAt: '2026-12-07T12:00:00Z',
      baseRefName: 'main',
      headRefName: 'feature-d',
    },
    {
      number: 14,
      body: null,
      mergedAt: '2026-12-08T12:00:00Z',
      baseRefName: 'main',
      headRefName: 'feature-e',
    },
    {
      number: 11,
      body: '## Release note\n\nDuplicate.',
      mergedAt: '2026-12-04T08:00:00Z',
      baseRefName: 'main',
      headRefName: 'feature-f',
    },
    {
      number: 298,
      body: '## Release note\n\nSkip release branch.',
      mergedAt: '2026-12-10T12:00:00Z',
      baseRefName: 'main',
      headRefName: 'release-please--branches--main--components--ham-radio-ui',
    },
  ];

  it('keeps only pull requests merged into main', () => {
    const note = '## Release note\n\nA change.';
    expect(
      releaseNoteItems([
        { number: 30, body: note, mergedAt: null, baseRefName: 'main', headRefName: 'open' },
        { number: 31, body: note, mergedAt: '2026-12-05T12:00:00Z', baseRefName: 'next', headRefName: 'x' },
      ]),
    ).toEqual([]);
  });

  it('sorts newest merged first and appends pull request refs', () => {
    expect(releaseNoteItems(pullRequests)).toEqual([
      'Already tagged (#12)',
      'Newer note. (#11)',
      'Older note. (#10)',
    ]);
  });

  const single = (body: string): MergedPullRequest[] => [
    { number: 20, body, mergedAt: '2026-12-05T12:00:00Z', baseRefName: 'main', headRefName: 'feature' },
  ];

  it('collects any note the pull request lint accepts', () => {
    expect(releaseNoteItems(single('## Release note\n\nUse the snake_case `name`.'))).toEqual([
      'Use the snake_case `name`. (#20)',
    ]);
    const longest = 'x'.repeat(400);
    expect(releaseNoteItems(single(`## Release note\n\n${longest}`))).toEqual([`${longest} (#20)`]);
  });

  it('fails and names the pull request for a bad note', () => {
    expect(() => releaseNoteItems(single('## Release note\n\nIntro.\n- a list'))).toThrow(
      /^PR #20 release note must not start a line/,
    );
  });
});

describe('releaseNotesEntry', () => {
  it('uses the no-user-visible bullet when empty', () => {
    expect(releaseNotesEntry('3.33.1', '2026-12-05', [])).toEqual({
      version: '3.33.1',
      date: '2026-12-05',
      items: [NO_USER_VISIBLE_CHANGES],
    });
  });
});

describe('chicagoDate', () => {
  it('formats America/Chicago calendar dates', () => {
    expect(chicagoDate(new Date('2026-12-06T03:00:00Z'))).toBe('2026-12-05');
    expect(chicagoDate(new Date('2026-12-06T07:00:00Z'))).toBe('2026-12-06');
    expect(chicagoDate(new Date('2026-07-06T12:00:00Z'))).toBe('2026-07-06');
  });
});

describe('applyReleaseNotesEntry', () => {
  it('adds a pending version and is idempotent', () => {
    const entry = releaseNotesEntry('3.33.1', '2026-12-05', []);
    const first = applyReleaseNotesEntry(SEED, entry, '3.33.0');
    const second = applyReleaseNotesEntry(first, entry, '3.33.0');
    expect(second).toBe(first);
  });

  it('keeps the old date when the bullets are unchanged', () => {
    const first = applyReleaseNotesEntry(SEED, releaseNotesEntry('3.33.1', '2026-12-05', []), '3.33.0');
    expect(applyReleaseNotesEntry(first, releaseNotesEntry('3.33.1', '2026-12-06', []), '3.33.0')).toBe(
      first,
    );
    const changed = applyReleaseNotesEntry(
      first,
      releaseNotesEntry('3.33.1', '2026-12-06', ['A change. (#5)']),
      '3.33.0',
    );
    expect(changed).toContain('## 3.33.1 (2026-12-06)\n\n- A change. (#5)\n');
    expect(changed).not.toContain('2026-12-05');
  });

  it('drops a bumped pending version', () => {
    const pending = applyReleaseNotesEntry(
      SEED,
      releaseNotesEntry('3.33.1', '2026-12-05', []),
      '3.33.0',
    );
    const bumped = applyReleaseNotesEntry(
      pending,
      releaseNotesEntry('3.34.0', '2026-12-10', ['New feature. (#9)']),
      '3.33.0',
    );
    expect(bumped).not.toContain('## 3.33.1');
    expect(bumped).toContain('## 3.34.0');
  });

  it('keeps a merged-and-tagged version when collecting the next release', () => {
    const shipped = applyReleaseNotesEntry(
      SEED,
      releaseNotesEntry('3.33.1', '2026-12-05', [NO_USER_VISIBLE_CHANGES]),
      '3.33.0',
    );
    const next = applyReleaseNotesEntry(
      shipped,
      releaseNotesEntry('3.33.2', '2026-12-06', ['Another fix. (#15)']),
      '3.33.1',
    );
    expect(next).toContain('## 3.33.1');
    expect(next).toContain('## 3.33.2');
  });
});