import { createPrivateKey, sign, type KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';
import http2 from 'node:http2';

export interface PushMessage {
  title: string;
  body: string;
  /** Groups a game's alerts together in Notification Center. */
  threadId?: string;
  /** Replaces an earlier alert with the same id (e.g. repeated close-game updates). */
  collapseId?: string;
  data?: Record<string, unknown>;
}

export interface PushResult {
  ok: boolean;
  status: number;
  /** APNs reason, e.g. "BadDeviceToken" or "Unregistered". */
  reason?: string;
  /** The token is dead: forget the device. */
  gone: boolean;
}

/** The `aps` body of a Live Activity push (start / update / end), see Apple's ActivityKit push docs. */
export interface LiveActivityPush {
  event: 'start' | 'update' | 'end';
  /** For expo-widgets: { name: <createLiveActivity name>, props: <JSON string> }. */
  'content-state': { name: string; props: string };
  timestamp: number;
  'attributes-type'?: string;
  attributes?: Record<string, unknown>;
  'stale-date'?: number;
  'dismissal-date'?: number;
  'input-push-token'?: 1;
  alert?: { title: string; body: string };
}

export interface PushSender {
  /** False when no APNs key is configured: messages are only logged. */
  live: boolean;
  send(env: 'sandbox' | 'production', token: string, msg: PushMessage): Promise<PushResult>;
  /** Starts, updates or ends a Live Activity (token: push-to-start or the activity's own). */
  sendLiveActivity(env: 'sandbox' | 'production', token: string, aps: LiveActivityPush, priority?: 5 | 10): Promise<PushResult>;
  close(): void;
}

const HOSTS = { production: 'https://api.push.apple.com', sandbox: 'https://api.sandbox.push.apple.com' } as const;
const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');

/**
 * Sends iOS alerts straight to Apple (APNs) with a token-based .p8 key, over HTTP/2.
 * Configure with APNS_KEY_PATH (or APNS_KEY, the key's PEM text), APNS_KEY_ID, APNS_TEAM_ID and
 * APNS_TOPIC (the bundle id). Without a key it logs what it would have sent.
 */
export function createApns(env = process.env): PushSender {
  const keyId = env.APNS_KEY_ID;
  const teamId = env.APNS_TEAM_ID;
  const topic = env.APNS_TOPIC || 'com.mystatline.statline';
  let key: KeyObject | undefined;
  try {
    const pem = env.APNS_KEY || (env.APNS_KEY_PATH ? readFileSync(env.APNS_KEY_PATH, 'utf8') : '');
    if (pem && keyId && teamId) key = createPrivateKey(pem);
  } catch (err) {
    console.error(`⚠️  APNs key could not be read: ${(err as Error).message}`);
  }

  if (!key) {
    return {
      live: false,
      async send(e, token, msg) {
        console.log(`🔕 [push dry-run ${e}] ${token.slice(0, 8)}… ${msg.title}: ${msg.body}`);
        return { ok: true, status: 200, gone: false };
      },
      async sendLiveActivity(e, token, aps) {
        console.log(`🔕 [live activity dry-run ${e}] ${token.slice(0, 8)}… ${aps.event}`);
        return { ok: true, status: 200, gone: false };
      },
      close() {},
    };
  }

  let jwt = '';
  let jwtAt = 0;
  const bearer = () => {
    // Apple wants a fresh token at most every 20 min and rejects ones older than an hour.
    if (Date.now() - jwtAt > 40 * 60_000) {
      const head = b64url(JSON.stringify({ alg: 'ES256', kid: keyId }));
      const claims = b64url(JSON.stringify({ iss: teamId, iat: Math.floor(Date.now() / 1000) }));
      const sig = sign('sha256', Buffer.from(`${head}.${claims}`), { key: key!, dsaEncoding: 'ieee-p1363' });
      jwt = `${head}.${claims}.${b64url(sig)}`;
      jwtAt = Date.now();
    }
    return jwt;
  };

  const sessions: Partial<Record<'sandbox' | 'production', http2.ClientHttp2Session>> = {};
  const session = (e: 'sandbox' | 'production') => {
    const s = sessions[e];
    if (s && !s.closed && !s.destroyed) return s;
    const next = http2.connect(HOSTS[e]);
    next.on('error', (err) => console.error(`APNs ${e} connection error: ${err.message}`));
    next.on('goaway', () => next.close());
    next.unref();
    sessions[e] = next;
    return next;
  };

  const post = (e: 'sandbox' | 'production', token: string, headers: Record<string, string>, payload: string) =>
    new Promise<PushResult>((resolve) => {
      let req: http2.ClientHttp2Stream;
      try {
        req = session(e).request({ ':method': 'POST', ':path': `/3/device/${token}`, authorization: `bearer ${bearer()}`, ...headers });
      } catch (err) {
        resolve({ ok: false, status: 0, reason: (err as Error).message, gone: false });
        return;
      }
      let status = 0;
      let body = '';
      req.setEncoding('utf8');
      req.on('response', (h) => (status = Number(h[':status'])));
      req.on('data', (c) => (body += c));
      req.on('error', (err) => resolve({ ok: false, status, reason: err.message, gone: false }));
      req.on('end', () => {
        let reason: string | undefined;
        try {
          reason = body ? (JSON.parse(body) as { reason?: string }).reason : undefined;
        } catch {}
        resolve({ ok: status === 200, status, reason, gone: status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered' });
      });
      req.setTimeout(10_000, () => req.close(http2.constants.NGHTTP2_CANCEL));
      req.end(payload);
    });

  return {
    live: true,
    sendLiveActivity(e, token, aps, priority = 10) {
      return post(
        e,
        token,
        { 'apns-topic': `${topic}.push-type.liveactivity`, 'apns-push-type': 'liveactivity', 'apns-priority': String(priority) },
        JSON.stringify({ aps }),
      );
    },
    send(e, token, msg) {
      const payload = JSON.stringify({
        aps: {
          alert: { title: msg.title, body: msg.body },
          sound: 'default',
          ...(msg.threadId ? { 'thread-id': msg.threadId } : {}),
        },
        // expo-notifications reads a remote alert's custom data from the "body" key.
        ...(msg.data ? { body: msg.data } : {}),
      });
      return post(
        e,
        token,
        {
          'apns-topic': topic,
          'apns-push-type': 'alert',
          'apns-priority': '10',
          ...(msg.collapseId ? { 'apns-collapse-id': msg.collapseId.slice(0, 64) } : {}),
        },
        payload,
      );
    },
    close() {
      for (const s of Object.values(sessions)) s?.close();
    },
  };
}
