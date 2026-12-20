import { sectionDefinition } from '~/utils/app-sections';
import { canNavigateSectionByDigit } from '~/utils/app-keyboard-shortcuts';
import { handlePreferencesEscapeKeydown } from '~/utils/preferences-escape';
import { togglePreferences } from '~/utils/preferences-toggle';

export default defineNuxtPlugin(() => {
  const router = useRouter();
  const route = useRoute();
  const { toggle: toggleSidebar } = useShellSidebar();
  const { show: showCommandPalette } = useCommandPalette();
  const { panels: developerPanels } = useDeveloperPanels();
  const { jumpToOpenRadioBySidebarIndex, cycleOpenRadio } = useRadioBoard();

  function goToDigit(digit: number): void {
    const sectionId = canNavigateSectionByDigit(digit, developerPanels.value);

    if (sectionId) {
      void router.push(sectionDefinition(sectionId).path);
    }
  }

  function goToOpenRadio(digit: number): void {
    if (!jumpToOpenRadioBySidebarIndex(digit)) {
      return;
    }

    if (route.path !== '/') {
      void router.push('/');
    }
  }

  function cycleRadios(direction: 'next' | 'prev', event: KeyboardEvent): void {
    if (!cycleOpenRadio(direction)) {
      return;
    }

    event.preventDefault();

    if (route.path !== '/') {
      void router.push('/');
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
    meta_9: () => goToDigit(9),
    ctrl_1: () => goToDigit(1),
    ctrl_2: () => goToDigit(2),
    ctrl_3: () => goToDigit(3),
    ctrl_4: () => goToDigit(4),
    ctrl_5: () => goToDigit(5),
    ctrl_6: () => goToDigit(6),
    ctrl_7: () => goToDigit(7),
    ctrl_8: () => goToDigit(8),
    ctrl_9: () => goToDigit(9),
    meta_alt_1: () => goToOpenRadio(1),
    meta_alt_2: () => goToOpenRadio(2),
    meta_alt_3: () => goToOpenRadio(3),
    meta_alt_4: () => goToOpenRadio(4),
    meta_alt_5: () => goToOpenRadio(5),
    meta_alt_6: () => goToOpenRadio(6),
    meta_alt_7: () => goToOpenRadio(7),
    meta_alt_8: () => goToOpenRadio(8),
    meta_alt_9: () => goToOpenRadio(9),
    ctrl_tab: (event) => cycleRadios('next', event),
    ctrl_shift_tab: (event) => cycleRadios('prev', event),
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
  });

  const onPreferencesEscape = (event: KeyboardEvent) => {
    handlePreferencesEscapeKeydown(event, router, router.currentRoute.value.path);
  };

  window.addEventListener('keydown', onPreferencesEscape);

  return () => {
    window.removeEventListener('keydown', onPreferencesEscape);
  };
});
