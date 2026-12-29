import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../supabaseClient";
import { Frame } from "../components/Frame";
import { useLeaderboard } from "../hooks/useLeaderboard";
import { ROUND_TYPE_ORDER, ROUND_TYPES, type RoundType } from "../constants";
import type { BoardData } from "../types";
import { useBodyTheme } from "../lib/useBodyTheme";

interface AllTimeBoardScreenProps {
  /** Which round length to show first. */
  roundType: RoundType;
  /** Set right after a solo game: its score is recorded and its rank shown. */
  finished?: { poolId: string; playerId: string };
  /** Browsing from the home screen. */
  onBack?: () => void;
  /** After a game. */
  onPlayAgain?: () => void;
}

const num = (n: number | undefined) => (n ?? 0).toLocaleString();

function openingDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "long", timeStyle: "short" });
}

export function AllTimeBoardScreen({ roundType, finished, onBack, onPlayAgain }: AllTimeBoardScreenProps) {
  useBodyTheme("bg-finish");
  const [tab, setTab] = useState<RoundType>(roundType);
  const [data, setData] = useState<BoardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const recorded = useRef(false);

  // The player's own score from the live game data (works even before the board opens).
  const { rows } = useLeaderboard(finished?.poolId);
  const mine = rows.find((r) => r.player_id === finished?.playerId);

  const load = useCallback(
    async (type: RoundType) => {
      setLoading(true);
      setFailed(false);
      try {
        // Counting a game is safe to repeat: the database only ever counts it once.
        if (finished && !recorded.current) {
          const rec = await supabase.rpc("record_solo_score", {
            p_pool_id: finished.poolId,
            p_player_id: finished.playerId,
          });
          if (rec.error) throw rec.error;
          recorded.current = true;
        }
        const { data: board, error } = await supabase.rpc("alltime_board", {
          p_round_type: type,
          p_pool_id: finished?.poolId ?? null,
          p_limit: 10,
        });
        if (error) throw error;
        setData(board as BoardData);
      } catch {
        setFailed(true);
      } finally {
        setLoading(false);
      }
    },
    [finished?.poolId, finished?.playerId]
  );

  useEffect(() => {
    load(tab);
  }, [tab, load]);

  const total = ROUND_TYPES[tab].questions;
  const me = data?.me ?? null;
  const top = data?.top ?? [];
  const meInTop = top.some((e) => e.me);
  const percent = me ? Math.max(1, Math.ceil((me.rank / Math.max(me.ranked, 1)) * 100)) : null;

  return (
    <Frame
      onHome={onBack ?? onPlayAgain}
      badge="All-time"
      still
      right={<>{finished ? "Solo" : "Best scores"}</>}
    >
      <h1 className="title title-l">
        All-time
        <br />
        <span className="outline">Board</span>
      </h1>

      <div className="presets three" role="tablist" aria-label="Round length">
        {ROUND_TYPE_ORDER.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {ROUND_TYPES[t].short}
            <b>{ROUND_TYPES[t].questions} questions</b>
          </button>
        ))}
      </div>

      {/* Your result: always shown after a game, even before the board opens */}
      {finished && mine && tab === roundType && (
        <div className="rank-card">
          {data?.live && me ? (
            <>
              <p className="label">Your rank · {ROUND_TYPES[tab].label}</p>
              <p className="rank-big">
                #{me.rank}
                <small> of {num(me.ranked)}</small>
              </p>
              <p className="rank-sub">
                <b>{num(me.score)}</b> pts · {me.correct} of {me.total_rounds} clears · top {percent}%
              </p>
            </>
          ) : (
            <>
              <p className="label">Your score · {ROUND_TYPES[tab].label}</p>
              <p className="rank-big">
                {num(Number(mine.total_points))}
                <small> pts</small>
              </p>
              <p className="rank-sub">
                {Number(mine.correct_answers)} of {total} clears
              </p>
            </>
          )}
        </div>
      )}

      {loading && !data && <p className="status-line">Loading the board…</p>}

      {failed && (
        <div style={{ display: "grid", gap: 10 }}>
          <p className="error-text">Couldn't load the board. Check your connection.</p>
          <button className="btn btn-ghost btn-block" onClick={() => load(tab)}>
            Try again
          </button>
        </div>
      )}

      {data && !data.live && (
        <div className="rank-card">
          <p className="label">Opens soon</p>
          <p className="rank-sub" style={{ marginTop: 6 }}>
            The all-time board opens <b>{openingDate(data.launch_at)}</b>. Solo scores from then on are ranked
            here, one board for each round length.
          </p>
        </div>
      )}

      {data && data.live && (
        <>
          <div className="stat-row">
            <div className="stat">
              <b>{num(data.rounds_played)}</b>
              <span>{ROUND_TYPES[tab].short} rounds played</span>
            </div>
            <div className="stat">
              <b>{num(data.top_score)}</b>
              <span>High score</span>
            </div>
            <div className="stat">
              <b>{num(data.average_score)}</b>
              <span>Average</span>
            </div>
          </div>
          <p className="rule-note">
            <b>{num(data.rounds_played_all)}</b> solo rounds played across all three lengths.
          </p>

          {top.length === 0 ? (
            <p className="dim" style={{ fontSize: 14 }}>
              No {ROUND_TYPES[tab].short.toLowerCase()} scores yet. Finish a solo {ROUND_TYPES[tab].short.toLowerCase()}{" "}
              round to take the #1 spot.
            </p>
          ) : (
            <div className="standings" aria-label={`Top scores, ${ROUND_TYPES[tab].label}`}>
              {top.map((e) => (
                <div key={e.rank} className={e.me ? "st-row me" : "st-row"}>
                  <i>{e.rank}</i>
                  <span className="nm">{e.name}</span>
                  <span className="run">
                    {e.correct}/{total}
                  </span>
                  <span className="pts">{num(e.score)}</span>
                </div>
              ))}
              {me && !meInTop && (
                <>
                  <div className="st-row gap" aria-hidden="true">
                    <i />
                    <span className="nm">· · ·</span>
                    <span />
                    <span />
                  </div>
                  <div className="st-row me">
                    <i>{me.rank}</i>
                    <span className="nm">{me.name}</span>
                    <span className="run">
                      {me.correct}/{total}
                    </span>
                    <span className="pts">{num(me.score)}</span>
                  </div>
                </>
              )}
            </div>
          )}

          {finished && tab === roundType && !me && !loading && (
            <p className="rule-note">
              Your score isn't on the board. It counts once a full solo round finishes.
            </p>
          )}
        </>
      )}

      {onPlayAgain && (
        <button className="btn btn-primary btn-block" style={{ marginTop: "auto" }} onClick={onPlayAgain}>
          Continue
        </button>
      )}
      {onBack && !onPlayAgain && (
        <button className="btn-link" style={{ marginTop: "auto" }} onClick={onBack}>
          ← Back
        </button>
      )}
    </Frame>
  );
}
