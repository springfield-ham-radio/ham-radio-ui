import { describe, expect, it } from 'vitest';
import type { MenuCaptureSessionState } from '../../app/utils/menu-capture.ts';
import {
  buildMenuCaptureStepperItems,
  formatMenuCaptureStatusTimestamp,
  menuCaptureBaselineStepDescription,
  menuCaptureCaptureStepDescription,
  menuCaptureExportStepDescription,
  menuCaptureRestoreStepDescription,
  menuCaptureRestoreStepShowsAsComplete,
  menuCaptureStepperModelValue,
} from '../../app/utils/menu-capture-stepper.ts';

const CHICAGO = 'America/Chicago';
const localSettings = { zone: 'local' as const, clock: '24h' as const };
const formatOptions = { timeZone: CHICAGO };

function session(overrides: Partial<MenuCaptureSessionState> = {}): MenuCaptureSessionState {
  return {
    sessionId: 's',
    savedRadioId: 'r',
    createdAt: '2026-11-24T00:00:00.000Z',
    updatedAt: '2026-11-24T01:00:00.000Z',
    baselineReadAt: '2026-11-24T14:02:00.000Z',
    baselineSha256: 'abc',
    baselineByteLength: 100,
    steps: [],
    ...overrides,
  };
}

describe('menuCaptureStepperModelValue', () => {
  it('keeps capture active for review and more', () => {
    expect(menuCaptureStepperModelValue('review')).toBe('change');
    expect(menuCaptureStepperModelValue('more')).toBe('change');
    expect(menuCaptureStepperModelValue('restore')).toBe('restore');
  });
});

describe('formatMenuCaptureStatusTimestamp', () => {
  it('formats local time with zone in a fixed timezone', () => {
    expect(formatMenuCaptureStatusTimestamp('2026-11-24T14:02:00.000Z', localSettings, formatOptions)).toBe(
      '08:02 CST',
    );
    expect(formatMenuCaptureStatusTimestamp('2026-11-23T09:05:00.000Z', localSettings, formatOptions)).toBe(
      '03:05 CST',
    );
  });
});

describe('menu capture stepper descriptions', () => {
  it('leaves baseline empty before a stored read', () => {
    expect(
      menuCaptureBaselineStepDescription(session({ baselineReadAt: '', baselineByteLength: 0 }), localSettings, formatOptions),
    ).toBeUndefined();
  });

  it('formats a baseline read time', () => {
    expect(menuCaptureBaselineStepDescription(session(), localSettings, formatOptions)).toBe('Baseline read 08:02 CST');
  });

  it('shows review copy on the capture step', () => {
    expect(menuCaptureCaptureStepDescription(session(), 'review')).toBe('Review this change');
  });

  it('counts kept menus after the first keep', () => {
    const withSteps = session({
      steps: [{ index: 1 } as MenuCaptureSessionState['steps'][number]],
    });

    expect(menuCaptureCaptureStepDescription(withSteps, 'change')).toBe('1 menu captured');
    expect(menuCaptureCaptureStepDescription(session({ steps: [{ index: 1 }, { index: 2 }] as MenuCaptureSessionState['steps'] }), 'more')).toBe(
      '2 menus captured',
    );
  });

  it('maps restore failures and verified times', () => {
    expect(menuCaptureRestoreStepDescription(session({ restore: { status: 'write-failed', writtenAt: 't' } }), localSettings)).toBe(
      'Write failed',
    );
    expect(menuCaptureRestoreStepDescription(session({ restore: { status: 'read-failed', writtenAt: 't' } }), localSettings)).toBe(
      'Verify failed',
    );
    expect(menuCaptureRestoreStepDescription(session({ restore: { status: 'mismatch', writtenAt: 't' } }), localSettings)).toBe(
      'Did not match',
    );
    expect(
      menuCaptureRestoreStepDescription(
        session({
          restore: {
            writtenAt: '2026-11-24T14:00:00.000Z',
            verifiedAt: '2026-11-24T14:05:00.000Z',
            status: 'verified',
            matchesBaseline: true,
          },
        }),
        localSettings,
        formatOptions,
      ),
    ).toBe('Verified 08:05 CST');
  });

  it('formats export saved time from session export or completedAt', () => {
    expect(
      menuCaptureExportStepDescription(session({ export: { savedAt: '2026-11-24T14:10:00.000Z' } }), localSettings, formatOptions),
    ).toBe('Saved 08:10 CST');
    expect(menuCaptureExportStepDescription(session({ completedAt: '2026-11-24T14:10:00.000Z' }), localSettings, formatOptions)).toBe(
      'Saved 08:10 CST',
    );
  });
});

describe('menuCaptureRestoreStepShowsAsComplete', () => {
  it('stays incomplete on export after a failed verify', () => {
    const failed = session({
      restore: { writtenAt: 't', status: 'mismatch', matchesBaseline: false },
    });

    expect(menuCaptureRestoreStepShowsAsComplete(failed, 'export')).toBe(false);
  });

  it('is complete when export follows a verified restore', () => {
    const verified = session({
      restore: { writtenAt: 't', status: 'verified', matchesBaseline: true, verifiedAt: 't' },
    });

    expect(menuCaptureRestoreStepShowsAsComplete(verified, 'export')).toBe(true);
  });
});

describe('buildMenuCaptureStepperItems', () => {
  it('builds four rail steps with descriptions', () => {
    const items = buildMenuCaptureStepperItems({
      session: session({ steps: [{ index: 1 } as MenuCaptureSessionState['steps'][number]] }),
      phase: 'change',
      timeDisplay: localSettings,
      timeFormatOptions: formatOptions,
    });

    expect(items.map((item) => item.title)).toEqual(['Baseline', 'Capture', 'Restore', 'Export']);
    expect(items[0]?.description).toBe('Baseline read 08:02 CST');
    expect(items[1]?.description).toBe('1 menu captured');
  });
});
