import { afterEach, describe, expect, it, vi } from 'vitest';

const SAMPLE_MARKDOWN = `# Release notes

User-facing changes in each HamBench release. Newest first.

## 3.34.0 (2026-12-10)

- First note. (#10)

## 3.33.1 (2026-12-05)

- No user-visible changes in this release.
`;

describe('release notes history', () => {
  afterEach(() => {
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it('should parse bundled markdown into newest-first entries', async () => {
    vi.doMock('../../RELEASE_NOTES.md?raw', () => ({ default: SAMPLE_MARKDOWN }));

    const { releaseNotesHistory, releaseNotesFor, releaseNotesHaveUserFacingNotes } = await import(
      '../../app/utils/release-notes-history.ts'
    );

    expect(releaseNotesHistory()).toEqual([
      {
        version: '3.34.0',
        date: '2026-12-10',
        items: ['First note. (#10)'],
      },
      {
        version: '3.33.1',
        date: '2026-12-05',
        items: ['No user-visible changes in this release.'],
      },
    ]);
    expect(releaseNotesFor('3.34.0')?.version).toBe('3.34.0');
    expect(releaseNotesFor('9.9.9')).toBeUndefined();
    expect(releaseNotesHaveUserFacingNotes('3.34.0')).toBe(true);
    expect(releaseNotesHaveUserFacingNotes('3.33.1')).toBe(false);
  });

  it('should log and return an empty list when parsing fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    vi.doMock('../../RELEASE_NOTES.md?raw', () => ({ default: '## broken heading\n\n- item' }));

    const { releaseNotesHistory } = await import('../../app/utils/release-notes-history.ts');

    expect(releaseNotesHistory()).toEqual([]);
    expect(errorSpy).toHaveBeenCalled();
  });
});
