import { WORDMARK_BOX, WORDMARK_STROKES } from "@player-radar/shared";

const PAD = 40;
const TOTAL_LEN = WORDMARK_STROKES.reduce((sum, l) => sum + l.len, 0);

/**
 * "StatLine" signed with a pen: each letter's single stroke is drawn in writing order, at an even
 * pace (a letter's share of `write` follows its stroke length). Tilted 30 degrees up to the right
 * (CSS: .written-mark). Without `cycle` it signs once and stays; with `cycle` (seconds) it signs,
 * holds, fades and signs again, for the loader. `write` is how long the whole signature takes.
 */
export function WrittenWordmark({ height = 64, write = 1.8, cycle }: { height?: number; write?: number; cycle?: number }) {
  const vb = { x: WORDMARK_BOX.x - PAD, y: WORDMARK_BOX.y - PAD, w: WORDMARK_BOX.w + PAD * 2, h: WORDMARK_BOX.h + PAD * 2 };
  const total = cycle ?? write;
  const at = (s: number) => +Math.min(1, Math.max(0, s / total)).toFixed(4);
  const timing = cycle ? { repeatCount: "indefinite" as const } : { fill: "freeze" as const };
  let done = 0;
  return (
    <svg
      className="written-mark"
      height={height}
      width={(height * vb.w) / vb.h}
      viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
      role="img"
      aria-label="StatLine"
    >
      <g className="written-ink">
        {cycle && (
          <animate attributeName="opacity" values="1;1;0;0" keyTimes={`0;${at(cycle - 0.45)};${at(cycle - 0.15)};1`} dur={`${total}s`} {...timing} />
        )}
        {WORDMARK_STROKES.map((l, i) => {
          const start = (done / TOTAL_LEN) * write;
          done += l.len;
          const end = (done / TOTAL_LEN) * write;
          return (
            <path key={i} d={l.d} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1}>
              <animate
                attributeName="stroke-dashoffset"
                values="1;1;0;0"
                keyTimes={`0;${at(start)};${at(end)};1`}
                dur={`${total}s`}
                {...timing}
              />
            </path>
          );
        })}
      </g>
    </svg>
  );
}
