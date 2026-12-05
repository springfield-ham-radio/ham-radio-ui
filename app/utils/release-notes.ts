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

const SEED_HEADER = `# Release notes

User-facing changes in each HamBench release. Newest first.
`;

const VERSION_HEADING =
  /^## (\d+\.\d+\.\d+) \((\d{4}-\d{2}-\d{2})\)\s*$/;
const BULLET_LINE = /^- (.+)$/;
const PULL_REQUEST_REF = / \(#\d+\)$/;
const MAX_NOTE_LENGTH = 400;

interface SectionScan {
  version: string;
  date: string;
  items: string[];
  headingLine: number;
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

  let firstHeading = -1;
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].startsWith('## ')) {
      firstHeading = index;
      break;
    }
  }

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

    const version = headingMatch[1];
    const date = headingMatch[2];
    const headingLine = index + 1;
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
      if (text === '') {
        errors.push(`line ${index + 1}: bullet text must not be empty`);
      } else {
        for (const error of noteErrors([text.replace(PULL_REQUEST_REF, '')])) {
          errors.push(`line ${index + 1}: bullet ${error}`);
        }
        items.push(text);
      }

      index += 1;
    }

    if (items.length === 0) {
      errors.push(`line ${headingLine}: version must have at least one bullet`);
    }

    sections.push({
      version,
      date,
      items,
      headingLine,
      startLine,
      endLine: index,
    });
  }

  const seen = new Set<string>();
  for (const section of sections) {
    if (seen.has(section.version)) {
      errors.push(
        `line ${section.headingLine}: duplicate version ${section.version}`,
      );
    }
    seen.add(section.version);
  }

  for (let sectionIndex = 0; sectionIndex < sections.length - 1; sectionIndex += 1) {
    const current = sections[sectionIndex];
    const next = sections[sectionIndex + 1];
    if (compareReleaseVersions(current.version, next.version) <= 0) {
      errors.push(
        `line ${next.headingLine}: versions must be newest first (${current.version} before ${next.version})`,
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
  if (lines.some((line) => /^([#>\-*+]|\d+[.)])/.test(line.trim()))) {
    errors.push('must not start a line with #, >, -, *, + or a list number like "1." or "1)"');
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

  return result.sections.map((section) => ({
    version: section.version,
    date: section.date,
    items: [...section.items],
  }));
}

export function validateReleaseNotes(markdown: string): string[] {
  return scanReleaseNotes(markdown).errors.map((message) => message);
}

export function formatReleaseNotes(entries: ReleaseNotesEntry[]): string {
  const parts = [SEED_HEADER.trimEnd(), ''];

  for (const entry of entries) {
    parts.push(`## ${entry.version} (${entry.date})`, '');
    for (const item of entry.items) {
      parts.push(`- ${item}`);
    }
    parts.push('');
  }

  return `${parts.join('\n').trimEnd()}\n`;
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
  const existingIndex = scanned.sections.findIndex(
    (section) => section.version === entry.version,
  );

  let outputLines: string[];

  if (existingIndex >= 0) {
    const section = scanned.sections[existingIndex];
    outputLines = [
      ...scanned.lines.slice(0, section.startLine),
      ...entryLines,
      ...scanned.lines.slice(section.endLine),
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
    return `${SEED_HEADER.trimEnd()}\n`;
  }

  return `${outputLines.join('\n')}\n`;
}

export function formatReleaseBody(entry: ReleaseNotesEntry): string {
  return entry.items.map((item) => `- ${item}`).join('\n');
}

function releaseNoteLines(body: string): string[] | undefined {
  const lines = normalizeNewlines(body).replace(/<!--[\s\S]*?-->/g, '').split('\n');
  const heading = lines.findIndex((line) => /^##\s+release\s+note\s*$/i.test(line.trim()));
  if (heading === -1) {
    return undefined;
  }

  const section: string[] = [];
  for (const line of lines.slice(heading + 1)) {
    // Tools such as the Cursor agent append an HTML footer after the last section.
    if (line.startsWith('## ') || line.trimStart().startsWith('<')) {
      break;
    }
    section.push(line);
  }

  const note = joinNoteLines(section);
  return note === '' || /^(none|n\/a)$/i.test(note) ? undefined : section;
}

export function collectNoteFromPullRequestBody(body: string): string | undefined {
  const lines = releaseNoteLines(body);
  return lines ? joinNoteLines(lines) : undefined;
}

export function validatePullRequestReleaseNote(body: string): string[] {
  const lines = releaseNoteLines(body);
  return lines ? noteErrors(lines).map((error) => `release note ${error}`) : [];
}

export function releaseNoteItemsEqual(
  left: string[],
  right: string[],
): boolean {
  if (left.length !== right.length) {
    return false;
  }

  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return false;
    }
  }

  return true;
}