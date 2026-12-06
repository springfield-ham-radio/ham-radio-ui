import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  formatReleaseBody,
  parseReleaseNotes,
} from '../app/utils/release-notes.ts';

/** Matches the pre-ADR static `releaseBody` in `release-tauri.yml`. */
export const PRE_ADR_STATIC_RELEASE_BODY =
  'See the assets to download this version and install.';

const filePath = resolve('RELEASE_NOTES.md');

export function stripReleaseTagPrefix(tag: string): string {
  const trimmed = tag.trim();

  return trimmed.startsWith('v') ? trimmed.slice(1) : trimmed;
}

function isEnoent(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as NodeJS.ErrnoException).code === 'ENOENT'
  );
}

export function releaseNotesBodyForTag(
  tag: string,
  readMarkdown: () => string,
): { ok: true; body: string } | { ok: false; message: string } {
  const version = stripReleaseTagPrefix(tag);

  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    return { ok: false, message: `Invalid release tag (expected vX.Y.Z or X.Y.Z): ${tag}` };
  }

  let markdown: string;

  try {
    markdown = readMarkdown();
  } catch (error) {
    if (isEnoent(error)) {
      return { ok: true, body: PRE_ADR_STATIC_RELEASE_BODY };
    }

    throw error;
  }

  const entry = parseReleaseNotes(markdown).find((candidate) => candidate.version === version);

  if (!entry) {
    return { ok: false, message: `RELEASE_NOTES.md has no entry for ${version}` };
  }

  return { ok: true, body: formatReleaseBody(entry) };
}

const executedPath = fileURLToPath(import.meta.url);
const argvScript = process.argv[1] ? resolve(process.argv[1]) : '';

if (argvScript === executedPath) {
  const tag = process.argv[2];

  if (!tag) {
    console.error('Usage: node scripts/release-notes-body.ts <tag>');
    process.exit(1);
  }

  const result = releaseNotesBodyForTag(tag, () => readFileSync(filePath, 'utf8'));

  if (!result.ok) {
    console.error(result.message);
    process.exit(1);
  }

  process.stdout.write(`${result.body}\n`);
  process.exit(0);
}
