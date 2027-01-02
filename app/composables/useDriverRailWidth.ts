const STORAGE_KEY = 'ham-radio-driver-rail-width';
export const DRIVER_RAIL_WIDTH_DEFAULT = 288;
export const DRIVER_RAIL_WIDTH_MIN = 240;
export const DRIVER_RAIL_WIDTH_MAX = 400;

export function useDriverRailWidth() {
  const width = useState('driver-rail-width', () => {
    if (!import.meta.client) {
      return DRIVER_RAIL_WIDTH_DEFAULT;
    }

    const stored = Number.parseInt(localStorage.getItem(STORAGE_KEY) ?? '', 10);

    if (!Number.isFinite(stored)) {
      return DRIVER_RAIL_WIDTH_DEFAULT;
    }

    return Math.min(DRIVER_RAIL_WIDTH_MAX, Math.max(DRIVER_RAIL_WIDTH_MIN, stored));
  });

  watch(width, (value) => {
    if (import.meta.client) {
      localStorage.setItem(STORAGE_KEY, String(value));
    }
  });

  function startResize(event: PointerEvent): void {
    const startX = event.clientX;
    const startWidth = width.value;

    function onMove(move: PointerEvent): void {
      const next = Math.min(DRIVER_RAIL_WIDTH_MAX, Math.max(DRIVER_RAIL_WIDTH_MIN, startWidth + move.clientX - startX));
      width.value = next;
    }

    function stop(): void {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    }

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  return { width, startResize };
}