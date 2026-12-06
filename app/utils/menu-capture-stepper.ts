import type { StepperItem } from '@nuxt/ui';
import type { MenuCaptureSessionState } from '~/utils/menu-capture';
import { menuCaptureRestoreIsVerified } from '~/utils/menu-capture-restore';

export type MenuCaptureStepperWizardPhase =
  | 'baseline'
  | 'change'
  | 'review'
  | 'more'
  | 'restore'
  | 'export';

export interface MenuCaptureStepperItem extends StepperItem {
  /** 1-based index for the rail marker when the step is not complete. */
  stepIndex: number;
  /** When false, the restore step must not use completed styling while export is active. */
  showsAsComplete: boolean;
}

const RAIL_STEPS = ['baseline', 'change', 'restore', 'export'] as const;

export function menuCaptureStepperModelValue(phase: MenuCaptureStepperWizardPhase): (typeof RAIL_STEPS)[number] {
  if (phase === 'more' || phase === 'review') {
    return 'change';
  }

  return phase;
}

export function formatMenuCaptureStatusTimestamp(iso: string, referenceDate: Date = new Date()): string {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const sameDay =
    date.getFullYear() === referenceDate.getFullYear() &&
    date.getMonth() === referenceDate.getMonth() &&
    date.getDate() === referenceDate.getDate();

  if (sameDay) {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(date);
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function menuCaptureBaselineStepDescription(
  session: MenuCaptureSessionState | undefined,
  referenceDate?: Date,
): string | undefined {
  if (!session?.baselineReadAt || session.baselineByteLength === 0) {
    return undefined;
  }

  const time = formatMenuCaptureStatusTimestamp(session.baselineReadAt, referenceDate);

  return time ? `Baseline read ${time}` : undefined;
}

export function menuCaptureCaptureStepDescription(
  session: MenuCaptureSessionState | undefined,
  phase: MenuCaptureStepperWizardPhase,
): string | undefined {
  if (phase === 'review') {
    return 'Review this change';
  }

  const keptCount = session?.steps.length ?? 0;

  if (keptCount === 0) {
    return undefined;
  }

  return keptCount === 1 ? '1 menu captured' : `${keptCount} menus captured`;
}

export function menuCaptureRestoreStepDescription(
  session: MenuCaptureSessionState | undefined,
  referenceDate?: Date,
): string | undefined {
  const restore = session?.restore;

  if (!restore?.writtenAt) {
    return undefined;
  }

  if (menuCaptureRestoreIsVerified(restore)) {
    const verifiedAt = restore.verifiedAt;

    if (!verifiedAt) {
      return undefined;
    }

    const time = formatMenuCaptureStatusTimestamp(verifiedAt, referenceDate);

    return time ? `Verified ${time}` : undefined;
  }

  if (restore.status === 'write-failed') {
    return 'Write failed';
  }

  if (restore.status === 'read-failed') {
    return 'Verify failed';
  }

  if (restore.status === 'mismatch' || restore.matchesBaseline === false) {
    return 'Did not match';
  }

  return undefined;
}

export function menuCaptureExportStepDescription(
  session: MenuCaptureSessionState | undefined,
  referenceDate?: Date,
): string | undefined {
  const savedAt = session?.export?.savedAt ?? session?.completedAt;

  if (!savedAt) {
    return undefined;
  }

  const time = formatMenuCaptureStatusTimestamp(savedAt, referenceDate);

  return time ? `Saved ${time}` : undefined;
}

function railStepIndex(value: (typeof RAIL_STEPS)[number]): number {
  return RAIL_STEPS.indexOf(value);
}

export function menuCaptureRestoreStepShowsAsComplete(
  session: MenuCaptureSessionState | undefined,
  activeValue: (typeof RAIL_STEPS)[number],
): boolean {
  const activeIndex = railStepIndex(activeValue);

  if (activeIndex <= railStepIndex('restore')) {
    return false;
  }

  if (
    activeValue === 'export' &&
    session?.restore?.writtenAt &&
    !menuCaptureRestoreIsVerified(session.restore)
  ) {
    return false;
  }

  return true;
}

export function buildMenuCaptureStepperItems(input: {
  session: MenuCaptureSessionState | undefined;
  phase: MenuCaptureStepperWizardPhase;
  referenceDate?: Date;
}): MenuCaptureStepperItem[] {
  const activeValue = menuCaptureStepperModelValue(input.phase);
  const activeIndex = railStepIndex(activeValue);
  const referenceDate = input.referenceDate;
  const restoreShowsComplete = menuCaptureRestoreStepShowsAsComplete(input.session, activeValue);

  const restoreIncompleteOnExport =
    activeValue === 'export' &&
    Boolean(input.session?.restore?.writtenAt) &&
    !menuCaptureRestoreIsVerified(input.session?.restore);

  const restoreUi: MenuCaptureStepperItem['ui'] = restoreIncompleteOnExport
    ? {
        trigger:
          'group-data-[state=completed]:bg-elevated group-data-[state=completed]:text-muted outline-transparent',
        separator: 'group-data-[state=completed]:bg-accented',
      }
    : undefined;

  return [
    {
      title: 'Baseline',
      value: 'baseline',
      stepIndex: 1,
      description: menuCaptureBaselineStepDescription(input.session, referenceDate),
      showsAsComplete: activeIndex > 0,
    },
    {
      title: 'Capture',
      value: 'change',
      stepIndex: 2,
      description: menuCaptureCaptureStepDescription(input.session, input.phase),
      showsAsComplete: activeIndex > 1,
    },
    {
      title: 'Restore',
      value: 'restore',
      stepIndex: 3,
      description: menuCaptureRestoreStepDescription(input.session, referenceDate),
      showsAsComplete: restoreShowsComplete,
      ui: restoreUi,
    },
    {
      title: 'Export',
      value: 'export',
      stepIndex: 4,
      description: menuCaptureExportStepDescription(input.session, referenceDate),
      showsAsComplete: false,
    },
  ];
}
