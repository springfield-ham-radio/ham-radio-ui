import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  collectNoteFromPullRequestBody,
  compareReleaseVersions,
  formatReleaseBody,
  formatReleaseNotes,
  NO_USER_VISIBLE_CHANGES,
  parsePendingUpdateReleaseNotes,
  parseReleaseNotes,
  PRE_ADR_STATIC_RELEASE_BODY,
  ReleaseNotesFormatError,
  removeVersionEntry,
  upsertVersionEntry,
  validatePullRequestReleaseNote,
  validateReleaseNotes,
} from '../../app/utils/release-notes.ts';

const SEED = `# Release notes

User-facing changes in each HamBench release. Newest first.
`;

describe('parseReleaseNotes', () => {
  it('parses the seed as an empty list', () => {
    expect(parseReleaseNotes(SEED)).toEqual([]);
  });

  it('parses two entries in file order', () => {
    const markdown = `${SEED}
## 3.34.0 (2026-12-10)

- First change. (#284)

## 3.33.1 (2026-12-05)

- Second change. (#281)
`;
    expect(parseReleaseNotes(markdown)).toEqual([
      { version: '3.34.0', date: '2026-12-10', items: ['First change. (#284)'] },
      { version: '3.33.1', date: '2026-12-05', items: ['Second change. (#281)'] },
    ]);
  });

  it('ignores preamble before the first version heading', () => {
    const markdown = `Random intro

## 3.34.0 (2026-12-10)

- A change.
`;
    expect(parseReleaseNotes(markdown)).toEqual([
      { version: '3.34.0', date: '2026-12-10', items: ['A change.'] },
    ]);
  });

  it('accepts CRLF and trailing spaces on headings', () => {
    const markdown = `## 3.34.0 (2026-12-10)   \r\n\r\n- A change.\r\n`;
    expect(parseReleaseNotes(markdown)).toEqual([
      { version: '3.34.0', date: '2026-12-10', items: ['A change.'] },
    ]);
  });

  it('throws on invalid input', () => {
    expect(() => parseReleaseNotes('## 3.33.1\n\n- broken')).toThrow(
      ReleaseNotesFormatError,
    );
  });
});

describe('validateReleaseNotes', () => {
  it('accepts the seed', () => {
    expect(validateReleaseNotes(SEED)).toEqual([]);
  });

  it('reports bad version headings', () => {
    expect(
      validateReleaseNotes(`${SEED}\n## 3.33.1\n\n- one`),
    ).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^line \d+: version heading must look like/),
      ]),
    );
    expect(
      validateReleaseNotes(`${SEED}\n## v3.33.1 (2026-12-05)\n\n- one`),
    ).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^line \d+: version heading must look like/),
      ]),
    );
  });

  it('rejects nested headings and malformed bullets', () => {
    const nested = `${SEED}
## 3.33.1 (2026-12-05)

### Fixes

- one
`;
    expect(validateReleaseNotes(nested)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^line \d+: no headings inside a version section/),
      ]),
    );

    const duplicate = `${SEED}
## 3.33.1 (2026-12-05)

- one

## 3.33.1 (2026-12-06)

- two
`;
    expect(validateReleaseNotes(duplicate)).toEqual(
      expect.arrayContaining([expect.stringMatching(/duplicate version/)]),
    );

    const outOfOrder = `${SEED}
## 3.33.1 (2026-12-05)

- one

## 3.34.0 (2026-12-06)

- two
`;
    expect(validateReleaseNotes(outOfOrder)).toEqual(
      expect.arrayContaining([expect.stringMatching(/newest first/)]),
    );
  });

  it('rejects wrapped, nested, stray, and empty bullet lines', () => {
    const section = (body: string) =>
      validateReleaseNotes(`${SEED}\n## 3.33.1 (2026-12-05)\n\n- one\n${body}\n`);
    for (const body of ['  wrapped continuation', '  - nested', 'Stray prose.', '- ']) {
      expect(section(body)).toEqual([
        'line 8: expected a single-line bullet starting with "- "',
      ]);
    }
    expect(validateReleaseNotes(`${SEED}\n## 3.33.1 (2026-12-05)\n\n`)).toEqual([
      'line 5: version must have at least one bullet',
    ]);
  });

  it('applies the note rule to bullets', () => {
    const bullet = (text: string) =>
      validateReleaseNotes(`${SEED}\n## 3.33.1 (2026-12-05)\n\n- ${text}\n`);

    for (const text of ['# heading', '> quote', '+ item', '* item', '1. step', '2) step', '10. step']) {
      expect(bullet(text)).toEqual([expect.stringMatching(/^line 7: bullet must not start a line/)]);
    }
    expect(bullet('Press <kbd>Enter</kbd>.')).toEqual([expect.stringMatching(/HTML tags/)]);
    expect(bullet('Press <kbd>Enter.')).toEqual([expect.stringMatching(/HTML tags/)]);
    expect(bullet('See ![logo] here.')).toEqual([expect.stringMatching(/images or links/)]);
    expect(bullet('See [docs](https://example.com).')).toEqual([expect.stringMatching(/images or links/)]);
    expect(bullet('Run ```yarn``` now.')).toEqual([expect.stringMatching(/code fences/)]);
    expect(bullet('3.5 kHz steps now work.')).toEqual([]);
    expect(bullet('x'.repeat(401))).toEqual([expect.stringMatching(/at most 400 characters/)]);
    expect(bullet('x'.repeat(400))).toEqual([]);
    expect(bullet(`${'x'.repeat(400)} (#306)`)).toEqual([]);
  });

  it('allows plain text the note rule does not reject', () => {
    const markdown = `${SEED}
## 3.33.1 (2026-12-05)

- Use the snake_case name, *star* text and \`cmd\` (with parentheses). (#284)
- Signal is 3 > 2 and 1 < 2, see [brackets].
`;
    expect(validateReleaseNotes(markdown)).toEqual([]);
  });
});

describe('formatReleaseNotes', () => {
  it('formats the seed when empty', () => {
    expect(formatReleaseNotes([])).toBe(SEED);
  });

  it('keeps RELEASE_NOTES.md valid and seeded', () => {
    const content = readFileSync(resolve('RELEASE_NOTES.md'), 'utf8');
    expect(validateReleaseNotes(content)).toEqual([]);
    expect(content.startsWith(SEED)).toBe(true);
  });

  it('round-trips canonical input', () => {
    const markdown = `${SEED}
## 3.34.0 (2026-12-10)

- First. (#1)

## 3.33.1 (2026-12-05)

- Second. (#2)
`;
    expect(formatReleaseNotes(parseReleaseNotes(markdown))).toBe(markdown);
  });
});

describe('upsertVersionEntry', () => {
  it('inserts into the seed after the intro', () => {
    const entry = {
      version: '3.33.1',
      date: '2026-12-05',
      items: [NO_USER_VISIBLE_CHANGES],
    };
    const result = upsertVersionEntry(SEED, entry);
    expect(parseReleaseNotes(result)).toEqual([entry]);
  });

  it('replaces an existing version idempotently', () => {
    const entry = {
      version: '3.33.1',
      date: '2026-12-05',
      items: ['Updated text. (#12)'],
    };
    const base = upsertVersionEntry(SEED, entry);
    const again = upsertVersionEntry(base, entry);
    expect(again).toBe(base);
    expect((base.match(/## 3.33.1/g) ?? []).length).toBe(1);
  });

  it('keeps older hand-edited entries when inserting a newer version', () => {
    const older = {
      version: '3.33.0',
      date: '2026-12-04',
      items: ['Hand edited.'],
    };
    const base = upsertVersionEntry(SEED, older);
    const newer = upsertVersionEntry(base, {
      version: '3.34.0',
      date: '2026-12-10',
      items: ['Fresh change. (#4)'],
    });
    expect(parseReleaseNotes(newer)).toEqual([
      { version: '3.34.0', date: '2026-12-10', items: ['Fresh change. (#4)'] },
      older,
    ]);
  });

  it('rejects a non-newest insert', () => {
    const base = upsertVersionEntry(SEED, {
      version: '3.34.0',
      date: '2026-12-10',
      items: ['Top.'],
    });
    expect(() =>
      upsertVersionEntry(base, {
        version: '3.33.1',
        date: '2026-12-05',
        items: ['Too old.'],
      }),
    ).toThrow(ReleaseNotesFormatError);
  });
});

describe('removeVersionEntry', () => {
  it('removes only the requested version', () => {
    const markdown = `${SEED}
## 3.34.0 (2026-12-10)

- Top.

## 3.33.1 (2026-12-05)

- Bottom.
`;
    const result = removeVersionEntry(markdown, '3.34.0');
    expect(parseReleaseNotes(result)).toEqual([
      { version: '3.33.1', date: '2026-12-05', items: ['Bottom.'] },
    ]);
  });

  it('returns the input unchanged when the version is missing', () => {
    expect(removeVersionEntry(SEED, '9.9.9')).toBe(SEED);
  });
});

describe('formatReleaseBody', () => {
  it('prints bullets only', () => {
    const entry = {
      version: '3.33.1',
      date: '2026-12-05',
      items: [NO_USER_VISIBLE_CHANGES],
    };
    expect(formatReleaseBody(entry)).toBe(`- ${NO_USER_VISIBLE_CHANGES}`);
  });
});

describe('collectNoteFromPullRequestBody', () => {
  it('returns undefined for missing or empty sections', () => {
    expect(collectNoteFromPullRequestBody('')).toBeUndefined();
    expect(collectNoteFromPullRequestBody('## Summary\n\nNo release note.')).toBeUndefined();
    expect(
      collectNoteFromPullRequestBody('## Release note\n\n'),
    ).toBeUndefined();
    expect(
      collectNoteFromPullRequestBody(
        '## Release note\n\n<!-- template comment -->',
      ),
    ).toBeUndefined();
    expect(collectNoteFromPullRequestBody('## Release note\n\nnone')).toBeUndefined();
    expect(collectNoteFromPullRequestBody('## Release note\n\nNone')).toBeUndefined();
    expect(collectNoteFromPullRequestBody('## Release note\n\n n/a ')).toBeUndefined();
    expect(collectNoteFromPullRequestBody('## Release note\n\nN/A')).toBeUndefined();
    expect(
      collectNoteFromPullRequestBody('## Release note\n\nnone\n\nCloses #303'),
    ).toBeUndefined();
    expect(
      collectNoteFromPullRequestBody('## Release note\n\nN/A Closes #1'),
    ).toBeUndefined();
  });

  it('collects notes whose first word is not an opt-out', () => {
    expect(
      collectNoteFromPullRequestBody(
        '## Release note\n\nNonexistent channels no longer crash.',
      ),
    ).toBe('Nonexistent channels no longer crash.');
    expect(
      collectNoteFromPullRequestBody('## Release note\n\nFix none handling.'),
    ).toBe('Fix none handling.');
  });

  it('joins lines with single spaces and strips HTML comments', () => {
    const body = `## Release note

<!-- template
comment -->
  First sentence.
Second   sentence.

## Testing
`;
    expect(collectNoteFromPullRequestBody(body)).toBe('First sentence. Second   sentence.');
    expect(collectNoteFromPullRequestBody(body.replace(/\n/g, '\r\n'))).toBe(
      'First sentence. Second   sentence.',
    );
  });

  const CURSOR_FOOTER = `<!-- CURSOR_AGENT_PR_BODY_END -->

<div><a href="https://cursor.com/agents/bc-74c8b62a-3eaf-560e-9ec0-1a64d27706e0?cursor_ref=pr_footer&cursor_cta=open_in_web"><picture><source media="(prefers-color-scheme: dark)" srcset="https://cursor.com/assets/images/open-in-web-dark.png"><img alt="Open in Web" width="114" height="28" src="https://cursor.com/assets/images/open-in-web-dark.png"></picture></a>&nbsp;</div>
`;

  it('ends the section cleanly at the Cursor PR footer', () => {
    const body = `<!-- CURSOR_AGENT_PR_BODY_BEGIN -->\n## Release note\n\nShipped a fix.\n${CURSOR_FOOTER}`;
    expect(collectNoteFromPullRequestBody(body)).toBe('Shipped a fix.');
    expect(validatePullRequestReleaseNote(body)).toEqual([]);
    const none = `## Release note\n\nnone\n${CURSOR_FOOTER}`;
    expect(collectNoteFromPullRequestBody(none)).toBeUndefined();
    expect(validatePullRequestReleaseNote(none)).toEqual([]);
  });

  it('ends the section at a heading, ---, an unclosed comment, <div or <details', () => {
    for (const end of ['## Summary', '### Details', '# Title', '---', '<!-- unclosed', '<div>', '<details>', '<DETAILS open>']) {
      const body = `## Release note\n\nVisible change.\n${end}\nMore text.\n`;
      expect(collectNoteFromPullRequestBody(body)).toBe('Visible change.');
    }
  });

  it('matches the Release note heading in any case', () => {
    for (const heading of ['## Release Note', '## RELEASE NOTE', '##  release note ']) {
      expect(collectNoteFromPullRequestBody(`${heading}\n\nVisible change.`)).toBe('Visible change.');
    }
  });

  it('reads a note written below the template comment', () => {
    const template = readFileSync(resolve('.github/pull_request_template.md'), 'utf8');
    expect(collectNoteFromPullRequestBody(`${template}\nVisible change.\n`)).toBe('Visible change.');
  });

  it('keeps other HTML in the note so the lint can reject it', () => {
    const body = '## Release note\n\n<b>New</b> thing\n';
    expect(collectNoteFromPullRequestBody(body)).toBe('<b>New</b> thing');
    expect(validatePullRequestReleaseNote(body)).toEqual([expect.stringMatching(/HTML tags/)]);
  });
});

describe('validatePullRequestReleaseNote', () => {
  const lint = (note: string) => validatePullRequestReleaseNote(`## Release note\n\n${note}\n`);

  it('allows plain text with underscores, stars, parentheses, and single backticks', () => {
    expect(lint('Use _test_ and *star* (really) with `cmd`.')).toEqual([]);
  });

  it('ignores bodies with no note', () => {
    expect(validatePullRequestReleaseNote('')).toEqual([]);
    expect(lint('none')).toEqual([]);
    expect(lint('N/A')).toEqual([]);
    expect(lint('<!-- untouched -->')).toEqual([]);
  });

  it('rejects markdown block markers at the start of any line', () => {
    for (const marker of ['>', '-', '*', '+', '1.', '1)', '10.']) {
      expect(lint(`First sentence.\n${marker} second line`)).toEqual([
        expect.stringMatching(/^release note must not start a line/),
      ]);
    }
  });

  it('rejects "10. foo" and "1) foo" as list items', () => {
    for (const note of ['10. foo', '1) foo']) {
      expect(lint(note)).toEqual([expect.stringMatching(/^release note must not start a line/)]);
    }
  });

  it('allows a number that is not a list marker', () => {
    expect(lint('3.5 kHz steps now work.')).toEqual([]);
    expect(lint('Steps are finer.\n3.5 kHz is the new default.')).toEqual([]);
  });

  it('rejects "<b>New</b> thing" and a leading <span>', () => {
    expect(lint('<b>New</b> thing')).toEqual([expect.stringMatching(/HTML tags/)]);
    expect(lint('<span>New</span> thing')).toEqual([expect.stringMatching(/HTML tags/)]);
  });

  it('rejects HTML tags, images, links, and code fences', () => {
    expect(lint('A <b>bold</b> change.')).toEqual([expect.stringMatching(/HTML tags/)]);
    expect(lint('A line<br> break.')).toEqual([expect.stringMatching(/HTML tags/)]);
    expect(lint('A change</b>.')).toEqual([expect.stringMatching(/HTML tags/)]);
    expect(lint('See ![logo] here.')).toEqual([expect.stringMatching(/images or links/)]);
    expect(lint('See [link](https://example.com).')).toEqual([expect.stringMatching(/images or links/)]);
    expect(lint('Run ```yarn``` now.')).toEqual([expect.stringMatching(/code fences/)]);
  });

  it('counts the 400-character limit after joining lines', () => {
    expect(lint(`${'x'.repeat(200)}\n${'y'.repeat(199)}`)).toEqual([]);
    expect(lint(`${'x'.repeat(200)}\n${'y'.repeat(200)}`)).toEqual([
      expect.stringMatching(/at most 400 characters/),
    ]);
  });
});

describe('compareReleaseVersions', () => {
  it('compares numeric versions', () => {
    expect(compareReleaseVersions('3.10.0', '3.9.9')).toBe(1);
    expect(compareReleaseVersions('3.9.9', '3.9.9')).toBe(0);
    expect(() => compareReleaseVersions('v3.0.0', '3.0.0')).toThrow(
      ReleaseNotesFormatError,
    );
  });
});

describe('pull request template', () => {
  it('contains a release note section with no collected note by default', () => {
    const template = readFileSync(
      resolve('.github/pull_request_template.md'),
      'utf8',
    );
    expect(template).toContain('## Release note');
    expect(collectNoteFromPullRequestBody(template)).toBeUndefined();
  });
});

describe('parsePendingUpdateReleaseNotes', () => {
  const entry = {
    version: '3.36.0',
    date: '2026-12-18',
    items: ['Faster channel search. (#305)', 'Bug fix for SWR logs.'],
  };

  it('parses formatReleaseBody bullets-only output', () => {
    expect(parsePendingUpdateReleaseNotes(formatReleaseBody(entry))).toEqual(entry.items);
  });

  it('parses a full version section', () => {
    const markdown = `${SEED}
## ${entry.version} (${entry.date})

- ${entry.items[0]}
- ${entry.items[1]}
`;
    expect(parsePendingUpdateReleaseNotes(markdown)).toEqual(entry.items);
  });

  it('returns undefined for the pre-ADR static string', () => {
    expect(parsePendingUpdateReleaseNotes(PRE_ADR_STATIC_RELEASE_BODY)).toBeUndefined();
  });

  it('returns undefined for a single NO_USER_VISIBLE_CHANGES bullet', () => {
    expect(parsePendingUpdateReleaseNotes(`- ${NO_USER_VISIBLE_CHANGES}`)).toBeUndefined();
  });

  it('returns undefined for empty, missing, and whitespace', () => {
    expect(parsePendingUpdateReleaseNotes(undefined)).toBeUndefined();
    expect(parsePendingUpdateReleaseNotes(null)).toBeUndefined();
    expect(parsePendingUpdateReleaseNotes('')).toBeUndefined();
    expect(parsePendingUpdateReleaseNotes('   \n  ')).toBeUndefined();
  });

  it('returns undefined for non-bullet text and parse failures', () => {
    expect(parsePendingUpdateReleaseNotes('Not a release note.')).toBeUndefined();
    expect(parsePendingUpdateReleaseNotes('## bad heading\n\n- still invalid')).toBeUndefined();
  });
});
