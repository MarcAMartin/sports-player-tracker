import { router } from 'expo-router';
import { CardScanner } from '@/components/card-scanner/card-scanner';

/** Card Scanner, full screen over the tabs (opened from the Tracker header). */
export default function ScannerScreen() {
  return <CardScanner onClose={() => (router.canGoBack() ? router.back() : router.replace('/tracker'))} />;
}
