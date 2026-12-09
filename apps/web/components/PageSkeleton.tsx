/** Which page is loading: the placeholders follow that page's real layout. */
export type SkeletonShape = "game" | "player" | "list" | "blocks";

// Heights are the real elements' heights on the site, so nothing jumps when the page fills in.
const Bone = ({ w = "100%", h = 12, r = 6, style }: { w?: number | string; h?: number; r?: number; style?: React.CSSProperties }) => (
  <i className="sk-bone" style={{ width: w, height: h, borderRadius: r, ...style }} />
);
const Dot = ({ size }: { size: number }) => <Bone w={size} h={size} r={size / 2} style={{ flex: "none" }} />;

function GameSkeleton() {
  return (
    <>
      <Bone w={56} h={19} />
      <div className="sk-card" style={{ height: 270, justifyContent: "space-between" }}>
        <div className="sk-row" style={{ justifyContent: "space-between" }}>
          <Dot size={64} />
          <Bone w={80} h={48} r={8} />
          <div className="sk-col" style={{ alignItems: "center" }}>
            <Bone w={110} h={14} />
            <Bone w={50} h={10} />
          </div>
          <Bone w={80} h={48} r={8} />
          <Dot size={64} />
        </div>
        <div className="sk-col" style={{ padding: "0 18%" }}>
          <Bone h={10} />
          <Bone h={14} />
          <Bone h={14} />
        </div>
        <div className="sk-row" style={{ justifyContent: "center" }}>
          <Bone w={90} h={26} r={8} />
          <Bone w={170} h={26} r={8} />
          <Bone w={190} h={26} r={8} />
        </div>
      </div>
      <div className="sk-card" style={{ height: 642 }}>
        <div className="sk-row" style={{ justifyContent: "space-between" }}>
          <Bone w={150} h={18} />
          <Bone w={180} h={34} r={12} />
        </div>
        <Bone h={430} r={4} />
        <Bone w="45%" h={12} />
        <Bone w="40%" h={12} />
      </div>
      <div className="sk-card" style={{ height: 63, justifyContent: "center" }}>
        <Bone w={170} h={16} />
      </div>
      <div className="sk-card" style={{ height: 63, justifyContent: "center" }}>
        <Bone w={130} h={16} />
      </div>
    </>
  );
}

function PlayerSkeleton() {
  return (
    <>
      <div className="sk-card" style={{ height: 211, justifyContent: "center" }}>
        <div className="sk-row" style={{ gap: 22 }}>
          <Dot size={128} />
          <div className="sk-col" style={{ flex: 1 }}>
            <Bone w="40%" h={12} />
            <Bone w="55%" h={28} />
            <Bone w={70} h={12} />
            <div className="sk-row">
              <Bone w={100} h={38} r={10} />
              <Bone w={130} h={38} r={10} />
            </div>
          </div>
        </div>
      </div>
      <div className="sk-card" style={{ height: 176 }}>
        <Bone w={240} h={14} />
        <div className="sk-row" style={{ flex: 1 }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="sk-tile">
              <Bone w={56} h={24} />
              <Bone w={34} h={10} />
            </div>
          ))}
        </div>
      </div>
      <div className="sk-split" style={{ height: 470 }}>
        <div className="sk-card" style={{ alignItems: "center" }}>
          <Bone w="60%" h={14} style={{ alignSelf: "flex-start" }} />
          <Dot size={300} />
        </div>
        <div className="sk-card">
          <Bone w="40%" h={14} />
          <Bone h={56} r={10} />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="sk-row" style={{ justifyContent: "space-between" }}>
              <Bone w="30%" h={12} />
              <Bone w="35%" h={12} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function ListSkeleton() {
  return (
    <>
      <div className="sk-row">
        {[64, 64, 72, 80, 72].map((w, i) => (
          <Bone key={i} w={w} h={34} r={17} />
        ))}
      </div>
      <div className="sk-card" style={{ gap: 0, paddingTop: 4, paddingBottom: 4 }}>
        {Array.from({ length: 10 }, (_, i) => (
          <div key={i} className="sk-row" style={{ padding: "11px 0" }}>
            <Bone w={20} h={12} />
            <Dot size={40} />
            <div className="sk-col" style={{ flex: 1 }}>
              <Bone w="45%" h={12} />
              <Bone w="25%" h={9} />
            </div>
            <Bone w={48} h={16} />
          </div>
        ))}
      </div>
    </>
  );
}

/** When the page's cards vary (Player Watch, Games, Tracker): plain full-width blocks down the page. */
function BlocksSkeleton() {
  return (
    <>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="sk-card sk-block" />
      ))}
    </>
  );
}

/** Faint, see-through placeholders in the loading page's own layout, pulsing gently. */
export function PageSkeleton({ shape }: { shape: SkeletonShape }) {
  return (
    <div className="page-skeleton" aria-hidden>
      {shape === "game" ? <GameSkeleton /> : shape === "player" ? <PlayerSkeleton /> : shape === "blocks" ? <BlocksSkeleton /> : <ListSkeleton />}
    </div>
  );
}
