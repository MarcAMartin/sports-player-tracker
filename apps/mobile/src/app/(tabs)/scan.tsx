import { CardScanner } from '@/components/card-scanner/card-scanner';

/** Card Scanner as a tab (Settings → Card Scanner in tab bar). The camera runs only while this tab is open. */
export default function ScanTab() {
  return <CardScanner />;
}
