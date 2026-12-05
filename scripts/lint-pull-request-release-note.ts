import {
  collectNoteFromPullRequestBody,
  validatePullRequestReleaseNote,
} from '../app/utils/release-notes.ts';

const body = process.env.PR_BODY ?? '';

const note = collectNoteFromPullRequestBody(body);

if (!note) {
  process.exit(0);
}

const errors = validatePullRequestReleaseNote(note);

if (errors.length > 0) {
  for (const error of errors) {
    console.error(`pull request release note: ${error}`);
  }
  process.exit(1);
}

console.log('pull request release note is valid');