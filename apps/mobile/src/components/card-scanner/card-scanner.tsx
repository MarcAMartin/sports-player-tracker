import { useIsFocused } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, Linking, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CARD_ASPECT, matchCardText, parseCardText, regionInPhoto, type PlayerSummary } from '@player-radar/shared';
import { useWatchlist } from '@player-radar/shared/react';
import { api } from '@/lib/api';
import { cardReader } from '@/lib/card-reader';
import { CardFrame } from './card-frame';
import { ManualEntry } from './manual-entry';
import { ScanSheet, type SheetState } from './scan-sheet';
import { GOLD, scannerText } from './colors';

const key = (p: PlayerSummary) => `${p.league}:${p.id}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One look at the card every ~0.9 s: quick enough to feel instant, light on battery. */
const SCAN_EVERY = 900;
/**
 * Name-like text read this many times without a match, and at least this long after the scanner
 * started looking: offer the name box. A real card has brand, set and team lines that look like
 * names, and glare spoils some frames, so a couple of misses mean nothing yet.
 */
const MISSES_BEFORE_TYPING = 4;
const LOOK_BEFORE_TYPING = 7000;
/** Nothing readable for this long: offer the name box. */
const IDLE_BEFORE_TYPING = 9000;

/**
 * The Card Scanner: a full camera view with a card outline. Hold a card inside it and the player's
 * name is read on the phone (no picture leaves it), matched with the player search, and shown in a
 * sheet to track. The camera stays up and starts looking again after each add, so cards can be
 * scanned one after another.
 */
export function CardScanner({ onClose }: { onClose?: () => void }) {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  // The camera fills this view (the whole screen, or above the tab bar in the tab).
  const [size, setSize] = useState({ width: win.width, height: win.height });
  const { width, height } = size;
  const focused = useIsFocused();
  const { isFollowing } = useWatchlist();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [player, setPlayer] = useState<PlayerSummary>();
  const [alternatives, setAlternatives] = useState<PlayerSummary[]>([]);
  const [sheet, setSheet] = useState<SheetState>('open');
  const [typing, setTyping] = useState(!cardReader.available);
  const [inputFocused, setInputFocused] = useState(false);
  // Opened from the "Type a name" pill: focus the field (which pauses scanning while typing).
  const [typingAsked, setTypingAsked] = useState(false);
  const [hint, setHint] = useState<string>();
  const [status, setStatus] = useState<string>();
  const [toast, setToast] = useState<string>();
  // The keyboard's height while it's up: the name box moves above it.
  const [keyboard, setKeyboard] = useState(0);
  // A just-added or just-closed player stays skipped for a moment, so the same card still in view
  // doesn't pop straight back up.
  const skip = useRef<{ key: string; until: number }>(undefined);
  const searchCache = useRef(new Map<string, Promise<PlayerSummary[]>>());
  // The player in the (minimized) sheet: the scanner keeps looking but won't re-open them.
  const shown = useRef<string>(undefined);
  useEffect(() => {
    shown.current = player ? key(player) : undefined;
  }, [player]);

  // The card outline: 5:7 like a real card, centred a little above the middle.
  const frameW = Math.min(width * 0.74, 330);
  const frameH = frameW / CARD_ASPECT;
  const frame = { x: (width - frameW) / 2, y: Math.max(insets.top + 70, (height - frameH) / 2 - 60), width: frameW, height: frameH };

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setForeground(s === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setKeyboard(e.endCoordinates.height));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(0));
    return () => (show.remove(), hide.remove());
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(undefined), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  // First open: ask straight away (iOS shows its prompt with the camera usage text).
  useEffect(() => {
    if (cardReader.available && permission && !permission.granted && permission.status === 'undetermined' && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission]);

  const granted = permission?.granted === true;
  const cameraOn = focused && foreground && granted && cardReader.available;
  // The camera view unmounts when the screen loses focus; wait for it to be ready again.
  const [wasOn, setWasOn] = useState(cameraOn);
  if (wasOn !== cameraOn) {
    setWasOn(cameraOn);
    if (!cameraOn) setReady(false);
  }
  // Look for a card unless the sheet is open, or the name box is in use.
  const scanning = cameraOn && ready && !(player && sheet === 'open') && !inputFocused;

  useEffect(() => {
    if (!scanning) return;
    let cancelled = false;
    let misses = 0;
    const started = Date.now();
    let lastSeen = started;
    const search = (q: string) => {
      const k = q.toLowerCase();
      let hit = searchCache.current.get(k);
      if (!hit) {
        hit = api.search(q).catch((e) => {
          searchCache.current.delete(k);
          throw e;
        });
        searchCache.current.set(k, hit);
      }
      return hit;
    };
    const once = async () => {
      const cam = camera.current;
      if (!cam) return;
      const photo = await cam.takePictureAsync({ quality: 0.6, shutterSound: false, exif: false });
      if (!photo?.uri) return;
      const region = regionInPhoto(frame, { width, height }, { width: photo.width, height: photo.height });
      const lines = await cardReader.read(photo.uri, region);
      if (cancelled) return;
      const names = parseCardText(lines);
      if (names.length === 0) {
        setStatus(undefined);
        if (Date.now() - lastSeen > IDLE_BEFORE_TYPING) setTyping(true);
        return;
      }
      lastSeen = Date.now();
      setStatus(`Looking up ${names[0].name}…`);
      const result = await matchCardText(lines, search);
      if (cancelled) return;
      setStatus(undefined);
      const match = result.match?.player;
      if (match) {
        const s = skip.current;
        if (s && s.key === key(match) && Date.now() < s.until) return;
        skip.current = undefined;
        if (shown.current === key(match)) return;
        misses = 0;
        if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setPlayer(match);
        setAlternatives(result.alternatives);
        setSheet('open');
        setTyping(false);
        setHint(undefined);
        return;
      }
      misses += 1;
      if (misses >= MISSES_BEFORE_TYPING && Date.now() - started >= LOOK_BEFORE_TYPING) {
        setHint(names[0].name);
        setTyping(true);
      }
    };
    void (async () => {
      while (!cancelled) {
        const t = Date.now();
        try {
          await once();
        } catch {
          setStatus(undefined);
        }
        await sleep(Math.max(250, SCAN_EVERY - (Date.now() - t)));
      }
    })();
    return () => {
      cancelled = true;
    };
    // frame/width/height only change on rotation, which the app doesn't do.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanning]);

  const show = (p: PlayerSummary, others: PlayerSummary[] = []) => {
    Keyboard.dismiss();
    setInputFocused(false);
    setPlayer(p);
    setAlternatives(others.filter((o) => key(o) !== key(p)));
    setSheet('open');
  };

  /** Back to scanning: close the sheet and skip this player for a while (just added: until another card is read). */
  const reset = (p?: PlayerSummary, forGood = false) => {
    if (p) skip.current = { key: key(p), until: forGood ? Infinity : Date.now() + 6000 };
    setPlayer(undefined);
    setAlternatives([]);
    setHint(undefined);
    setTypingAsked(false);
    setInputFocused(false);
    setTyping(!cardReader.available);
  };

  const added = (p: PlayerSummary) => {
    setToast(`${p.name} added to your Tracker`);
    reset(p, true);
  };

  return (
    <View style={styles.fill} onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      {cameraOn ? (
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing="back"
          animateShutter={false}
          // 4K: names on some cards are printed small (a thin bar at the bottom), and only the card
          // outline is read, so the extra pixels go where they help.
          pictureSize={Platform.OS === 'ios' ? '3840x2160' : undefined}
          onCameraReady={() => setReady(true)}
          onMountError={() => setTyping(true)}
          accessibilityLabel="Camera view"
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#05080F' }]} />
      )}

      <CardFrame frame={frame} active={scanning} />

      {/* Top bar: title, status, close. */}
      <View style={[styles.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Card Scanner</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {!cardReader.available
              ? 'Type a name to find a player'
              : !granted
                ? 'Camera access is needed to scan'
                : status ?? 'Hold a card inside the outline'}
          </Text>
        </View>
        {onClose && (
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close the Card Scanner" hitSlop={10} style={({ pressed }) => [styles.close, pressed && { opacity: 0.6 }]}>
            <Text style={{ color: '#fff', fontSize: 20, fontWeight: '600', marginTop: -2 }}>×</Text>
          </Pressable>
        )}
      </View>

      {cardReader.available && permission && !granted && (
        <View style={[styles.permission, { top: frame.y + frame.height / 2 - 70 }]}>
          <Text style={styles.permissionText}>StatLine uses the camera only to read the name on a sports card. The picture stays on your phone.</Text>
          <Pressable
            onPress={() => (permission.canAskAgain ? void requestPermission() : void Linking.openSettings())}
            accessibilityRole="button"
            style={({ pressed }) => [styles.goldButton, pressed && { opacity: 0.7 }]}
          >
            <Text style={{ color: '#1A1407', fontWeight: '800' }}>{permission.canAskAgain ? 'Allow camera' : 'Open Settings'}</Text>
          </Pressable>
        </View>
      )}

      {toast && (
        <View style={[styles.toast, { top: frame.y + frame.height + 14 }]} pointerEvents="none" accessibilityLiveRegion="polite">
          <Text style={{ color: '#0B1A12', fontWeight: '800', fontSize: 13 }}>✓ {toast}</Text>
        </View>
      )}

      {/* The name box: after a card can't be matched, or any time from the "Type a name" pill. */}
      {!(player && sheet === 'open') && (
        <View
          style={[
            styles.bottom,
            {
              // Above the keyboard when it's up (less whatever sits below this view, like the tab bar).
              paddingBottom: keyboard > 0 ? Math.max(12, keyboard - (win.height - height) + 10) : Math.max(insets.bottom, 12) + (player ? 78 : 0),
            },
          ]}
          pointerEvents="box-none"
        >
          {typing ? (
            <ManualEntry
              hint={hint}
              // The keyboard only comes up when asked for; a box opened after misses waits for a tap,
              // and the scanner keeps looking meanwhile.
              autoFocus={cardReader.available && typingAsked}
              onFocusChange={setInputFocused}
              onPick={(p, all) => show(p, all)}
              onClose={cardReader.available ? () => (setTyping(false), setTypingAsked(false), setHint(undefined)) : undefined}
            />
          ) : (
            <Pressable
              onPress={() => (setTypingAsked(true), setTyping(true))}
              accessibilityRole="button"
              accessibilityLabel="Type a player's name instead"
              style={({ pressed }) => [styles.pill, pressed && { opacity: 0.7 }]}
            >
              <Text style={{ color: scannerText, fontWeight: '700', fontSize: 13 }}>Can&apos;t scan it? Type a name</Text>
            </Pressable>
          )}
        </View>
      )}

      {player && (
        <ScanSheet
          player={player}
          alternatives={alternatives}
          state={sheet}
          tracked={isFollowing(player)}
          onState={setSheet}
          onPick={(p) => show(p, [player, ...alternatives])}
          onAdded={added}
          onClose={() => reset(player)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#05080F' },
  top: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 18, gap: 12 },
  title: { color: '#fff', fontSize: 22, fontWeight: '800', letterSpacing: -0.3, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6 },
  subtitle: { color: GOLD, fontSize: 13.5, fontWeight: '600', marginTop: 2, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10,18,34,0.6)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  permission: { position: 'absolute', left: 36, right: 36, alignItems: 'center', gap: 14, padding: 18, borderRadius: 18, backgroundColor: 'rgba(10,18,34,0.78)' },
  permissionText: { color: '#E6ECF5', textAlign: 'center', fontSize: 14, lineHeight: 20 },
  goldButton: { backgroundColor: GOLD, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999 },
  toast: { position: 'absolute', alignSelf: 'center', backgroundColor: '#2BF5A6', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, alignItems: 'center' },
  pill: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: 'rgba(10,18,34,0.62)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
});
