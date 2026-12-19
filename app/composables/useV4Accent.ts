import {
  applyV4ThemeToDocument,
  parseV4AccentPreset,
  readV4AccentPreset,
  writeV4AccentPreset,
  type V4AccentPreset,
} from '~/utils/v4-accent-theme';

export function useV4Accent() {
  const colorMode = useColorMode();
  const accent = useState<V4AccentPreset>('v4-accent-preset', () => readV4AccentPreset());

  function syncTheme(): void {
    applyV4ThemeToDocument(accent.value, colorMode.value === 'dark');
  }

  function setAccent(value: unknown): void {
    accent.value = parseV4AccentPreset(value);
    writeV4AccentPreset(accent.value);
    syncTheme();
  }

  if (import.meta.client) {
    watch(
      () => colorMode.value,
      () => syncTheme(),
      { immediate: true },
    );

    watch(accent, () => syncTheme());
  }

  return {
    accent,
    setAccent,
    syncTheme,
  };
}
