import { applyFileMenuLabel, fileMenuModeForPath } from '~/utils/file-menu-mode';

export default defineNuxtPlugin(() => {
  const route = useRoute();
  const mode = useFileMenuMode();

  void (async () => {
    // A webview reload keeps the native menu, so reset it before the route is known.
    await applyFileMenuLabel('memory');

    watch(
      () => fileMenuModeForPath(route.path),
      (next) => {
        mode.value = next;
        void applyFileMenuLabel(next);
      },
      { immediate: true },
    );
  })();
});
