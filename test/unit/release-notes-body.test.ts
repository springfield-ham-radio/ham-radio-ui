import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  NO_USER_VISIBLE_CHANGES,
  parseReleaseNotes,
} from '../../app/utils/release-notes.ts';
import {
  PRE_ADR_STATIC_RELEASE_BODY,
  releaseNotesBodyForTag,
  stripReleaseTagPrefix,
} from '../../scripts/release-notes-body.ts';

const repositoryRoot = fileURLToPath(new URL('../..', import.meta.url));
const scriptPath = join(repositoryRoot, 'scripts/release-notes-body.ts');

const SAMPLE = `# Release notes

User-facing changes in each HamBench release. Newest first.

## 3.33.1 (2026-12-05)

- ${NO_USER_VISIBLE_CHANGES}
`;

describe('stripReleaseTagPrefix', () => {
  it('removes a leading v', () => {
    expect(stripReleaseTagPrefix('v3.33.1')).toBe('3.33.1');
  });

  it('leaves a bare semver unchanged', () => {
    expect(stripReleaseTagPrefix('3.33.1')).toBe('3.33.1');
  });
});

describe('releaseNotesBodyForTag', () => {
  it('prints bullets when the version entry exists', () => {
    const result = releaseNotesBodyForTag('v3.33.1', () => SAMPLE);

    expect(result).toEqual({ ok: true, body: `- ${NO_USER_VISIBLE_CHANGES}` });
  });

  it('exits semantics: missing entry fails', () => {
    const result = releaseNotesBodyForTag('v0.0.0', () => SAMPLE);

    expect(result).toEqual({
      ok: false,
      message: 'RELEASE_NOTES.md has no entry for 0.0.0',
    });
  });

  it('uses the static string when the file is missing', () => {
    const enoent = Object.assign(new Error('ENOENT: no such file or directory'), {
      code: 'ENOENT',
    });
    const result = releaseNotesBodyForTag('v3.33.0', () => {
      throw enoent;
    });

    expect(result).toEqual({ ok: true, body: PRE_ADR_STATIC_RELEASE_BODY });
  });

  it('rethrows non-ENOENT read errors', () => {
    const error = Object.assign(new Error('permission denied'), { code: 'EACCES' });

    expect(() =>
      releaseNotesBodyForTag('v3.33.0', () => {
        throw error;
      }),
    ).toThrow('permission denied');
  });

  it('accepts a tag without the v prefix', () => {
    const result = releaseNotesBodyForTag('3.33.1', () => SAMPLE);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(parseReleaseNotes(SAMPLE)[0].items).toHaveLength(1);
      expect(result.body).toContain(NO_USER_VISIBLE_CHANGES);
    }
  });
});

describe('release-notes-body CLI', () => {
  it('runs against a real RELEASE_NOTES.md in a temp directory', () => {
    const workDirectory = mkdtempSync(join(tmpdir(), 'release-notes-body-'));

    try {
      writeFileSync(join(workDirectory, 'RELEASE_NOTES.md'), SAMPLE);

      const stdout = execFileSync('node', [scriptPath, 'v3.33.1'], {
        cwd: workDirectory,
        encoding: 'utf8',
      });

      expect(stdout.trimEnd()).toBe(`- ${NO_USER_VISIBLE_CHANGES}`);
    } finally {
      rmSync(workDirectory, { recursive: true, force: true });
    }
  });

  it('exits 1 when the entry is missing', () => {
    const workDirectory = mkdtempSync(join(tmpdir(), 'release-notes-body-'));

    try {
      writeFileSync(join(workDirectory, 'RELEASE_NOTES.md'), SAMPLE);

      expect(() =>
        execFileSync('node', [scriptPath, 'v0.0.0'], {
          cwd: workDirectory,
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'pipe'],
        }),
      ).toThrow();
    } finally {
      rmSync(workDirectory, { recursive: true, force: true });
    }
  });

  it('exits 0 with the static string when RELEASE_NOTES.md is absent', () => {
    const workDirectory = mkdtempSync(join(tmpdir(), 'release-notes-body-'));

    try {
      const stdout = execFileSync('node', [scriptPath, 'v3.33.0'], {
        cwd: workDirectory,
        encoding: 'utf8',
      });

      expect(stdout.trimEnd()).toBe(PRE_ADR_STATIC_RELEASE_BODY);
    } finally {
      rmSync(workDirectory, { recursive: true, force: true });
    }
  });
});
