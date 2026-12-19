// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  publishRadioPopoutSession,
  readRadioPopoutSession,
} from '../../app/utils/radio-popout-sync.ts';

describe('radio pop-out sync', () => {
  it('round-trips session bytes through localStorage', () => {
    localStorage.clear();
    const cardId = 'card-test-1';
    const memory = new Uint8Array([1, 2, 255]);

    publishRadioPopoutSession(cardId, {
      channels: [],
      memory,
    });

    const restored = readRadioPopoutSession(cardId);

    expect(restored?.memory).toEqual(memory);
    expect(restored?.channels).toEqual([]);
  });
});
