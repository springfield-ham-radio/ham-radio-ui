/** Curated accent presets for HamBench v4 (WCAG AA–verified). */
export const V4_ACCENT_PRESETS = ['signal-blue', 'rf-teal', 'amber'] as const;

export type V4AccentPreset = (typeof V4_ACCENT_PRESETS)[number];

export const V4_ACCENT_STORAGE_KEY = 'ham-radio-v4-accent';

export const DEFAULT_V4_ACCENT: V4AccentPreset = 'signal-blue';

export interface V4AccentTokens {
  ctaBg: string;
  ctaText: string;
  activeTab: string;
  focusBar: string;
  paneAccent: string;
  paneFocusRing: string;
  sidebarActiveBg: string;
  sidebarActiveText: string;
}

export interface V4NeutralTokens {
  mainBg: string;
  sidebarBg: string;
  paneHeaderBg: string;
  text: string;
  mutedText: string;
  controlBorder: string;
  cardBg: string;
  splitGutter: string;
  splitPaneUnfocused: string;
  splitPaneUnfocusedHeader: string;
  splitPaneFocused: string;
  splitPaneFocusedHeader: string;
  splitPaneBorder: string;
  splitHandle: string;
}

const LIGHT_NEUTRALS: V4NeutralTokens = {
  mainBg: '#ffffff',
  sidebarBg: '#ececef',
  paneHeaderBg: '#f7f7f9',
  text: '#111113',
  mutedText: '#4b4b55',
  controlBorder: '#7c7c88',
  cardBg: '#ffffff',
  splitGutter: '#e3e3e9',
  splitPaneUnfocused: '#f6f6f8',
  splitPaneUnfocusedHeader: '#eeeef1',
  splitPaneFocused: '#ffffff',
  splitPaneFocusedHeader: '#f7f7f9',
  splitPaneBorder: '#6f6f7b',
  splitHandle: '#5c5c68',
};

const DARK_NEUTRALS: V4NeutralTokens = {
  mainBg: '#111114',
  sidebarBg: '#18181c',
  paneHeaderBg: '#1c1c21',
  text: '#f4f4f6',
  mutedText: '#a8a8b3',
  controlBorder: '#6e6e7c',
  cardBg: '#1c1c21',
  splitGutter: '#0a0a0d',
  splitPaneUnfocused: '#151518',
  splitPaneUnfocusedHeader: '#1a1a1f',
  splitPaneFocused: '#1c1c21',
  splitPaneFocusedHeader: '#222228',
  splitPaneBorder: '#767684',
  splitHandle: '#a1a1ad',
};

const ACCENT_BY_MODE: Record<V4AccentPreset, { light: V4AccentTokens; dark: V4AccentTokens }> = {
  'signal-blue': {
    light: {
      ctaBg: '#1d4ed8',
      ctaText: '#ffffff',
      activeTab: '#1d4ed8',
      focusBar: '#1d4ed8',
      paneAccent: '#1d4ed8',
      paneFocusRing: '#1d4ed8',
      sidebarActiveBg: '#dbeafe',
      sidebarActiveText: '#1e3a8a',
    },
    dark: {
      ctaBg: '#2563eb',
      ctaText: '#ffffff',
      activeTab: '#60a5fa',
      focusBar: '#60a5fa',
      paneAccent: '#2563eb',
      paneFocusRing: '#60a5fa',
      sidebarActiveBg: '#172554',
      sidebarActiveText: '#dbeafe',
    },
  },
  'rf-teal': {
    light: {
      ctaBg: '#0f766e',
      ctaText: '#ffffff',
      activeTab: '#115e59',
      focusBar: '#0f766e',
      paneAccent: '#0f766e',
      paneFocusRing: '#0f766e',
      sidebarActiveBg: '#ccfbf1',
      sidebarActiveText: '#134e4a',
    },
    dark: {
      ctaBg: '#2dd4bf',
      ctaText: '#0b1214',
      activeTab: '#2dd4bf',
      focusBar: '#2dd4bf',
      paneAccent: '#0d9488',
      paneFocusRing: '#2dd4bf',
      sidebarActiveBg: '#132a29',
      sidebarActiveText: '#ccfbf1',
    },
  },
  amber: {
    light: {
      ctaBg: '#b45309',
      ctaText: '#ffffff',
      activeTab: '#9a3412',
      focusBar: '#b45309',
      paneAccent: '#b45309',
      paneFocusRing: '#b45309',
      sidebarActiveBg: '#fde68a',
      sidebarActiveText: '#78350f',
    },
    dark: {
      ctaBg: '#f59e0b',
      ctaText: '#111114',
      activeTab: '#fbbf24',
      focusBar: '#fbbf24',
      paneAccent: '#d97706',
      paneFocusRing: '#f59e0b',
      sidebarActiveBg: '#2c2416',
      sidebarActiveText: '#fef3c7',
    },
  },
};

export function parseV4AccentPreset(value: unknown): V4AccentPreset {
  if (typeof value === 'string' && (V4_ACCENT_PRESETS as readonly string[]).includes(value)) {
    return value as V4AccentPreset;
  }

  return DEFAULT_V4_ACCENT;
}

export function readV4AccentPreset(): V4AccentPreset {
  if (!import.meta.client) {
    return DEFAULT_V4_ACCENT;
  }

  try {
    return parseV4AccentPreset(localStorage.getItem(V4_ACCENT_STORAGE_KEY));
  } catch {
    return DEFAULT_V4_ACCENT;
  }
}

export function writeV4AccentPreset(preset: V4AccentPreset): void {
  if (!import.meta.client) {
    return;
  }

  localStorage.setItem(V4_ACCENT_STORAGE_KEY, preset);
}

export function v4AccentTokens(preset: V4AccentPreset, dark: boolean): V4AccentTokens {
  return ACCENT_BY_MODE[preset][dark ? 'dark' : 'light'];
}

export function v4NeutralTokens(dark: boolean): V4NeutralTokens {
  return dark ? DARK_NEUTRALS : LIGHT_NEUTRALS;
}

/** CSS custom properties for the v4 shell on `document.documentElement`. */
export function v4ThemeCssVariables(preset: V4AccentPreset, dark: boolean): Record<string, string> {
  const accent = v4AccentTokens(preset, dark);
  const neutral = v4NeutralTokens(dark);

  return {
    '--v4-main-bg': neutral.mainBg,
    '--v4-sidebar-bg': neutral.sidebarBg,
    '--v4-pane-header-bg': neutral.paneHeaderBg,
    '--v4-text': neutral.text,
    '--v4-muted': neutral.mutedText,
    '--v4-control-border': neutral.controlBorder,
    '--v4-card-bg': neutral.cardBg,
    '--v4-accent-cta-bg': accent.ctaBg,
    '--v4-accent-cta-text': accent.ctaText,
    '--v4-accent-tab': accent.activeTab,
    '--v4-accent-focus-bar': accent.focusBar,
    '--pane-accent': accent.paneAccent,
    '--pane-focus-ring': accent.paneFocusRing,
    '--v4-sidebar-active-bg': accent.sidebarActiveBg,
    '--v4-sidebar-active-text': accent.sidebarActiveText,
    '--v4-status-live-fg': dark ? '#86efac' : '#14532d',
    '--v4-status-live-bg': dark ? '#052e16' : '#dcfce7',
    '--v4-status-live-border': dark ? '#15803d' : '#15803d',
    '--v4-status-warning-fg': dark ? '#fcd34d' : '#78350f',
    '--v4-status-warning-bg': dark ? '#422006' : '#fef3c7',
    '--v4-status-warning-border': dark ? '#b45309' : '#b45309',
    '--v4-focus-ring': accent.focusBar,
    '--v4-split-gutter': neutral.splitGutter,
    '--v4-split-pane-bg-unfocused': neutral.splitPaneUnfocused,
    '--v4-split-pane-header-unfocused': neutral.splitPaneUnfocusedHeader,
    '--v4-split-pane-bg-focused': neutral.splitPaneFocused,
    '--v4-split-pane-header-focused': neutral.splitPaneFocusedHeader,
    '--v4-split-pane-border': neutral.splitPaneBorder,
    '--v4-split-handle': neutral.splitHandle,
    '--v4-remove-outline-text': dark ? '#fca5a5' : '#991b1b',
    '--v4-remove-outline-border': dark ? '#ef4444' : '#b91c1c',
    '--v4-macos-titlebar-hover': dark ? '#26262c' : '#ececef',
  };
}

export function applyV4ThemeToDocument(preset: V4AccentPreset, dark: boolean): void {
  if (!import.meta.client) {
    return;
  }

  const root = document.documentElement;
  root.dataset.v4Accent = preset;

  for (const [key, value] of Object.entries(v4ThemeCssVariables(preset, dark))) {
    root.style.setProperty(key, value);
  }
}
