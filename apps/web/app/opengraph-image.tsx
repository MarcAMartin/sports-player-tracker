import { ImageResponse } from "next/og";
import { Logo } from "@/components/Logo";

// The preview card shown when a link to the site is shared (iMessage, Slack, X, Facebook, LinkedIn…).
export const alt = "My StatLine - Modern Sports Player Tracker";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const BG = "#070B12";
const ACCENT = "#2BF5A6";
const BLUE = "#5B8CFF";
const TEXT = "#EAF0FA";
const MUTED = "#8B98AE";

/** Width of "Your players. Every stat." at 84px: the text column lines up with it. */
const HEADLINE_W = 860;

const LEAGUES = ["NBA", "WNBA", "NFL", "MLB", "NHL", "NCAA", "Soccer"];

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
          padding: "52px 72px",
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

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {/* Two lines; the first spans the same width as the text below (HEADLINE_W). */}
          <div style={{ fontSize: 84, fontWeight: 800, letterSpacing: -3, lineHeight: 1.0, display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex" }}>
              <span>Your players.&nbsp;</span>
              <span style={{ color: ACCENT }}>Every stat.</span>
            </div>
            <span style={{ color: BLUE }}>One feed.</span>
          </div>
          <div style={{ fontSize: 36, color: TEXT, fontWeight: 600, letterSpacing: -0.5 }}>For Card Collectors, Fantasy Owners and Sports Fans</div>
          <div style={{ fontSize: 25, color: MUTED, lineHeight: 1.35, maxWidth: HEADLINE_W }}>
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
          <div style={{ fontSize: 25, color: MUTED, fontWeight: 600 }}>mystatline.com</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
