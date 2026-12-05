import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ref } from 'vue';

import type { MenuCaptureSessionState } from '../../app/utils/menu-capture';
import { menuCaptureStopExportAllowed } from '../../app/utils/menu-capture-restore';
import { menuCaptureExportFileName } from '../../app/utils/menu-capture-export';
import {
  createKeyedBooleanRef,
  openMenuCaptureStopDialogAfterWrite,
  openMenuCaptureStopDialogIfRequested,
  requestMenuCaptureStopSession,
  runMenuCaptureStopDialogActions,
} from '../../app/utils/menu-capture-stop-session';

const wizard = readFileSync(new URL('../../app/components/RadioMenuCapture.vue', import.meta.url), 'utf8');
const stopDialog = readFileSync(
  new URL('../../app/components/MenuCaptureStopSessionDialog.vue', import.meta.url),
  'utf8',
);
const progressDialog = readFileSync(new URL('../../app/components/RadioProgressDialog.vue', import.meta.url), 'utf8');
const useMenuCapture = readFileSync(new URL('../../app/composables/useMenuCapture.ts', import.meta.url), 'utf8');

function extractAsyncFunction(source: string, name: string): string {
  const match = source.match(new RegExp(`async function ${name}\\([\\s\\S]*?^}`, 'm'));
  return match?.[0] ?? '';
}

function minimalSession(overrides: Partial<MenuCaptureSessionState> = {}): MenuCaptureSessionState {
  return {
    sessionId: 's1',
    savedRadioId: 'radio-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    baselineReadAt: '',
    baselineSha256: '',
    baselineByteLength: 0,
    steps: [],
    ...overrides,
  };
}

describe('createKeyedBooleanRef', () => {
  it('isolates stop session flags per saved radio id', () => {
    const dialogMap = ref<Record<string, boolean>>({});
    const stopAfterMap = ref<Record<string, boolean>>({});
    const idleMap = ref<Record<string, boolean>>({});
    const idA = ref('radio-a');
    const idB = ref('radio-b');
    const dialogA = createKeyedBooleanRef(dialogMap, idA);
    const dialogB = createKeyedBooleanRef(dialogMap, idB);
    const stopAfterA = createKeyedBooleanRef(stopAfterMap, idA);
    const stopAfterB = createKeyedBooleanRef(stopAfterMap, idB);
    const idleA = createKeyedBooleanRef(idleMap, idA);
    const idleB = createKeyedBooleanRef(idleMap, idB);

    requestMenuCaptureStopSession({
      captureBusy: false,
      progressOpen: false,
      progressKind: undefined,
      cancelTransfer: () => {
        throw new Error('cancelTransfer must not run');
      },
      dialogOpen: dialogA,
      stopAfterTransfer: stopAfterA,
      openDialogWhenIdle: idleA,
    });

    expect(dialogA.value).toBe(true);
    expect(dialogB.value).toBe(false);
    expect(stopAfterA.value).toBe(false);
    expect(stopAfterB.value).toBe(false);
    expect(idleB.value).toBe(false);

    requestMenuCaptureStopSession({
      captureBusy: true,
      progressOpen: true,
      progressKind: 'write',
      cancelTransfer: () => {
        throw new Error('cancelTransfer must not run');
      },
      dialogOpen: dialogB,
      stopAfterTransfer: stopAfterB,
      openDialogWhenIdle: idleB,
    });

    expect(dialogA.value).toBe(true);
    expect(dialogB.value).toBe(false);
    expect(stopAfterA.value).toBe(false);
    expect(stopAfterB.value).toBe(true);
    expect(idleA.value).toBe(false);
  });
});

describe('menuCaptureStopExportAllowed', () => {
  it('requires a baseline before stop export', () => {
    expect(menuCaptureStopExportAllowed(minimalSession())).toBe(false);
    expect(menuCaptureStopExportAllowed(minimalSession({ baselineByteLength: 128 }))).toBe(true);
  });
});

describe('menuCaptureExportFileName', () => {
  it('includes milliseconds in the stamp', () => {
    const name = menuCaptureExportFileName('Kenwood', 'TH-D74', new Date('2026-12-03T22:01:02.123Z'));
    expect(name).toBe('Kenwood_TH-D74_20261203T220102123.hmenucap');
  });
});

describe('requestMenuCaptureStopSession', () => {
  it('defers stop during an in-flight write', () => {
    const dialogOpen = ref(false);
    const stopAfterTransfer = ref(false);
    const openDialogWhenIdle = ref(false);

    requestMenuCaptureStopSession({
      captureBusy: true,
      progressOpen: true,
      progressKind: 'write',
      cancelTransfer: () => {
        throw new Error('cancelTransfer must not run');
      },
      dialogOpen,
      stopAfterTransfer,
      openDialogWhenIdle,
    });

    expect(stopAfterTransfer.value).toBe(true);
    expect(dialogOpen.value).toBe(false);
    expect(openDialogWhenIdle.value).toBe(false);
  });

  it('cancels capture reads and opens the dialog when idle', () => {
    const dialogOpen = ref(false);
    const stopAfterTransfer = ref(false);
    const openDialogWhenIdle = ref(false);
    let canceled = false;

    requestMenuCaptureStopSession({
      captureBusy: true,
      progressOpen: true,
      progressKind: 'capture',
      cancelTransfer: () => {
        canceled = true;
      },
      dialogOpen,
      stopAfterTransfer,
      openDialogWhenIdle,
    });

    expect(canceled).toBe(true);
    expect(openDialogWhenIdle.value).toBe(true);
    expect(dialogOpen.value).toBe(false);

    openMenuCaptureStopDialogIfRequested({
      wasBusy: true,
      captureBusy: false,
      openDialogWhenIdle,
      dialogOpen,
    });

    expect(dialogOpen.value).toBe(true);
    expect(openDialogWhenIdle.value).toBe(false);
  });

  it('opens the dialog after a deferred write', () => {
    const dialogOpen = ref(false);
    const stopAfterTransfer = ref(true);

    openMenuCaptureStopDialogAfterWrite({ stopAfterTransfer, dialogOpen });

    expect(dialogOpen.value).toBe(true);
    expect(stopAfterTransfer.value).toBe(false);
  });
});

describe('menu capture stop session UI', () => {
  it('exposes one global Stop session control without captureBusy gate', () => {
    expect(wizard.match(/@click="onStopSessionClick"/g) ?? []).toHaveLength(1);
    const headerStop = wizard.match(
      /<UButton[\s\S]*?label="Stop session"[\s\S]*?@click="onStopSessionClick"\s*\/>/,
    )?.[0];
    expect(headerStop).toBeDefined();
    expect(headerStop).not.toMatch(/:disabled/);
    expect(headerStop).toContain('variant="outline"');
    expect(headerStop).toContain('icon="i-lucide-circle-stop"');
    expect(headerStop).toContain('color="neutral"');
    expect(wizard).toMatch(
      /v-if="isCaptureActive \|\| session"[\s\S]*?v-if="session"[\s\S]*?onStopSessionClick/,
    );
    expect(wizard).not.toContain('No baseline image yet');
    expect(useMenuCapture).not.toContain('async function startSession');
    expect(useMenuCapture).toMatch(/async function readBaseline[\s\S]*persistSession\(next\)/);
  });

  it('keys stop session state per saved radio', () => {
    expect(wizard).toContain('useMenuCaptureStopSessionState(menuCaptureSavedRadioId)');
    expect(wizard).toContain('computed(() => savedRadio.value?.id)');
    expect(progressDialog).toMatch(/useMenuCaptureStopSessionState\(\s*\(\) => progressCardId\.value/);
  });

  it('resets stop dialog choices when the dialog opens', () => {
    expect(stopDialog).toMatch(/watch\(stopDialogOpen[\s\S]*stopDialogRadioChoice\.value = 'leave'/);
    expect(stopDialog).toMatch(/stopDialogImagesChoice\.value = 'save'/);
    expect(stopDialog).toContain('URadioGroup');
    expect(stopDialog).toContain('onStopDialogConfirm');
    expect(stopDialog).not.toContain('stopDialogRestoreConfirmed');
    expect(stopDialog).not.toContain('Save to Downloads and stop');
  });

  it('uses error color on Stop session when discarding images', () => {
    expect(stopDialog).toContain("stopDialogImagesChoice.value === 'discard' ? 'error' : 'primary'");
  });

  it('stop session helpers do not call restore on their own', () => {
    const discard = extractAsyncFunction(stopDialog, 'discardStopSession');
    const save = extractAsyncFunction(stopDialog, 'saveStopSessionToDownloads');

    expect(discard.length).toBeGreaterThan(0);
    expect(save.length).toBeGreaterThan(0);
    expect(discard).not.toContain('restoreBaseline');
    expect(save).not.toContain('restoreBaseline');
  });

  it('exportCaptureToDownloads discards only after a successful Downloads save', () => {
    const fn = extractAsyncFunction(useMenuCapture, 'exportCaptureToDownloads');
    expect(fn).toContain('saveMenuCaptureToDownloads');
    expect(fn).toMatch(/await saveMenuCaptureToDownloads[\s\S]*await discardSession/);
    const catchBlock = fn.match(/catch \(cause\) \{[\s\S]*?\}/)?.[0] ?? '';
    expect(catchBlock).not.toContain('discardSession');
  });

});

describe('runMenuCaptureStopDialogActions', () => {
  it('leave + save runs only save', async () => {
    const calls: string[] = [];

    const result = await runMenuCaptureStopDialogActions({
      radio: 'leave',
      images: 'save',
      restoreBaseline: async () => {
        calls.push('restore');
        return { verified: true };
      },
      saveToDownloads: async () => {
        calls.push('save');
      },
      discardEverything: async () => {
        calls.push('discard');
      },
    });

    expect(result).toEqual({ ok: true });
    expect(calls).toEqual(['save']);
  });

  it('leave + discard runs only discard', async () => {
    const calls: string[] = [];

    await runMenuCaptureStopDialogActions({
      radio: 'leave',
      images: 'discard',
      restoreBaseline: async () => {
        calls.push('restore');
        return { verified: true };
      },
      saveToDownloads: async () => {
        calls.push('save');
      },
      discardEverything: async () => {
        calls.push('discard');
      },
    });

    expect(calls).toEqual(['discard']);
  });

  it('restore + save runs restore then save when verification succeeds', async () => {
    const calls: string[] = [];

    const result = await runMenuCaptureStopDialogActions({
      radio: 'restore',
      images: 'save',
      restoreBaseline: async () => {
        calls.push('restore');
        return { verified: true };
      },
      saveToDownloads: async () => {
        calls.push('save');
      },
      discardEverything: async () => {
        calls.push('discard');
      },
    });

    expect(result).toEqual({ ok: true });
    expect(calls).toEqual(['restore', 'save']);
  });

  it('does not save or discard when restore verification fails', async () => {
    const calls: string[] = [];

    const result = await runMenuCaptureStopDialogActions({
      radio: 'restore',
      images: 'discard',
      restoreBaseline: async () => {
        calls.push('restore');
        return { verified: false };
      },
      saveToDownloads: async () => {
        calls.push('save');
      },
      discardEverything: async () => {
        calls.push('discard');
      },
    });

    expect(result).toEqual({ ok: false, reason: 'restore-failed' });
    expect(calls).toEqual(['restore']);
  });
});

describe('menu capture stop session progress overlay', () => {
  it('progress overlay offers Stop session during menu capture transfers', () => {
    expect(progressDialog).toContain('onStopMenuCaptureSession');
    expect(progressDialog).toContain('requestMenuCaptureStopSession');
    expect(progressDialog).toContain('Stop session after write');
    expect(progressDialog).toContain('progressKind === \'write\'');
  });
});