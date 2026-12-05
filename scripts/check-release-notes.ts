import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  parseReleaseNotes,
  validateReleaseNotes,
} from '../app/utils/release-notes.ts';

const filePath = resolve('RELEASE_NOTES.md');

function readRequireVersion(argv: string[]): string | undefined {
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--require-version') {
      return argv[index + 1];
    }
    if (argument.startsWith('--require-version=')) {
      return argument.slice('--require-version='.length);
    }
  }

  return undefined;
}

const requireVersion = readRequireVersion(process.argv.slice(2));

if (
  requireVersion !== undefined &&
  !/^\d+\.\d+\.\d+$/.test(requireVersion)
) {
  console.error('release-notes:check requires --require-version X.Y.Z');
  process.exit(1);
}

let markdown: string;

try {
  markdown = readFileSync(filePath, 'utf8');
} catch {
  if (requireVersion) {
    console.error(
      `RELEASE_NOTES.md is missing; ${requireVersion} needs an entry`,
    );
    process.exit(1);
  }

  console.log('RELEASE_NOTES.md not found; nothing to check');
  process.exit(0);
}

const errors = validateReleaseNotes(markdown);

if (errors.length > 0) {
  for (const error of errors) {
    console.error(`RELEASE_NOTES.md:${error}`);
  }
  process.exit(1);
}

if (requireVersion) {
  const entries = parseReleaseNotes(markdown);
  const hasVersion = entries.some((entry) => entry.version === requireVersion);
  if (!hasVersion) {
    console.error(`RELEASE_NOTES.md has no entry for ${requireVersion}`);
    process.exit(1);
  }
}

const versionCount = parseReleaseNotes(markdown).length;
console.log(`RELEASE_NOTES.md is valid (${versionCount} versions)`);