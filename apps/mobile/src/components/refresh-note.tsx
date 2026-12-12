import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { c } from '@/lib/theme';
import { Row, T } from './ui';

const ago = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return s < 86_400 ? `${Math.floor(s / 3600)}h ago` : `${Math.floor(s / 86_400)}d ago`;
};
const every = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)}s` : `${Math.round(ms / 60_000)} min`);

/**
 * "Auto-refreshing every 20s · Updated 8s ago": a small line so it's clear, while a game is on,
 * that the stats keep themselves current. Shows "Refreshing…" with a spinner while a request runs,
 * and how old the stats on screen are when that's more than a minute (a cold launch shows last session's).
 */
export function RefreshNote({ interval, updatedAt, loading }: { interval: number | null; updatedAt?: number; loading?: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!interval && !updatedAt) return null;
  return (
    <Row gap={6}>
      {loading ? (
        <ActivityIndicator size="small" color={c.win} style={{ transform: [{ scale: 0.6 }], width: 8, height: 8 }} />
      ) : (
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: interval ? c.win : c.border }} />
      )}
      <T size="xs" tone="muted">
        {loading ? 'Refreshing…' : interval ? `Auto-refreshing every ${every(interval)}` : 'Pull down to refresh'}
        {updatedAt && (!loading || now - updatedAt > 60_000) ? ` · Updated ${ago(now - updatedAt)}` : ''}
      </T>
    </Row>
  );
}
