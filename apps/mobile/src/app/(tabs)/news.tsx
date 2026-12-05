import { useState } from 'react';
import { View } from 'react-native';
import { LEAGUES } from '@player-radar/shared';
import { useAsync } from '@player-radar/shared/react';
import { Chips } from '@/components/chips';
import { NewsRow } from '@/components/news-row';
import { Screen } from '@/components/screen';
import { ErrorView, Loading } from '@/components/states';
import { api } from '@/lib/api';

const OPTIONS = [{ key: '', label: 'Top' }, ...LEAGUES.map((l) => ({ key: l.key, label: l.short }))];

export default function NewsScreen() {
  const [league, setLeague] = useState('');
  const news = useAsync(() => api.news(league || undefined), [league]);

  return (
    <Screen title="Headlines" refreshing={news.loading && !!news.data} onRefresh={news.reload}>
      <Chips options={OPTIONS} value={league} onChange={setLeague} />
      {news.error ? (
        <ErrorView error={news.error} onRetry={news.reload} />
      ) : news.loading && !news.data ? (
        <Loading />
      ) : (
        <View>
          {news.data?.map((n) => (
            <NewsRow key={n.id} item={n} />
          ))}
        </View>
      )}
    </Screen>
  );
}
