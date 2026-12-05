import type { InjuryReport } from "@player-radar/shared";

/** Short "Out · Right hand · Est. return Dec 13" line plus the latest note. ESPN return dates are date-only (UTC midnight). */
export function InjuryBanner({ injury, showNote = true }: { injury: InjuryReport; showNote?: boolean }) {
  const what = [injury.side, injury.type?.toLowerCase()].filter(Boolean).join(" ");
  const ret = injury.returnDate ? new Date(injury.returnDate) : null;
  const retText = ret && !Number.isNaN(ret.getTime()) ? `Est. return ${ret.toLocaleDateString([], { month: "short", day: "numeric", timeZone: "UTC" })}` : null;
  return (
    <div className={`injury-banner ${injury.severity}`} role="status">
      <div className="injury-head">
        <span className="injury-status">
          <span aria-hidden>{injury.severity === "out" ? "⛔" : "⚠️"}</span> {injury.status}
        </span>
        {[what && what.charAt(0).toUpperCase() + what.slice(1), retText].filter(Boolean).join(" · ")}
      </div>
      {showNote && injury.note && <p className="injury-note">{injury.note}</p>}
    </div>
  );
}
