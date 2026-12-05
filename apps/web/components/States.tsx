"use client";


export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="state" role="status">
      <div className="radar-spinner" aria-hidden />
      <span>{label}…</span>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: Error | string; onRetry?: () => void }) {
  const message = typeof error === "string" ? error : error.message;
  const offline = message.includes("reach the Player Radar server");
  return (
    <div className="state error">
      <strong>{offline ? "Player Radar is unavailable" : "Something went wrong"}</strong>
      <p>{offline ? "We couldn't load this right now. Please try again in a moment." : message}</p>
      {onRetry && (
        <button className="btn" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="state empty">
      <strong>{title}</strong>
      {children}
    </div>
  );
}

export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="grid">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card skeleton" />
      ))}
    </div>
  );
}
