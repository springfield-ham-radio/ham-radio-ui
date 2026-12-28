import { installTimeDisplaySyncListener } from '~/utils/time-display-sync';

export default defineNuxtPlugin(() => {
  const { applyStoredSettings } = useTimeDisplay();
  const stop = installTimeDisplaySyncListener(() => applyStoredSettings());

  if (import.meta.hot) {
    import.meta.hot.dispose(() => stop());
  }
});