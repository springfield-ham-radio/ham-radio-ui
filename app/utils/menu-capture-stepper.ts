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

export interface MenuCaptureStepDescriptionParts {
  descriptionPrefix?: string;
  descriptionAt?: string;
}

export interface MenuCaptureStepperItem extends StepperItem {
  /** 1-based index for the rail marker when the step is not complete. */
  stepIndex: number;
  /** When false, the restore step must not use completed styling while export is active. */
  showsAsComplete: boolean;
  descriptionPrefix?: string;
  descriptionAt?: string;
}

const RAIL_STEPS = ['baseline', 'change', 'restore', 'export'] as const;

export function menuCaptureStepperModelValue(phase: MenuCaptureStepperWizardPhase): (typeof RAIL_STEPS)[number] {
  if (phase === 'more' || phase === 'review') {
    return 'change';
  }

  return phase;
}

export function menuCaptureBaselineStepDescription(
  session: MenuCaptureSessionState | undefined,
): MenuCaptureStepDescriptionParts | undefined {
  if (!session?.baselineReadAt || session.baselineByteLength === 0) {
    return undefined;
  }

  return { descriptionPrefix: 'Baseline read', descriptionAt: session.baselineReadAt };
}

export function menuCaptureCaptureStepDescription(
  session: MenuCaptureSessionState | undefined,
  phase: MenuCaptureStepperWizardPhase,
): MenuCaptureStepDescriptionParts | undefined {
  if (phase === 'review') {
    return { descriptionPrefix: 'Review this change' };
  }

  const keptCount = session?.steps.length ?? 0;

  if (keptCount === 0) {
    return undefined;
  }

  return {
    descriptionPrefix: keptCount === 1 ? '1 menu captured' : `${keptCount} menus captured`,
  };
}

export function menuCaptureRestoreStepDescription(
  session: MenuCaptureSessionState | undefined,
): MenuCaptureStepDescriptionParts | undefined {
  const restore = session?.restore;

  if (!restore?.writtenAt) {
    return undefined;
  }

  if (menuCaptureRestoreIsVerified(restore)) {
    const verifiedAt = restore.verifiedAt;

    if (!verifiedAt) {
      return undefined;
    }

    return { descriptionPrefix: 'Verified', descriptionAt: verifiedAt };
  }

  if (restore.status === 'write-failed') {
    return { descriptionPrefix: 'Write failed' };
  }

  if (restore.status === 'read-failed') {
    return { descriptionPrefix: 'Verify failed' };
  }

  if (restore.status === 'mismatch' || restore.matchesBaseline === false) {
    return { descriptionPrefix: 'Did not match' };
  }

  return undefined;
}

export function menuCaptureExportStepDescription(
  session: MenuCaptureSessionState | undefined,
): MenuCaptureStepDescriptionParts | undefined {
  const savedAt = session?.export?.savedAt ?? session?.completedAt;

  if (!savedAt) {
    return undefined;
  }

  return { descriptionPrefix: 'Saved', descriptionAt: savedAt };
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

function mergeStepDescription(parts: MenuCaptureStepDescriptionParts | undefined): Pick<MenuCaptureStepperItem, 'descriptionPrefix' | 'descriptionAt'> {
  return {
    descriptionPrefix: parts?.descriptionPrefix,
    descriptionAt: parts?.descriptionAt,
  };
}

export function buildMenuCaptureStepperItems(input: {
  session: MenuCaptureSessionState | undefined;
  phase: MenuCaptureStepperWizardPhase;
}): MenuCaptureStepperItem[] {
  const activeValue = menuCaptureStepperModelValue(input.phase);
  const activeIndex = railStepIndex(activeValue);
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
      ...mergeStepDescription(menuCaptureBaselineStepDescription(input.session)),
      showsAsComplete: activeIndex > 0,
    },
    {
      title: 'Capture',
      value: 'change',
      stepIndex: 2,
      ...mergeStepDescription(menuCaptureCaptureStepDescription(input.session, input.phase)),
      showsAsComplete: activeIndex > 1,
    },
    {
      title: 'Restore',
      value: 'restore',
      stepIndex: 3,
      ...mergeStepDescription(menuCaptureRestoreStepDescription(input.session)),
      showsAsComplete: restoreShowsComplete,
      ui: restoreUi,
    },
    {
      title: 'Export',
      value: 'export',
      stepIndex: 4,
      ...mergeStepDescription(menuCaptureExportStepDescription(input.session)),
      showsAsComplete: false,
    },
  ];
}
