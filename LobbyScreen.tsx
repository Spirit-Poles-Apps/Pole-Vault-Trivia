import { useEffect, useRef, useState } from "react";
import {
  POOL_FULL_COUNTDOWN_S,
  POOL_MIN_TO_START,
  POOL_START_COUNTDOWN_S,
  ROUND_TYPES,
} from "../constants";
import { fmtHeight } from "../lib/height";
import { findOlderPool, joinPoolById, leaveLobby, pingLobby } from "../lib/poolActions";
import { Frame } from "../components/Frame";
import type { Player, Pool, Session } from "../types";

interface LobbyScreenProps {
  pool: Pool;
  players: Player[];
  me: Player;
  isHost: boolean;
  onStart: () => Promise<void>;
  onLeave: () => void;
  /** I was alone and found an older waiting pool: move there. */
  onMerge: (session: Session) => void;
}

/**
 * The waiting room. There's no code to share and nobody presses Start:
 * once two or more vaulters are in, a countdown runs and the pool starts
 * itself. Every new arrival restarts the countdown, so a group that's still
 * trickling in isn't left behind. A full pool starts almost immediately.
 */
export function LobbyScreen({ pool, players, me, isHost, onStart, onLeave, onMerge }: LobbyScreenProps) {
  const n = players.length;
  const full = n >= pool.max_players;
  const [now, setNow] = useState(() => Date.now());
  const [countFrom, setCountFrom] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const lastTry = useRef(0);

  // Say "still here" every few seconds (the database drops anyone who goes quiet).
  useEffect(() => {
    pingLobby(pool.id, me.id);
    const id = setInterval(() => pingLobby(pool.id, me.id), 5000);
    return () => clearInterval(id);
  }, [pool.id, me.id]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  // Restart the countdown whenever the head-count changes.
  useEffect(() => {
    setCountFrom(n >= POOL_MIN_TO_START ? Date.now() : null);
  }, [n]);

  // Alone in my own pool while an older pool is waiting? Two people who tapped
  // at the same instant each opened one. The younger moves to the older.
  useEffect(() => {
    if (n !== 1) return;
    let alive = true;
    const look = async () => {
      const older = await findOlderPool(pool).catch(() => null);
      if (!older || !alive) return;
      try {
        const session = await joinPoolById(older.id, me.display_name, me.opening_height_cm ?? 240);
        if (!alive) return;
        await leaveLobby(pool.id, me.id).catch(() => {});
        onMerge(session);
      } catch {
        /* couldn't join (full / name taken): stay put */
      }
    };
    const id = setInterval(look, 4000);
    return () => {
      alive = false;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, pool.id]);

  const windowS = full ? POOL_FULL_COUNTDOWN_S : POOL_START_COUNTDOWN_S;
  const secondsLeft =
    countFrom === null ? null : Math.max(0, Math.ceil((countFrom + windowS * 1000 - now) / 1000));

  // The pool's first player's device starts the game when the countdown ends.
  // (If that player drops out, the next one becomes first and takes over.)
  useEffect(() => {
    if (!isHost || secondsLeft !== 0 || starting) return;
    if (Date.now() - lastTry.current < 2000) return; // don't hammer on errors
    lastTry.current = Date.now();
    setStarting(true);
    onStart()
      .catch(() => {})
      .finally(() => setStarting(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, secondsLeft, starting, now]);

  return (
    <Frame
      onHome={onLeave}
      homeLabel="Back"
      right={
        <>
          {ROUND_TYPES[pool.round_type]?.short ?? "Speed"} · <b>{n}/{pool.max_players}</b> in
        </>
      }
      ticker
    >
      <div>
        <p className="kicker">Waiting for the flight</p>
        <h1 className="title title-l" style={{ marginTop: 8 }}>
          On the
          <br />
          <span className="outline">Runway</span>
        </h1>
      </div>

      <div className="board" aria-live="polite">
        <span className="board-l">
          {secondsLeft === null ? (
            <>
              Waiting
              <br />
              for 2nd
            </>
          ) : (
            <>
              Starts
              <br />
              in
            </>
          )}
        </span>
        <span className="board-r">{secondsLeft === null ? "—" : `${secondsLeft}s`}</span>
      </div>
      <p className="dim" style={{ fontSize: 13, marginTop: -6 }}>
        {secondsLeft === null
          ? "You're in. The game starts on its own as soon as one more vaulter joins."
          : full
          ? "The pool is full. Here we go."
          : "More vaulters can still join. Each new arrival restarts the clock."}
      </p>

      <div className="list">
        {players.map((p) => (
          <div key={p.id} className="list-row">
            <span>
              {p.display_name}
              {p.id === me.id && <span className="tag">You</span>}
            </span>
            <span className="meta">
              {p.opening_height_cm ? `opens ${fmtHeight(p.opening_height_cm)} m` : ""}
            </span>
          </div>
        ))}
      </div>

      <p className="status-line" style={{ marginTop: "auto" }}>
        {starting ? "Starting…" : "Press Back any time before the game starts to leave."}
      </p>
    </Frame>
  );
}
