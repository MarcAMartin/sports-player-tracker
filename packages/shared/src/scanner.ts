/**
 * Card Scanner: turns the text read off a sports card into a StatLine player.
 *
 * Platform-free on purpose. The phone (or later the website / Android) reads the card's text with
 * its own on-device recognizer and hands the lines over here; this file picks the likely name and
 * matches it against the player search. Nothing here sees the image.
 */
import type { PlayerSummary } from './types';

/** One line of text the recognizer found on the card. */
export interface ScannedLine {
  text: string;
  /** 0–1, from the recognizer. */
  confidence?: number;
  /** The line's height as a share of the scanned area (0–1): names are usually the biggest text. */
  height?: number;
  /** Distance from the top of the scanned area (0–1). */
  top?: number;
}

/** A piece of card text that could be the player's name, best first. */
export interface NameCandidate {
  name: string;
  score: number;
}

export interface CardMatch {
  player: PlayerSummary;
  /** 0–1: how well the name on the card matches the player's name. */
  score: number;
  /** The text that was searched. */
  query: string;
}

export interface CardScanResult {
  match?: CardMatch;
  /** Other players that came close (shown as "Not them?" choices). */
  alternatives: PlayerSummary[];
  candidates: NameCandidate[];
}

/** Card text that is never part of a player's name: brands, card words, leagues, positions. */
const NOT_A_NAME = new Set(
  `topps panini prizm donruss select optic mosaic chrome bowman upper deck fleer score hoops leaf
  rookie rookies rc card cards base insert parallel refractor auto autograph autographed signature signatures
  patch jersey relic memorabilia numbered edition series season update draft pick picks prospect prospects
  first 1st stadium club flagship heritage finest contenders certified national treasures immaculate
  spectra obsidian chronicles absolute phoenix revolution illusions instant now the and of for all star stars
  game games league basketball football baseball hockey soccer nba nfl mlb nhl wnba mls ncaa usa
  guard forward center pitcher catcher outfield outfielder infield infielder shortstop quarterback receiver
  running back wide tight end linebacker defense defensive safety cornerback kicker punter goalie goaltender
  goalkeeper defender midfielder striker winger inc licensed product official officially trademark trademarks
  collect collection set team rated legends hall fame mvp champion champions championship sport sports
  trading company printed made in china authentic genuine limited gold silver holo prizms court kings
  point photo variation sp ssp short print rpa debut year years career stats statistics height weight born
  college school bats throws ht wt pos no`.split(/\s+/),
);

const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v']);

/** Lowercase, no accents, no punctuation, no Jr./III: "Luka Dončić Jr." → "luka doncic". */
export function normalizeName(s: string): string {
  const words = s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z' -]/g, ' ')
    .replace(/['-]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  while (words.length > 1 && SUFFIXES.has(words[words.length - 1])) words.pop();
  return words.join(' ');
}

/** "JALEN BRUNSON" → "Jalen Brunson"; mixed case is kept ("LeBron James"). */
function displayCase(s: string): string {
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

/** A word that could be part of a name: letters (any alphabet), with ' - . inside. */
const NAME_WORD = /^\p{L}[\p{L}'’.-]*$/u;

function tidy(text: string): string {
  return text
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}]+|[^\p{L}.]+$/gu, '')
    .trim();
}

/**
 * The words of a line, if the whole line could be a name; "Last, First" comes back as "First Last".
 * `named` drops card words ("RC Jalen Brunson" → "Jalen Brunson"); `words` keeps them, since a few
 * are real surnames too (Ky Bowman, Josh Hall).
 */
function nameWords(text: string): { words: string[]; named: string[] } | undefined {
  let t = tidy(text);
  const comma = /^([\p{L}'.-]+),\s*([\p{L}'. -]+)$/u.exec(t);
  if (comma) t = `${comma[2]} ${comma[1]}`;
  const words = t.split(' ').filter(Boolean);
  if (words.length === 0 || words.length > 4) return undefined;
  if (!words.every((w) => NAME_WORD.test(w))) return undefined;
  const named = words.filter((w) => !NOT_A_NAME.has(normalizeName(w)));
  // Only card words ("ROOKIE CARD", "Point Guard"): not a name.
  if (named.length === 0) return undefined;
  if (words.join('').replace(/[^\p{L}]/gu, '').length < 4) return undefined;
  return { words, named };
}

/**
 * The lines most likely to be the player's name, best first. Big text near the top or bottom of the
 * card that looks like two or three words wins; brand names, positions and card words are skipped.
 */
export function parseCardText(lines: ScannedLine[], max = 4): NameCandidate[] {
  const parts: ScannedLine[] = [];
  for (const line of lines) {
    // "JALEN BRUNSON • GUARD", "Jalen Brunson | Knicks": each side on its own.
    for (const piece of line.text.split(/\s*[|•·/]\s*|\s+-\s+/)) {
      if (piece.trim()) parts.push({ ...line, text: piece });
    }
  }
  const tallest = Math.max(0, ...parts.map((p) => p.height ?? 0));
  const out = new Map<string, NameCandidate>();
  const add = (words: string[], line: ScannedLine, bonus = 0) => {
    const name = displayCase(words.join(' '));
    const key = normalizeName(name);
    if (!key) return;
    let score = 0;
    score += words.length === 2 ? 3 : words.length === 3 ? 2.2 : words.length === 4 ? 1 : 0.8;
    if (tallest > 0 && line.height) score += 3 * (line.height / tallest);
    score += 1.5 * (line.confidence ?? 0.8);
    // Names sit in a band at the top or the bottom of the card; the middle is the photo (and the
    // team script on a jersey).
    if (line.top != null) score += 0.6 * Math.min(1, Math.abs(line.top - 0.5) * 2.2);
    // Names are printed all caps or in title case, rarely all lower case.
    if (words.every((w) => /^\p{Lu}/u.test(w))) score += 0.6;
    score += bonus;
    const prev = out.get(key);
    if (!prev || prev.score < score) out.set(key, { name, score });
  };
  parts.forEach((line, i) => {
    const found = nameWords(line.text);
    if (!found) return;
    if (found.named.join('').length >= 4) add(found.named, line);
    if (found.named.length < found.words.length) add(found.words, line, -1.2 * (found.words.length - found.named.length));
    // First name over last name on two lines ("JALEN" / "BRUNSON").
    const next = parts[i + 1];
    const after = next && nameWords(next.text);
    // (Not a line and the recognizer's other reading of the same line, which share a position.)
    const sameSpot = next && next.top != null && next.top === line.top && next.height === line.height;
    if (found.named.length === 1 && found.words.length === 1 && after?.words.length === 1 && !sameSpot) {
      add([...found.words, ...after.words], next.height && (line.height ?? 0) < next.height ? next : line, 0.4);
    }
  });
  return [...out.values()].sort((a, b) => b.score - a.score).slice(0, max);
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

const ratio = (a: string, b: string) => (a || b ? 1 - levenshtein(a, b) / Math.max(a.length, b.length) : 1);

/**
 * 0–1: how alike two names are, forgiving the usual card-reading slips (one wrong letter, a missing
 * Jr., accents, first and last name swapped, an initial for the first name).
 */
export function nameSimilarity(a: string, b: string): number {
  const x = normalizeName(a);
  const y = normalizeName(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const xs = x.split(' ');
  const ys = y.split(' ');
  let best = ratio(x, y);
  best = Math.max(best, ratio([...xs].sort().join(' '), [...ys].sort().join(' ')));
  // "J. Brunson" / "Jalen Brunson": same last name, matching initial.
  if (xs.length > 1 && ys.length > 1 && xs[xs.length - 1] === ys[ys.length - 1] && (xs[0].length === 1 || ys[0].length === 1) && xs[0][0] === ys[0][0]) {
    best = Math.max(best, 0.9);
  }
  return best;
}

/** How sure a name match must be before the sheet shows the player without asking. */
export const CARD_MATCH_THRESHOLD = 0.8;

/** Order search results for a card: the closest name first, nudged by the team or jersey number printed on it. */
export function rankCardResults(query: string, results: PlayerSummary[], cardText = ''): CardMatch[] {
  const text = ` ${normalizeName(cardText.replace(/#/g, ' '))} `;
  const digits = ` ${cardText.replace(/[^0-9]+/g, ' ')} `;
  return results
    .map((player) => {
      let score = nameSimilarity(query, player.name);
      const team = player.team;
      if (team) {
        const words = normalizeName(team.name ?? '').split(' ').filter((w) => w.length > 3);
        const nickname = words[words.length - 1];
        if (nickname && text.includes(` ${nickname} `)) score += 0.04;
      }
      if (player.jersey && digits.includes(` ${player.jersey} `)) score += 0.02;
      if (player.active !== false) score += 0.01;
      return { player, score, query };
    })
    .sort((a, b) => b.score - a.score)
    .map((m) => ({ ...m, score: Math.min(1, m.score) }));
}

const key = (p: PlayerSummary) => `${p.league}:${p.id}`;

/**
 * Find the player on a card. Searches the best few name candidates (all at once, so a scan stays
 * quick); when none match, tries the last and the first name alone, so one misread word (glare on a
 * toploader, a condensed font) doesn't lose the card.
 */
export async function matchCardText(
  lines: ScannedLine[],
  search: (q: string) => Promise<PlayerSummary[]>,
  opts: { tries?: number; threshold?: number } = {},
): Promise<CardScanResult> {
  const threshold = opts.threshold ?? CARD_MATCH_THRESHOLD;
  const candidates = parseCardText(lines);
  const cardText = lines.map((l) => l.text).join(' ');
  const scored: CardMatch[] = [];
  const run = async (queries: string[]) => {
    const found = await Promise.all(queries.map((q) => search(q).then((r) => ({ q, r }), () => ({ q, r: [] as PlayerSummary[] }))));
    for (const { q, r } of found) {
      // Score against the name read off the card, not the shortened query.
      const word = normalizeName(q);
      const read = candidates.find((c) => c.name === q)?.name ?? candidates.find((c) => normalizeName(c.name).split(' ').includes(word))?.name ?? q;
      scored.push(...rankCardResults(read, r, cardText));
    }
  };
  await run(candidates.slice(0, opts.tries ?? 4).map((c) => c.name));
  const best = () => [...scored].sort((a, b) => b.score - a.score)[0];
  if (!best() || best().score < threshold) {
    // The top name's last word, then its first: whichever was read right finds the player, and the
    // full read name still has to be close (one slipped letter) to count as a match.
    const words = candidates[0]?.name.split(' ').filter((w) => !SUFFIXES.has(normalizeName(w))) ?? [];
    const single = words.length > 1 ? [words[words.length - 1], words[0]].filter((w) => normalizeName(w).length >= 3) : [];
    if (single.length) await run(single);
  }
  const sorted = [...scored].sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const unique = sorted.filter((m) => !seen.has(key(m.player)) && seen.add(key(m.player)));
  const match = unique[0] && unique[0].score >= threshold ? unique[0] : undefined;
  const alternatives = unique
    .filter((m) => m !== match && m.score >= 0.6)
    .slice(0, 4)
    .map((m) => m.player);
  return { match, alternatives, candidates };
}

/** A rectangle as 0–1 fractions of an image, measured from the top left. */
export interface ScanRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * What each platform plugs in to read a card. The camera and the text recognizer stay behind this:
 * iOS uses Apple Vision, Android can use ML Kit, the website a browser recognizer. Readers must run on
 * the device and must not keep the picture.
 */
export interface CardTextReader {
  readonly available: boolean;
  /** Read the text in `image` (a local file URI), only inside `region` when given. */
  read(image: string, region?: ScanRegion): Promise<ScannedLine[]>;
}

/** Standard trading card: 2.5 × 3.5 in. */
export const CARD_ASPECT = 2.5 / 3.5;

/**
 * Where an on-screen card outline lands on the photo, for a preview that fills its view (aspect fill,
 * so the photo's overflow is cropped off evenly). `margin` widens the region a little for a card held
 * slightly off the outline.
 */
export function regionInPhoto(
  outline: { x: number; y: number; width: number; height: number },
  view: { width: number; height: number },
  photo: { width: number; height: number },
  margin = 0.06,
): ScanRegion {
  const scale = Math.max(view.width / photo.width, view.height / photo.height);
  const shownW = photo.width * scale;
  const shownH = photo.height * scale;
  const offX = (shownW - view.width) / 2;
  const offY = (shownH - view.height) / 2;
  const mx = outline.width * margin;
  const my = outline.height * margin;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const x0 = clamp((outline.x - mx + offX) / shownW);
  const y0 = clamp((outline.y - my + offY) / shownH);
  const x1 = clamp((outline.x + outline.width + mx + offX) / shownW);
  const y1 = clamp((outline.y + outline.height + my + offY) / shownH);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
