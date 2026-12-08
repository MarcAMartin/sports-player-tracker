import { useEffect, useState } from 'react';
import { Image, Platform, Text, View } from 'react-native';
import { getTrackingPermissionsAsync, requestTrackingPermissionsAsync } from 'expo-tracking-transparency';
import mobileAds, { MaxAdContentRating, NativeAd, NativeAdView, NativeAsset, NativeAssetType, NativeMediaView, TestIds } from 'react-native-google-mobile-ads';
import { Row, s, T } from '@/components/ui';
import { c } from '@/lib/theme';

/**
 * The AdMob "Game page native" unit (Apps > StatLine > Ad units). Dev builds use Google's test unit so we never
 * click our own ads; real ads only serve once AdMob has reviewed the app after it's live on the App Store.
 */
const GAME_NATIVE_ID = 'ca-app-pub-4690839898779017/5182046933';
const unitId = __DEV__ ? TestIds.NATIVE : GAME_NATIVE_ID;

/** Sports words sent with every request so the auction leans to sports advertisers (other categories are blocked in the AdMob console). */
const KEYWORDS = ['sports', 'nfl', 'nba', 'mlb', 'nhl', 'football', 'basketball', 'baseball', 'hockey', 'soccer', 'fantasy sports', 'sportswear', 'tickets'];

/** Asks for tracking once (Apple requires it before personalised ads), then starts the SDK. Shared by every ad. */
let ready: Promise<boolean> | null = null;
function start(): Promise<boolean> {
  ready ??= (async () => {
    let granted = false;
    try {
      const current = await getTrackingPermissionsAsync();
      granted = current.granted || (current.canAskAgain && (await requestTrackingPermissionsAsync()).granted);
    } catch {}
    await mobileAds().setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.T, tagForChildDirectedTreatment: false });
    await mobileAds().initialize();
    return granted;
  })();
  return ready;
}

/** A sponsored card in the page's own style: sponsor, headline, image, button. Nothing at all until an ad loads. */
export function AdCard({ contentUrl }: { contentUrl?: string }) {
  const [ad, setAd] = useState<NativeAd | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let live = true;
    let loaded: NativeAd | null = null;
    start()
      .then((tracking) => NativeAd.createForAdRequest(unitId, { keywords: KEYWORDS, contentUrl, requestNonPersonalizedAdsOnly: !tracking }))
      .then((a) => {
        loaded = a;
        if (live) setAd(a);
        else a.destroy();
      })
      .catch(() => {});
    return () => {
      live = false;
      loaded?.destroy();
    };
  }, [contentUrl]);

  if (!ad) return null;
  return (
    <NativeAdView nativeAd={ad} style={s.card} accessibilityLabel="Sponsored">
      <Row gap={10}>
        {ad.icon && (
          <NativeAsset assetType={NativeAssetType.ICON}>
            <Image source={{ uri: ad.icon.url }} style={{ width: 36, height: 36, borderRadius: 8 }} />
          </NativeAsset>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <NativeAsset assetType={NativeAssetType.HEADLINE}>
            <Text style={{ color: c.text, fontWeight: '700', fontSize: 15 }} numberOfLines={2}>
              {ad.headline}
            </Text>
          </NativeAsset>
          <Row gap={6}>
            <View style={{ backgroundColor: c.tint, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 }}>
              <T size="xs" tone="muted" bold>
                Ad
              </T>
            </View>
            {ad.advertiser ? (
              <NativeAsset assetType={NativeAssetType.ADVERTISER}>
                <Text style={{ color: c.textDim, fontSize: 12 }} numberOfLines={1}>
                  {ad.advertiser}
                </Text>
              </NativeAsset>
            ) : null}
          </Row>
        </View>
      </Row>
      {ad.body ? (
        <NativeAsset assetType={NativeAssetType.BODY}>
          <Text style={{ color: c.textDim, fontSize: 13 }} numberOfLines={2}>
            {ad.body}
          </Text>
        </NativeAsset>
      ) : null}
      {ad.mediaContent && <NativeMediaView resizeMode="cover" style={{ alignSelf: 'center', width: '100%', borderRadius: 10, maxHeight: 200 }} />}
      {ad.callToAction ? (
        <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
          <Text style={{ backgroundColor: c.accent, color: '#fff', fontWeight: '700', fontSize: 14, textAlign: 'center', paddingVertical: 10, borderRadius: 10, overflow: 'hidden' }}>
            {ad.callToAction}
          </Text>
        </NativeAsset>
      ) : null}
    </NativeAdView>
  );
}
