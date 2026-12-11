import { createHash } from 'node:crypto';
import { sendNotification, WebPushError } from 'web-push';
import type { PushMessage, PushResult } from './apns';

/** A browser's push subscription (PushSubscription.toJSON()). */
export interface WebSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** What the service worker (apps/web/public/sw.js) reads from each push. */
export interface WebPushPayload {
  title: string;
  body: string;
  /** Replaces an earlier notification with the same tag. */
  tag?: string;
  /** Site path opened on tap. */
  url: string;
}

export interface WebPushSender {
  /** False when no VAPID keys are configured: website push is off. */
  live: boolean;
  /** The VAPID public key browsers subscribe with (applicationServerKey). */
  publicKey?: string;
  send(sub: WebSubscription, msg: PushMessage): Promise<PushResult>;
}

/** The device "token" for a browser: a hash of its push endpoint (endpoints are long and unique). */
export const webToken = (endpoint: string) => `web_${createHash('sha256').update(endpoint).digest('hex')}`;

/** Accepts a PushSubscription JSON from a browser, or undefined if it isn't one. */
export function parseSubscription(raw: unknown): WebSubscription | undefined {
  const s = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | undefined;
  const endpoint = typeof s?.endpoint === 'string' ? s.endpoint : '';
  const p256dh = typeof s?.keys?.p256dh === 'string' ? s.keys.p256dh : '';
  const auth = typeof s?.keys?.auth === 'string' ? s.keys.auth : '';
  if (!/^https:\/\/[^\s]{10,1000}$/.test(endpoint)) return undefined;
  if (!/^[A-Za-z0-9_=-]{20,200}$/.test(p256dh) || !/^[A-Za-z0-9_=-]{8,100}$/.test(auth)) return undefined;
  return { endpoint, keys: { p256dh, auth } };
}

/** The notification a browser shows for one alert. */
export function webPayload(msg: PushMessage): WebPushPayload {
  const path = typeof msg.data?.path === 'string' ? msg.data.path : '/';
  return { title: msg.title, body: msg.body, tag: msg.collapseId ?? msg.threadId, url: path };
}

/**
 * Sends website alerts through the browsers' push services (standard Web Push with VAPID).
 * Configure with VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT; without keys nothing is sent.
 */
export function createWebPush(env = process.env): WebPushSender {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  const subject = env.VAPID_SUBJECT?.trim() || 'https://www.mystatline.com';
  if (!publicKey || !privateKey) {
    return {
      live: false,
      async send(sub, msg) {
        console.log(`🔕 [web push off] ${sub.endpoint.slice(0, 40)}… ${msg.title}: ${msg.body}`);
        return { ok: true, status: 200, gone: false };
      },
    };
  }
  return {
    live: true,
    publicKey,
    async send(sub, msg) {
      try {
        const res = await sendNotification(sub, JSON.stringify(webPayload(msg)), {
          vapidDetails: { subject, publicKey, privateKey },
          TTL: 15 * 60,
          urgency: 'high',
          timeout: 10_000,
        });
        return { ok: true, status: res.statusCode, gone: false };
      } catch (err) {
        if (err instanceof WebPushError) {
          // 404/410: the browser unsubscribed or the subscription expired.
          const gone = err.statusCode === 404 || err.statusCode === 410;
          return { ok: false, status: err.statusCode, reason: err.body?.slice(0, 120) || err.message, gone };
        }
        return { ok: false, status: 0, reason: (err as Error).message, gone: false };
      }
    },
  };
}
