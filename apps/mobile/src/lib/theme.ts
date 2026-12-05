import { palette } from '@player-radar/shared';

export const c = {
  ...palette,
  onAccent: '#070B12',
  tint: 'rgba(255,255,255,0.03)',
  sunken: 'rgba(0,0,0,0.25)',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const font = { xs: 11, sm: 12.5, md: 14, lg: 16, xl: 20, xxl: 26 } as const;
