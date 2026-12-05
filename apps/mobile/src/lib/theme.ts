import { DarkTheme, type Theme } from 'expo-router';
import { palette } from '@player-radar/shared';

export { palette };

export const navTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: palette.accent,
    background: palette.bg,
    card: palette.bg,
    text: palette.text,
    border: palette.border,
    notification: palette.accent2,
  },
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
