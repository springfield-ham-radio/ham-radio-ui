import { applyFileMenuLabel, fileMenuModeForPath } from '~/utils/file-menu-mode';

export default defineNuxtPlugin(() => {
  const route = useRoute();
  const mode = useFileMenuMode();

  // A webview reload keeps the native menu, so reset it before the route is known.
  void applyFileMenuLabel('memory');
  window.addEventListener('beforeunload', () => {
    void applyFileMenuLabel('memory');
  });

  watch(
    () => fileMenuModeForPath(route.path),
    (next) => {
      mode.value = next;
      void applyFileMenuLabel(next);
    },
    { immediate: true },
  );
});
