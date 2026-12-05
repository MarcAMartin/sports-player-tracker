import { ImageResponse } from "next/og";

// The preview card shown when a link to the site is shared (iMessage, Slack, X, Facebook, LinkedIn…).
export const alt = "My StatLine - Modern Sports Player Tracker";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const BG = "#070B12";
const ACCENT = "#2BF5A6";
const BLUE = "#5B8CFF";
const TEXT = "#EAF0FA";
const MUTED = "#8B98AE";

const LEAGUES = ["NBA", "WNBA", "NFL", "MLB", "NHL", "NCAA", "Soccer"];

/** The StatLine radar logo (same drawing as app/icon.svg), scaled up. */
function Logo({ size: s }: { size: number }) {
  return (
    <svg width={s} height={s} viewBox="0 0 64 64">
      <rect width="64" height="64" rx="14" fill={BG} />
      <circle cx="32" cy="32" r="22" fill="none" stroke={ACCENT} strokeWidth="3" />
      <circle cx="32" cy="32" r="12" fill="none" stroke={ACCENT} strokeOpacity="0.45" strokeWidth="2" />
      <path d="M32 32 L32 10 A22 22 0 0 1 51 21 Z" fill={ACCENT} fillOpacity="0.55" />
      <circle cx="42" cy="24" r="3.5" fill={ACCENT} />
    </svg>
  );
}

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: `radial-gradient(900px 500px at 85% 0%, rgba(91,140,255,0.22), transparent 60%), radial-gradient(800px 500px at 0% 100%, rgba(43,245,166,0.16), transparent 60%), ${BG}`,
          color: TEXT,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div style={{ display: "flex", borderRadius: 28, border: `2px solid rgba(43,245,166,0.35)` }}>
            <Logo size={112} />
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 64, fontWeight: 800, letterSpacing: -2, lineHeight: 1 }}>My StatLine</div>
            <div style={{ fontSize: 30, color: ACCENT, fontWeight: 600, marginTop: 8 }}>Modern Sports Player Tracker</div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 76, fontWeight: 800, letterSpacing: -3, lineHeight: 1.02, display: "flex", flexWrap: "wrap" }}>
            <span>Your players.&nbsp;</span>
            <span style={{ color: ACCENT }}>Every stat.&nbsp;</span>
            <span style={{ color: BLUE }}>One feed.</span>
          </div>
          <div style={{ fontSize: 30, color: MUTED, lineHeight: 1.35, maxWidth: 980 }}>
            Live scores, game logs, next games and season-vs-career radar charts for the athletes you follow.
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 12 }}>
            {LEAGUES.map((l) => (
              <div
                key={l}
                style={{ display: "flex", padding: "8px 18px", borderRadius: 999, border: "1px solid #22304A", background: "#0F1622", fontSize: 22, fontWeight: 700, color: TEXT }}
              >
                {l}
              </div>
            ))}
          </div>
          <div style={{ fontSize: 26, color: MUTED, fontWeight: 600 }}>mystatline.com</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
