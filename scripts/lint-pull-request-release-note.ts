import {
  collectNoteFromPullRequestBody,
  validatePullRequestReleaseNote,
} from '../app/utils/release-notes.ts';

const body = process.env.PR_BODY ?? '';
const errors = validatePullRequestReleaseNote(body);

if (errors.length > 0) {
  for (const error of errors) {
    console.error(`pull request ${error}`);
  }
  process.exit(1);
}

console.log(
  collectNoteFromPullRequestBody(body)
    ? 'pull request release note is valid'
    : 'pull request has no release note',
);
