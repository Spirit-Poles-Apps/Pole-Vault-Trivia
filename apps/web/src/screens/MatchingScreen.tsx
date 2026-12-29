import { useEffect, useState } from "react";
import { Frame } from "../components/Frame";
import { ROUND_TYPES, type RoundType } from "../constants";
import { fmtHeight } from "../lib/height";
import { leaveLobby, quickMatch } from "../lib/poolActions";
import type { Session } from "../types";

interface MatchingScreenProps {
  displayName: string;
  openingCm: number;
  roundType: RoundType;
  onEntered: (session: Session) => void;
  onCancel: () => void;
}

/** "Pool play" lands here: find a waiting pool (or open one), then go to the lobby. */
export function MatchingScreen({ displayName, openingCm, roundType, onEntered, onCancel }: MatchingScreenProps) {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    quickMatch(displayName, openingCm, roundType)
      .then(async (session) => {
        if (cancelled) {
          // They backed out while we were joining: undo it so nobody waits for a ghost.
          await leaveLobby(session.pool.id, session.player.id).catch(() => {});
          return;
        }
        onEntered(session);
      })
      .catch((e: any) => {
        if (!cancelled) setError(e?.message ?? "Could not find a pool. Check your connection and try again.");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Frame
      onHome={onCancel}
      homeLabel="Back"
      right={
        <>
          <b>{displayName}</b> · opens {fmtHeight(openingCm)}
        </>
      }
    >
      <div>
        <p className="kicker">{ROUND_TYPES[roundType].label}</p>
        <h1 className="title title-l" style={{ marginTop: 8 }}>
          Finding
          <br />
          <span className="outline">Vaulters</span>
        </h1>
      </div>
      {error ? (
        <>
          <p className="error-text">{error}</p>
          <button className="btn btn-ghost btn-block" onClick={onCancel}>
            Back to home
          </button>
        </>
      ) : (
        <p className="status-line">Looking for a pool that's waiting for you…</p>
      )}
    </Frame>
  );
}
