import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import {
  parseReleaseNotes,
  releaseNoteItemsEqual,
} from '../app/utils/release-notes.ts';
import {
  applyReleaseNotesEntry,
  chicagoDate,
  findReleasePullRequest,
  releaseNoteItems,
  releaseNotesEntry,
  releaseVersionFromTitle,
  type MergedPullRequest,
  type ReleasePullRequestRef,
} from './release-notes-collect.ts';

const GH_MAX_BUFFER = 10 * 1024 * 1024;
const MISSING_FILE_MESSAGE =
  'Release branch predates RELEASE_NOTES.md; re-run release-please after the next fix/feat merge';

const repository = process.env.GITHUB_REPOSITORY?.trim();
const releasePrInput = process.env.RELEASE_PR?.trim();
const githubOutput = process.env.GITHUB_OUTPUT;

if (!repository) {
  throw new Error('Set GITHUB_REPOSITORY to owner/name');
}

function gh(args: string[]): string {
  return execFileSync('gh', args, { encoding: 'utf8', maxBuffer: GH_MAX_BUFFER });
}

function git(args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: GH_MAX_BUFFER });
}

function writeOutput(name: string, value: string): void {
  if (!githubOutput) {
    return;
  }

  const delimiter = `ghadelim_${name}_${Math.random().toString(36).slice(2)}`;
  appendFileSync(
    githubOutput,
    `${name}<<${delimiter}\n${value}\n${delimiter}\n`,
  );
}

function loadReleasePullRequest(): ReleasePullRequestRef {
  if (releasePrInput) {
    const raw = gh([
      'pr',
      'view',
      releasePrInput,
      '--repo',
      repository,
      '--json',
      'number,title,headRefName,baseRefName,state',
    ]);
    const pullRequest = JSON.parse(raw) as ReleasePullRequestRef & { state: string };

    if (pullRequest.state !== 'OPEN') {
      throw new Error(`pull request #${pullRequest.number} is not open`);
    }

    const match = findReleasePullRequest([pullRequest]);
    if (!match) {
      throw new Error(`pull request #${pullRequest.number} is not a release pull request`);
    }

    return match;
  }

  const raw = gh([
    'pr',
    'list',
    '--repo',
    repository,
    '--state',
    'open',
    '--base',
    'main',
    '--json',
    'number,title,headRefName,baseRefName',
    '--limit',
    '100',
  ]);

  const pullRequests = JSON.parse(raw) as ReleasePullRequestRef[];
  const match = findReleasePullRequest(pullRequests);

  if (!match) {
    console.log('No open release-please pull request; nothing to collect');
    writeOutput('changed', 'false');
    process.exit(0);
  }

  return match;
}

function mergedPullRequestsSinceTag(lastTag: string): MergedPullRequest[] {
  const shas = git([
    'rev-list',
    '--first-parent',
    `${lastTag}..origin/main`,
  ])
    .trim()
    .split('\n')
    .filter((sha) => sha.length > 0);

  const results: MergedPullRequest[] = [];

  for (const sha of shas) {
    const raw = gh(['api', `repos/${repository}/commits/${sha}/pulls`]);
    const pulls = JSON.parse(raw) as Array<{
      number: number;
      body: string | null;
      merged_at: string | null;
      head: { ref: string };
      base: { ref: string };
    }>;

    for (const pull of pulls) {
      if (!pull.merged_at || pull.base.ref !== 'main') {
        continue;
      }

      results.push({
        number: pull.number,
        body: pull.body,
        mergedAt: pull.merged_at,
        headRefName: pull.head.ref,
      });
    }
  }

  return results;
}

const releasePullRequest = loadReleasePullRequest();
const version = releaseVersionFromTitle(releasePullRequest.title);

if (!version) {
  throw new Error(
    `release pull request title must look like "chore(main): release X.Y.Z"; got "${releasePullRequest.title}"`,
  );
}

git(['fetch', '--tags', 'origin', 'main', releasePullRequest.headRefName]);
git(['checkout', '-B', releasePullRequest.headRefName, `origin/${releasePullRequest.headRefName}`]);

const packageVersion = JSON.parse(readFileSync('package.json', 'utf8')).version as string;
if (packageVersion !== version) {
  throw new Error(
    `release pull request version mismatch: title has ${version}, package.json has ${packageVersion}`,
  );
}

if (!existsSync('RELEASE_NOTES.md')) {
  throw new Error(MISSING_FILE_MESSAGE);
}

let lastTag: string;

try {
  lastTag = git([
    'describe',
    '--tags',
    '--abbrev=0',
    '--match',
    'v[0-9]*',
    '--exclude',
    '*-*',
    'origin/main',
  ]).trim();
} catch {
  throw new Error('could not find a stable release tag on main');
}

const lastReleasedVersion = lastTag.replace(/^v/, '');
const pullRequests = mergedPullRequestsSinceTag(lastTag);
const items = releaseNoteItems(pullRequests);
const entry = releaseNotesEntry(version, chicagoDate(new Date()), items);

const current = readFileSync('RELEASE_NOTES.md', 'utf8');
const existingEntries = parseReleaseNotes(current);
const existing = existingEntries.find((candidate) => candidate.version === version);
const contentUnchanged =
  existing !== undefined && releaseNoteItemsEqual(existing.items, entry.items);

let next = current;

if (!contentUnchanged) {
  next = applyReleaseNotesEntry(current, entry, lastReleasedVersion);
}

writeOutput('version', version);
writeOutput('branch', releasePullRequest.headRefName);

if (next === current) {
  console.log(`RELEASE_NOTES.md already has the ${version} entry; no commit`);
  writeOutput('changed', 'false');
  process.exit(0);
}

writeFileSync('RELEASE_NOTES.md', next);
writeOutput('changed', 'true');
console.log(`Collected release notes for ${version}:`);
for (const item of entry.items) {
  console.log(`- ${item}`);
}