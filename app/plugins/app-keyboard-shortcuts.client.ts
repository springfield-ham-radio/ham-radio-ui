import { sectionDefinition } from '~/utils/app-sections';
import { sectionIdForDigit } from '~/utils/app-keyboard-shortcuts';
import { shouldExitPreferencesOnEscape } from '~/utils/preferences-escape';
import { exitPreferences, isPreferencesRoute, togglePreferences } from '~/utils/preferences-toggle';

export default defineNuxtPlugin(() => {
  const router = useRouter();
  const { toggle: toggleSidebar } = useShellSidebar();
  const { show: showCommandPalette } = useCommandPalette();

  function goToDigit(digit: number): void {
    const sectionId = sectionIdForDigit(digit);

    if (sectionId) {
      void router.push(sectionDefinition(sectionId).path);
    }
  }

  defineShortcuts({
    meta_1: () => goToDigit(1),
    meta_2: () => goToDigit(2),
    meta_3: () => goToDigit(3),
    meta_4: () => goToDigit(4),
    meta_5: () => goToDigit(5),
    meta_6: () => goToDigit(6),
    meta_7: () => goToDigit(7),
    meta_8: () => goToDigit(8),
    ctrl_1: () => goToDigit(1),
    ctrl_2: () => goToDigit(2),
    ctrl_3: () => goToDigit(3),
    ctrl_4: () => goToDigit(4),
    ctrl_5: () => goToDigit(5),
    ctrl_6: () => goToDigit(6),
    ctrl_7: () => goToDigit(7),
    ctrl_8: () => goToDigit(8),
    meta_k: () => showCommandPalette(),
    ctrl_k: () => showCommandPalette(),
    meta_backslash: () => toggleSidebar(),
    ctrl_backslash: () => toggleSidebar(),
    meta_comma: () => {
      togglePreferences(router, router.currentRoute.value);
    },
    ctrl_comma: () => {
      togglePreferences(router, router.currentRoute.value);
    },
    escape: () => {
      const current = router.currentRoute.value;

      if (!isPreferencesRoute(current)) {
        return;
      }

      if (!shouldExitPreferencesOnEscape(document.activeElement)) {
        return;
      }

      exitPreferences(router);
    },
  });

});
