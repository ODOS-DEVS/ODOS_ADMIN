/**
 * Complete theme configuration for admin dashboard with full dark mode support
 */

import { color, inkAlpha } from "@/theme/tokens";

/**
 * Legacy palette shape, now derived from src/theme/tokens.json so every
 * consumer (MUI, inline styles, the old ThemeToggle CSS vars) gets the same
 * stone/ink/orange system as Tailwind. The admin is a single light theme;
 * `dark` intentionally points at the same values rather than inventing a
 * second, unreviewed palette.
 */
const lightPalette = {
  // "Primary" is ink: orange is reserved for act-here moments.
  primary: color.ink,
  primaryLight: color.navSelected,
  primaryDark: color.ink,

  background: color.surface,
  surface: color.surfaceMuted,
  surfaceHover: color.navHover,

  text: color.ink,
  textSecondary: color.ink2,
  textMuted: color.textMuted,
  textInverse: color.surface,

  border: color.line,
  borderLight: color.lineSoft,
  borderDark: color.lineStrong,

  success: color.success.DEFAULT,
  successLight: color.success.soft,
  successDark: color.success.text,

  warning: color.warning.DEFAULT,
  warningLight: color.warning.soft,
  warningDark: color.warning.text,

  error: color.danger.DEFAULT,
  errorLight: color.danger.soft,
  errorDark: color.danger.text,

  info: color.info.DEFAULT,
  infoLight: color.info.soft,
  infoDark: color.info.text,

  disabled: color.textSubtle,
  placeholder: color.lineStrong,
  overlay: inkAlpha(0.5),
};

const darkPalette: typeof lightPalette = { ...lightPalette, overlay: inkAlpha(0.7) };

export const theme = {
  light: lightPalette,
  dark: darkPalette,
};

export type ThemePalette = typeof lightPalette;

/**
 * Get theme colors based on current mode
 */
export const getTheme = (isDark: boolean): ThemePalette => {
  return isDark ? theme.dark : theme.light;
};

/**
 * CSS color variables that can be injected into document
 */
export const getCSSVariables = (isDark: boolean) => {
  const palette = getTheme(isDark);
  return `
    :root {
      --color-primary: ${palette.primary};
      --color-primary-light: ${palette.primaryLight};
      --color-primary-dark: ${palette.primaryDark};

      --color-background: ${palette.background};
      --color-surface: ${palette.surface};
      --color-surface-hover: ${palette.surfaceHover};

      --color-text: ${palette.text};
      --color-text-secondary: ${palette.textSecondary};
      --color-text-muted: ${palette.textMuted};
      --color-text-inverse: ${palette.textInverse};

      --color-border: ${palette.border};
      --color-border-light: ${palette.borderLight};
      --color-border-dark: ${palette.borderDark};

      --color-success: ${palette.success};
      --color-success-light: ${palette.successLight};
      --color-success-dark: ${palette.successDark};

      --color-warning: ${palette.warning};
      --color-warning-light: ${palette.warningLight};
      --color-warning-dark: ${palette.warningDark};

      --color-error: ${palette.error};
      --color-error-light: ${palette.errorLight};
      --color-error-dark: ${palette.errorDark};

      --color-info: ${palette.info};
      --color-info-light: ${palette.infoLight};
      --color-info-dark: ${palette.infoDark};

      --color-disabled: ${palette.disabled};
      --color-placeholder: ${palette.placeholder};
      --color-overlay: ${palette.overlay};
    }
  `;
};

/**
 * Tailwind-compatible theme object for Material-UI or similar
 */
export const tailwindTheme = {
  light: {
    colors: {
      primary: lightPalette.primary,
      'primary-light': lightPalette.primaryLight,
      'primary-dark': lightPalette.primaryDark,
      background: lightPalette.background,
      surface: lightPalette.surface,
      text: lightPalette.text,
      border: lightPalette.border,
      success: lightPalette.success,
      warning: lightPalette.warning,
      error: lightPalette.error,
    },
  },
  dark: {
    colors: {
      primary: darkPalette.primary,
      'primary-light': darkPalette.primaryLight,
      'primary-dark': darkPalette.primaryDark,
      background: darkPalette.background,
      surface: darkPalette.surface,
      text: darkPalette.text,
      border: darkPalette.border,
      success: darkPalette.success,
      warning: darkPalette.warning,
      error: darkPalette.error,
    },
  },
};
