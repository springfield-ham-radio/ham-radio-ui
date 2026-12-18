export interface ReleaseNotesEntry {
  version: string;
  date: string;
  items: string[];
}

export class ReleaseNotesFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReleaseNotesFormatError';
  }
}

export const NO_USER_VISIBLE_CHANGES = 'No user-visible changes in this release.';

/** Matches the pre-ADR static `releaseBody` in `release-tauri.yml`. */
export const PRE_ADR_STATIC_RELEASE_BODY =
  'See the assets to download this version and install.';

const SYNTHETIC_PENDING_VERSION = '0.0.0';
const SYNTHETIC_PENDING_DATE = '1970-01-01';

const SEED_HEADER = '# Release notes\n\nUser-facing changes in each HamBench release. Newest first.';

const VERSION_HEADING = /^## (\d+\.\d+\.\d+) \((\d{4}-\d{2}-\d{2})\)$/;
const BULLET_LINE = /^- (.+)$/;
const PULL_REQUEST_REF = / \(#\d+\)$/;
const MAX_NOTE_LENGTH = 400;
// Complete HTML comments are stripped before this runs, so <!-- only matches an
// unclosed comment. <div and <details cover footers that tools append to PR bodies.
const SECTION_END = /^(#|---$|<!--|<div|<details)/i;
const RELEASE_NOTE_OPT_OUT = /^(none|n\/a)$/i;

interface SectionScan {
  version: string;
  date: string;
  items: string[];
  startLine: number;
  endLine: number;
}

interface ScanResult {
  lines: string[];
  preambleEnd: number;
  sections: SectionScan[];
  errors: string[];
}

function normalizeNewlines(text: string): string {
  return text.replace(/\r\n/g, '\n');
}

function scanReleaseNotes(markdown: string): ScanResult {
  const lines = normalizeNewlines(markdown).split('\n');
  const errors: string[] = [];
  const sections: SectionScan[] = [];

  const firstHeading = lines.findIndex((line) => line.startsWith('## '));
  const preambleEnd = firstHeading === -1 ? lines.length : firstHeading;
  let index = preambleEnd;

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trimEnd();
    const headingMatch = VERSION_HEADING.exec(trimmed);

    if (!headingMatch) {
      if (line.startsWith('## ')) {
        errors.push(
          `line ${index + 1}: version heading must look like "## 1.2.3 (2026-12-05)"`,
        );
      } else if (line.startsWith('#')) {
        errors.push(`line ${index + 1}: no headings inside a version section`);
      }
      index += 1;
      continue;
    }

    const [, version, date] = headingMatch;
    const startLine = index;
    index += 1;

    const items: string[] = [];
    while (index < lines.length && !lines[index].startsWith('## ')) {
      const sectionLine = lines[index];
      const sectionTrimmed = sectionLine.trimEnd();

      if (sectionTrimmed === '') {
        index += 1;
        continue;
      }

      if (sectionTrimmed.startsWith('#')) {
        errors.push(`line ${index + 1}: no headings inside a version section`);
        index += 1;
        continue;
      }

      const bulletMatch = BULLET_LINE.exec(sectionTrimmed);
      if (!bulletMatch) {
        errors.push(
          `line ${index + 1}: expected a single-line bullet starting with "- "`,
        );
        index += 1;
        continue;
      }

      const text = bulletMatch[1].trim();
      for (const error of noteErrors([text.replace(PULL_REQUEST_REF, '')])) {
        errors.push(`line ${index + 1}: bullet ${error}`);
      }
      items.push(text);

      index += 1;
    }

    if (items.length === 0) {
      errors.push(`line ${startLine + 1}: version must have at least one bullet`);
    }

    sections.push({ version, date, items, startLine, endLine: index });
  }

  const seen = new Set<string>();
  for (const section of sections) {
    if (seen.has(section.version)) {
      errors.push(
        `line ${section.startLine + 1}: duplicate version ${section.version}`,
      );
    }
    seen.add(section.version);
  }

  for (let sectionIndex = 0; sectionIndex < sections.length - 1; sectionIndex += 1) {
    const current = sections[sectionIndex];
    const next = sections[sectionIndex + 1];
    if (compareReleaseVersions(current.version, next.version) <= 0) {
      errors.push(
        `line ${next.startLine + 1}: versions must be newest first (${current.version} before ${next.version})`,
      );
    }
  }

  return { lines, preambleEnd, sections, errors };
}

function joinNoteLines(lines: string[]): string {
  return lines
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join(' ');
}

function noteErrors(lines: string[]): string[] {
  const errors: string[] = [];
  if (lines.some((line) => /^([#>\-*+]|\d+[.)]\s)/.test(line.trim()))) {
    errors.push('must not start a line with #, >, -, *, + or a list number like "1. " or "1) "');
  }

  const note = joinNoteLines(lines);
  if (/<[a-zA-Z/]/.test(note)) {
    errors.push('must not contain HTML tags');
  }
  if (note.includes('![') || note.includes('](')) {
    errors.push('must not contain markdown images or links');
  }
  if (note.includes('```')) {
    errors.push('must not contain ``` code fences');
  }
  if (note.length > MAX_NOTE_LENGTH) {
    errors.push(`must be at most ${MAX_NOTE_LENGTH} characters`);
  }

  return errors;
}

export function compareReleaseVersions(left: string, right: string): number {
  const parse = (value: string): [number, number, number] => {
    const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value);
    if (!match) {
      throw new ReleaseNotesFormatError(`invalid version "${value}"`);
    }
    return [Number(match[1]), Number(match[2]), Number(match[3])];
  };

  const leftParts = parse(left);
  const rightParts = parse(right);

  for (let index = 0; index < 3; index += 1) {
    if (leftParts[index] !== rightParts[index]) {
      return leftParts[index] > rightParts[index] ? 1 : -1;
    }
  }

  return 0;
}

export function parseReleaseNotes(markdown: string): ReleaseNotesEntry[] {
  const result = scanReleaseNotes(markdown);
  if (result.errors.length > 0) {
    throw new ReleaseNotesFormatError(result.errors[0]);
  }

  return result.sections.map(({ version, date, items }) => ({ version, date, items }));
}

export function validateReleaseNotes(markdown: string): string[] {
  return scanReleaseNotes(markdown).errors;
}

export function formatReleaseNotes(entries: ReleaseNotesEntry[]): string {
  return `${[SEED_HEADER, '', ...entries.flatMap(formatEntrySection)].join('\n').trimEnd()}\n`;
}

function formatEntrySection(entry: ReleaseNotesEntry): string[] {
  return [
    `## ${entry.version} (${entry.date})`,
    '',
    ...entry.items.map((item) => `- ${item}`),
    '',
  ];
}

export function upsertVersionEntry(
  markdown: string,
  entry: ReleaseNotesEntry,
): string {
  const scanned = scanReleaseNotes(markdown);
  if (scanned.errors.length > 0) {
    throw new ReleaseNotesFormatError(scanned.errors[0]);
  }

  const entryLines = formatEntrySection(entry);
  const existing = scanned.sections.find((section) => section.version === entry.version);

  let outputLines: string[];

  if (existing) {
    outputLines = [
      ...scanned.lines.slice(0, existing.startLine),
      ...entryLines,
      ...scanned.lines.slice(existing.endLine),
    ];
  } else if (scanned.sections.length > 0) {
    const first = scanned.sections[0];
    if (compareReleaseVersions(entry.version, first.version) <= 0) {
      throw new ReleaseNotesFormatError(
        `new version ${entry.version} must be newer than ${first.version}`,
      );
    }

    outputLines = [
      ...scanned.lines.slice(0, scanned.preambleEnd),
      ...(scanned.preambleEnd < scanned.lines.length &&
      scanned.lines[scanned.preambleEnd].trim() !== ''
        ? ['']
        : []),
      ...entryLines,
      ...scanned.lines.slice(scanned.preambleEnd),
    ];
  } else {
    outputLines = [...scanned.lines];
    if (outputLines.length > 0 && outputLines[outputLines.length - 1].trim() !== '') {
      outputLines.push('');
    }
    outputLines.push(...entryLines);
  }

  const next = outputLines.join('\n');
  const validationErrors = validateReleaseNotes(next);
  if (validationErrors.length > 0) {
    throw new ReleaseNotesFormatError(validationErrors[0]);
  }

  return next.endsWith('\n') ? next : `${next}\n`;
}

export function removeVersionEntry(markdown: string, version: string): string {
  const scanned = scanReleaseNotes(markdown);
  if (scanned.errors.length > 0) {
    throw new ReleaseNotesFormatError(scanned.errors[0]);
  }

  const section = scanned.sections.find((candidate) => candidate.version === version);
  if (!section) {
    return markdown;
  }

  let outputLines = [
    ...scanned.lines.slice(0, section.startLine),
    ...scanned.lines.slice(section.endLine),
  ];

  while (outputLines.length > 0 && outputLines[outputLines.length - 1].trim() === '') {
    outputLines.pop();
  }

  if (outputLines.length === 0) {
    return `${SEED_HEADER}\n`;
  }

  return `${outputLines.join('\n')}\n`;
}

export function formatReleaseBody(entry: ReleaseNotesEntry): string {
  return entry.items.map((item) => `- ${item}`).join('\n');
}

function synthesizeReleaseNotesEntry(body: string): string {
  return `## ${SYNTHETIC_PENDING_VERSION} (${SYNTHETIC_PENDING_DATE})\n\n${body}`;
}

function isBulletsOnlyBody(text: string): boolean {
  const lines = normalizeNewlines(text)
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== '');

  return lines.length > 0 && lines.every((line) => BULLET_LINE.test(line));
}

function pendingUpdateBulletsFromMarkdown(markdown: string): string[] | undefined {
  try {
    const entries = parseReleaseNotes(markdown);
    if (entries.length === 0) {
      return undefined;
    }

    const items = entries[0].items;
    if (items.length === 1 && items[0] === NO_USER_VISIBLE_CHANGES) {
      return undefined;
    }

    return items;
  } catch {
    return undefined;
  }
}

/**
 * Map updater `notes` / `update.body` text to display bullets, or `undefined` when
 * there is nothing user-visible to show.
 */
export function parsePendingUpdateReleaseNotes(body: string | null | undefined): string[] | undefined {
  if (body == null) {
    return undefined;
  }

  const trimmed = body.trim();
  if (trimmed === '' || trimmed === PRE_ADR_STATIC_RELEASE_BODY) {
    return undefined;
  }

  const direct = pendingUpdateBulletsFromMarkdown(trimmed);
  if (direct !== undefined) {
    return direct;
  }

  if (isBulletsOnlyBody(trimmed)) {
    return pendingUpdateBulletsFromMarkdown(synthesizeReleaseNotesEntry(trimmed));
  }

  return undefined;
}

function releaseNoteLines(body: string): string[] | undefined {
  const lines = normalizeNewlines(body).replace(/<!--[\s\S]*?-->/g, '').split('\n');
  const heading = lines.findIndex((line) => /^##\s+release\s+note\s*$/i.test(line.trim()));
  if (heading === -1) {
    return undefined;
  }

  const section: string[] = [];
  for (const line of lines.slice(heading + 1)) {
    if (SECTION_END.test(line.trim())) {
      break;
    }
    section.push(line);
  }

  const note = joinNoteLines(section);
  const firstWord = note.trim().split(/\s+/)[0] ?? '';
  return note === '' || RELEASE_NOTE_OPT_OUT.test(firstWord) ? undefined : section;
}

export function collectNoteFromPullRequestBody(body: string): string | undefined {
  const lines = releaseNoteLines(body);
  return lines ? joinNoteLines(lines) : undefined;
}

export function validatePullRequestReleaseNote(body: string): string[] {
  const lines = releaseNoteLines(body);
  return lines ? noteErrors(lines).map((error) => `release note ${error}`) : [];
}
