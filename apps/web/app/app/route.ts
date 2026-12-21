/**
 * mystatline.com/app: the QR code / share link. Sends each visitor to the right place for their device:
 * iPhone/iPad → App Store, Android → Google Play, anything else → the brand page (sign-in landing).
 *
 * The store links are the apps' real addresses (the App Store Connect Apple ID of "Statline: Your Sports Players", the com.mystatline.app
 * Android package). They start working once each listing is live; until then the stores show a "not available"
 * page. Swap in other URLs here if needed.
 */
const APP_STORE = "https://apps.apple.com/app/id6850375535";
const PLAY_STORE = "https://play.google.com/store/apps/details?id=com.mystatline.app";
const WEB = "/login";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store", Vary: "User-Agent" };

export function GET(req: Request) {
  const ua = req.headers.get("user-agent") ?? "";
  const go = (to: string) => new Response(null, { status: 302, headers: { ...headers, Location: new URL(to, req.url).toString() } });
  if (/iPhone|iPad|iPod/i.test(ua)) return go(APP_STORE);
  if (/Android/i.test(ua)) return go(PLAY_STORE);
  // iPads ask for desktop sites, so they look like a Mac here; a touch screen gives them away in the browser.
  if (/Macintosh/i.test(ua)) {
    const html = `<!doctype html><meta name="viewport" content="width=device-width"><title>StatLine</title><script>location.replace(navigator.maxTouchPoints > 1 ? ${JSON.stringify(APP_STORE)} : ${JSON.stringify(WEB)})</script><noscript><meta http-equiv="refresh" content="0;url=${WEB}"></noscript>`;
    return new Response(html, { headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
  }
  return go(WEB);
}
