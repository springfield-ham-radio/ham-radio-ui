import { describe, expect, it } from 'vitest';
import type { MenuCaptureSessionState } from '../../app/utils/menu-capture.ts';
import {
  buildMenuCaptureStepperItems,
  menuCaptureBaselineStepDescription,
  menuCaptureCaptureStepDescription,
  menuCaptureExportStepDescription,
  menuCaptureRestoreStepDescription,
  menuCaptureRestoreStepShowsAsComplete,
  menuCaptureStepperModelValue,
} from '../../app/utils/menu-capture-stepper.ts';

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

describe('menu capture stepper descriptions', () => {
  it('leaves baseline empty before a stored read', () => {
    expect(menuCaptureBaselineStepDescription(session({ baselineReadAt: '', baselineByteLength: 0 }))).toBeUndefined();
  });

  it('returns baseline prefix and instant', () => {
    expect(menuCaptureBaselineStepDescription(session())).toEqual({
      descriptionPrefix: 'Baseline read',
      descriptionAt: '2026-11-24T14:02:00.000Z',
    });
  });

  it('shows review copy on the capture step', () => {
    expect(menuCaptureCaptureStepDescription(session(), 'review')).toEqual({ descriptionPrefix: 'Review this change' });
  });

  it('counts kept menus after the first keep', () => {
    const withSteps = session({
      steps: [{ index: 1 } as MenuCaptureSessionState['steps'][number]],
    });

    expect(menuCaptureCaptureStepDescription(withSteps, 'change')).toEqual({ descriptionPrefix: '1 menu captured' });
    expect(menuCaptureCaptureStepDescription(session({ steps: [{ index: 1 }, { index: 2 }] as MenuCaptureSessionState['steps'] }), 'more')).toEqual({
      descriptionPrefix: '2 menus captured',
    });
  });

  it('maps restore failures and verified times', () => {
    expect(menuCaptureRestoreStepDescription(session({ restore: { status: 'write-failed', writtenAt: 't' } }))).toEqual({
      descriptionPrefix: 'Write failed',
    });
    expect(menuCaptureRestoreStepDescription(session({ restore: { status: 'read-failed', writtenAt: 't' } }))).toEqual({
      descriptionPrefix: 'Verify failed',
    });
    expect(menuCaptureRestoreStepDescription(session({ restore: { status: 'mismatch', writtenAt: 't' } }))).toEqual({
      descriptionPrefix: 'Did not match',
    });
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
      ),
    ).toEqual({ descriptionPrefix: 'Verified', descriptionAt: '2026-11-24T14:05:00.000Z' });
  });

  it('returns export saved instant', () => {
    expect(menuCaptureExportStepDescription(session({ export: { savedAt: '2026-11-24T14:10:00.000Z' } }))).toEqual({
      descriptionPrefix: 'Saved',
      descriptionAt: '2026-11-24T14:10:00.000Z',
    });
    expect(menuCaptureExportStepDescription(session({ completedAt: '2026-11-24T14:10:00.000Z' }))).toEqual({
      descriptionPrefix: 'Saved',
      descriptionAt: '2026-11-24T14:10:00.000Z',
    });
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
  it('builds four rail steps with description parts', () => {
    const items = buildMenuCaptureStepperItems({
      session: session({ steps: [{ index: 1 } as MenuCaptureSessionState['steps'][number]] }),
      phase: 'change',
    });

    expect(items.map((item) => item.title)).toEqual(['Baseline', 'Capture', 'Restore', 'Export']);
    expect(items[0]).toMatchObject({ descriptionPrefix: 'Baseline read', descriptionAt: '2026-11-24T14:02:00.000Z' });
    expect(items[1]).toMatchObject({ descriptionPrefix: '1 menu captured' });
  });
});
