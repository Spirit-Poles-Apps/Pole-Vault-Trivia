import type { ReactNode } from "react";

interface FrameProps {
  /** Left side of the broadcast bug, e.g. "Live" or "Final". */
  badge?: string;
  /** Stop the blinking dot (for finished games). */
  still?: boolean;
  /** Right side of the bug. */
  right?: ReactNode;
  ticker?: boolean;
  /** Shows a "Home" button in the top bar that returns to the start screen. */
  onHome?: () => void;
  /** Text on that button (default "Home"). */
  homeLabel?: string;
  children: ReactNode;
}

const TICKER_ITEMS = [
  "UCS Spirit Vaulting Poles",
  "40 Years of Excellence",
  "1 Pole - Every Record - Since 1987",
  "National Pole Vault Summit",
  "Fly High",
];

/** Shared screen chrome: broadcast bug on top, optional fact ticker below. */
export function Frame({ badge = "Live", still, right, ticker, onHome, homeLabel = "Home", children }: FrameProps) {
  return (
    <div className="app">
      <header className="bug">
        <span className="bug-left">
          {onHome && (
            <button type="button" className="home-btn" onClick={onHome} aria-label="Back to home screen">
              ← {homeLabel}
            </button>
          )}
          <span className={still ? "live still" : "live"}>{badge}</span>
        </span>
        <span>{right}</span>
      </header>
      <main className="app-body">{children}</main>
      {ticker && (
        <div className="ticker" aria-hidden="true">
          <span>
            {TICKER_ITEMS.map((t, i) => (
              <span key={t}>
                {i > 0 && <i>/</i>}
                {t}
              </span>
            ))}
          </span>
        </div>
      )}
    </div>
  );
}
