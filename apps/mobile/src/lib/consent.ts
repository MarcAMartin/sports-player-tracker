import { useEffect, useState } from 'react';
import { AdsConsent, AdsConsentPrivacyOptionsRequirementStatus } from 'react-native-google-mobile-ads';

/**
 * Google's consent form for ads (AdMob > Privacy & messaging > "StatLine EU consent"). It only appears where the law
 * asks for it (the EEA, UK and Switzerland); everywhere else this resolves at once with ads allowed. It runs before
 * Apple's tracking prompt, as Google recommends, and before the ad SDK requests anything.
 */
let gathered: Promise<boolean> | null = null;
export function gatherAdConsent(): Promise<boolean> {
  gathered ??= AdsConsent.gatherConsent()
    .then((info) => info.canRequestAds)
    // Offline or the form failed to load: fall back to whatever was decided before (no ads if nothing was).
    .catch(() => AdsConsent.getConsentInfo().then((info) => info.canRequestAds))
    .catch(() => false);
  return gathered;
}

/** True when the user is in a region where they must be able to change their choice later (Settings shows a button). */
export function usePrivacyOptionsRequired(): boolean {
  const [required, setRequired] = useState(false);
  useEffect(() => {
    let live = true;
    void gatherAdConsent()
      .then(() => AdsConsent.getConsentInfo())
      .then((info) => live && setRequired(info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return required;
}

/** Re-opens the consent form so the user can change or withdraw their choice. */
export function showAdPrivacyOptions(): Promise<unknown> {
  return AdsConsent.showPrivacyOptionsForm().catch(() => {});
}
