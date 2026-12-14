import { useEffect, useState } from 'react';
import { Image, Platform, Text, View } from 'react-native';
import mobileAds, { MaxAdContentRating, NativeAd, NativeAdView, NativeAsset, NativeAssetType, TestIds } from 'react-native-google-mobile-ads';
import { Row, s, T } from '@/components/ui';
import { c } from '@/lib/theme';
import { gatherAdConsent } from '@/lib/consent';
import { askTracking } from '@/lib/tracking';

/**
 * The AdMob "Game page native" units (Apps > StatLine iOS / Android > Ad units). Dev builds use Google's test unit
 * so we never click our own ads; real ads only serve once AdMob has reviewed each app after it's live in its store.
 */
const GAME_NATIVE_ID = Platform.select({ ios: 'ca-app-pub-4690839898779017/5182046933', android: 'ca-app-pub-4690839898779017/3314247716' });
const unitId = __DEV__ || !GAME_NATIVE_ID ? TestIds.NATIVE : GAME_NATIVE_ID;

/** Sports words sent with every request so the auction leans to sports advertisers (other categories are blocked in the AdMob console). */
const KEYWORDS = ['sports', 'nfl', 'nba', 'mlb', 'nhl', 'football', 'basketball', 'baseball', 'hockey', 'soccer', 'fantasy sports', 'sportswear', 'tickets'];

/**
 * Waits for the launch-time prompts (Google's EU consent form, then Apple's tracking prompt) and starts the SDK. Shared
 * by every ad. Resolves to null when consent rules out ads, else to whether ads may be personalised: on iOS that's the
 * tracking answer; on Android the consent form's own signal decides, so the app doesn't restrict it.
 */
let ready: Promise<boolean | null> | null = null;
function start(): Promise<boolean | null> {
  ready ??= (async () => {
    const tracking = await askTracking();
    if (!(await gatherAdConsent())) return null;
    const granted = Platform.OS === 'android' || tracking;
    await mobileAds().setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.G, tagForChildDirectedTreatment: false });
    await mobileAds().initialize();
    return granted;
  })();
  return ready;
}

/** A banner-height sponsored row in the page's own style. Nothing at all until an ad loads. */
export function AdCard({ contentUrl }: { contentUrl?: string }) {
  const [ad, setAd] = useState<NativeAd | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
    let live = true;
    let loaded: NativeAd | null = null;
    start()
      .then((personal) => (personal === null ? null : NativeAd.createForAdRequest(unitId, { keywords: KEYWORDS, contentUrl, requestNonPersonalizedAdsOnly: !personal })))
      .then((a) => {
        if (!a) return;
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
  // One banner-height row, like Google's small native template: icon, headline + Ad tag, button. No big image.
  return (
    <NativeAdView nativeAd={ad} style={[s.card, { paddingVertical: 10 }]} accessibilityLabel="Sponsored">
      <Row gap={10}>
        {ad.icon && (
          <NativeAsset assetType={NativeAssetType.ICON}>
            <Image source={{ uri: ad.icon.url }} style={{ width: 40, height: 40, borderRadius: 9 }} />
          </NativeAsset>
        )}
        <View style={{ flex: 1, gap: 3 }}>
          <NativeAsset assetType={NativeAssetType.HEADLINE}>
            <Text style={{ color: c.text, fontWeight: '700', fontSize: 14 }} numberOfLines={1}>
              {ad.headline}
            </Text>
          </NativeAsset>
          <Row gap={6}>
            <View style={{ backgroundColor: c.tint, borderColor: c.border, borderWidth: 1, borderRadius: 4, paddingHorizontal: 4 }}>
              <T size="xs" tone="muted" bold>
                Ad
              </T>
            </View>
            {ad.advertiser || ad.body ? (
              <NativeAsset assetType={ad.advertiser ? NativeAssetType.ADVERTISER : NativeAssetType.BODY}>
                <Text style={{ color: c.textDim, fontSize: 12, flexShrink: 1 }} numberOfLines={1}>
                  {ad.advertiser || ad.body}
                </Text>
              </NativeAsset>
            ) : null}
          </Row>
        </View>
        {ad.callToAction ? (
          <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
            <Text style={{ backgroundColor: c.accent, color: '#fff', fontWeight: '700', fontSize: 13, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, overflow: 'hidden' }} numberOfLines={1}>
              {ad.callToAction}
            </Text>
          </NativeAsset>
        ) : null}
      </Row>
    </NativeAdView>
  );
}
