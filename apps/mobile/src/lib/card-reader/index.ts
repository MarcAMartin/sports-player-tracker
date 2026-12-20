import type { CardTextReader } from '@player-radar/shared';

/**
 * Android and web: no on-device card reader yet, so the scanner opens with the name box.
 * Android can plug ML Kit text recognition in here (card-reader/index.android.ts) behind the same interface.
 */
export const cardReader: CardTextReader = {
  available: false,
  read: async () => [],
};
