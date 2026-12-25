// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  applyRemoteRadioPopoutSession,
  publishRadioPopoutSession,
  radioPopoutSyncVersionForTests,
  readRadioPopoutSession,
  resetRadioPopoutSyncForTests,
  setRadioPopoutSyncVersionForTests,
} from '../../app/utils/radio-popout-sync.ts';

describe('radio pop-out sync', () => {
  it('round-trips session bytes through localStorage', () => {
    localStorage.clear();
    resetRadioPopoutSyncForTests();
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

  it('applies a pop-out edit after the main window has published many times', () => {
    localStorage.clear();
    resetRadioPopoutSyncForTests();
    const cardId = 'card-shared';
    let mainChannels = [{ channelNumber: 1, name: 'Main', transmit: '', receive: '', txTone: '', rxTone: '', toneType: '' }];

    for (let step = 0; step < 5; step += 1) {
      publishRadioPopoutSession(cardId, { channels: mainChannels });
    }

    expect(radioPopoutSyncVersionForTests()).toBe(5);

    resetRadioPopoutSyncForTests();

    const popoutChannels = [
      { channelNumber: 1, name: 'Popout-edit', transmit: '', receive: '', txTone: '', rxTone: '', toneType: '' },
    ];
    publishRadioPopoutSession(cardId, { channels: popoutChannels });

    expect(radioPopoutSyncVersionForTests()).toBe(6);

    setRadioPopoutSyncVersionForTests(5);

    let appliedName = '';
    applyRemoteRadioPopoutSession(cardId, (session) => {
      appliedName = session.channels[0]?.name ?? '';
      mainChannels = session.channels;
    });

    expect(appliedName).toBe('Popout-edit');
    expect(radioPopoutSyncVersionForTests()).toBe(6);
    expect(readRadioPopoutSession(cardId)?.channels[0]?.name).toBe('Popout-edit');
  });
});
