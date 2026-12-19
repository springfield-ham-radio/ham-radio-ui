import { describe, expect, it } from 'vitest';
import { DOCS_BASE_URL, radioWontConnectUrl } from '../../app/utils/docs-links.ts';

describe('radioWontConnectUrl', () => {
  it('builds the guide URL with and without anchors', () => {
    expect(radioWontConnectUrl()).toBe(`${DOCS_BASE_URL}guide/radio-wont-connect`);
    expect(radioWontConnectUrl('permission-denied')).toBe(
      `${DOCS_BASE_URL}guide/radio-wont-connect#permission-denied`,
    );
  });
});