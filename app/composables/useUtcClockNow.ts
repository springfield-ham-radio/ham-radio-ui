import { getCurrentScope, onScopeDispose, readonly, ref, type DeepReadonly, type Ref } from 'vue';

const now = ref(Date.now());
let subscribers = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let visibilityListenerAttached = false;

function schedule(): void {
  if (typeof document === 'undefined' || document.visibilityState === 'hidden') {
    return;
  }

  if (timer !== undefined) {
    clearTimeout(timer);
  }

  const delay = 1000 - (Date.now() % 1000) + 5;
  timer = setTimeout(tick, delay);
}

function tick(): void {
  now.value = Date.now();
  schedule();
}

function onVisibility(): void {
  if (typeof document === 'undefined') {
    return;
  }

  if (document.visibilityState === 'hidden') {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }

    return;
  }

  now.value = Date.now();
  schedule();
}

function attachVisibilityListener(): void {
  if (!visibilityListenerAttached && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibility);
    visibilityListenerAttached = true;
  }
}

function detachVisibilityListener(): void {
  if (visibilityListenerAttached && typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', onVisibility);
    visibilityListenerAttached = false;
  }
}

export function useUtcClockNow(): { now: DeepReadonly<Ref<number>>; release: () => void } {
  subscribers += 1;

  if (subscribers === 1) {
    now.value = Date.now();
    attachVisibilityListener();

    if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
      schedule();
    }
  }

  let released = false;

  const release = (): void => {
    if (released || subscribers <= 0) {
      return;
    }

    released = true;
    subscribers -= 1;

    if (subscribers === 0) {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }

      detachVisibilityListener();
    }
  };

  if (getCurrentScope()) {
    onScopeDispose(release);
  }

  return { now: readonly(now), release };
}

/** Vitest: reset module timer state between cases. */
export function resetUtcClockNowForTests(): void {
  if (timer !== undefined) {
    clearTimeout(timer);
    timer = undefined;
  }

  detachVisibilityListener();
  subscribers = 0;
  now.value = Date.now();
}