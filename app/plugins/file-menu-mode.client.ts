import {
  OPEN_DRIVER_MENU_LABEL,
  OPEN_MEMORY_MENU_LABEL,
  setOpenMemoryMenuLabel,
} from '~/utils/driver-file-menu-label';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';

export default defineNuxtPlugin(() => {
  if (!import.meta.client || !isTauriRuntime()) {
    return;
  }

  const route = useRoute();

  watch(
    () => route.path,
    (path) => {
      void setOpenMemoryMenuLabel(path === '/driver' ? OPEN_DRIVER_MENU_LABEL : OPEN_MEMORY_MENU_LABEL);
    },
    { immediate: true },
  );
});