import type { CardTextReader } from '@player-radar/shared';
import { CardText } from '../../../modules/card-text';

/**
 * Development only: a card picture on this Mac (file:///…) read in place of the camera, for the
 * iOS Simulator, which has no camera. Never set in store builds.
 */
const SAMPLE = __DEV__ ? process.env.EXPO_PUBLIC_SCANNER_SAMPLE : undefined;

/**
 * iOS: Apple Vision on the device (modules/card-text). The photo is read on the phone and deleted
 * straight after; no image is uploaded or kept.
 */
export const cardReader: CardTextReader = {
  available: CardText != null,
  read: async (uri, region) => {
    if (!CardText) return [];
    if (SAMPLE) {
      await CardText.recognize(uri, null, true).catch(() => []);
      return CardText.recognize(SAMPLE, null, false);
    }
    return CardText.recognize(uri, region ?? null, true);
  },
};
