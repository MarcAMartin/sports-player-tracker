import { requireOptionalNativeModule } from 'expo';

export interface NativeCardLine {
  text: string;
  confidence: number;
  height: number;
  top: number;
}

export interface CardRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface CardTextNative {
  isAvailable(): boolean;
  recognize(uri: string, region: CardRegion | null, deleteAfter: boolean): Promise<NativeCardLine[]>;
}

/** The on-device recognizer, or null where this build has none (Expo Go, Android for now, web). */
export const CardText = requireOptionalNativeModule<CardTextNative>('CardText');
