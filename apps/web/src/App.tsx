import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";
import { usePoolState } from "./hooks/usePoolState";
import { LandingScreen } from "./screens/LandingScreen";
import { MatchingScreen } from "./screens/MatchingScreen";
import { AllTimeBoardScreen } from "./screens/AllTimeBoardScreen";
import { LobbyScreen } from "./screens/LobbyScreen";
import { QuestionScreen } from "./screens/QuestionScreen";
import { LeaderboardScreen } from "./screens/LeaderboardScreen";
import { ThanksScreen } from "./screens/ThanksScreen";
import { MerchScreen } from "./screens/MerchScreen";
import { createRound, createSoloSession, leaveLobby as leaveLobbyRpc } from "./lib/poolActions";
import { DEFAULT_ROUND_TYPE, SESSION_STORAGE_KEY, type RoundType } from "./constants";
import type { Session } from "./types";

type Stage =
  | { kind: "landing" }
  | { kind: "matching"; name: string; openingCm: number; roundType: RoundType }
  | { kind: "board"; roundType: RoundType }
  | { kind: "in-session"; session: Session };

export default function App() {
  const [stage, setStage] = useState<Stage>({ kind: "landing" });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A saved in-progress pool game survives a refresh; solo games and the
  // browse screen are transient and always start fresh.
  useEffect(() => {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      try {
        setStage({ kind: "in-session", session: JSON.parse(raw) });
      } catch {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    }
    setLoaded(true);
  }, []);

  function enterSession(session: Session) {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    setStage({ kind: "in-session", session });
  }

  function handleLeave() {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    setStage({ kind: "landing" });
  }

  async function handleChoose(name: string, mode: "solo" | "pool", openingCm: number, roundType: RoundType) {
    setError(null);
    if (mode === "pool") {
      setStage({ kind: "matching", name, openingCm, roundType });
      return;
    }
    try {
      enterSession(await createSoloSession(name, openingCm, roundType));
    } catch (e: any) {
      setError(e.message ?? "Could not start a solo game.");
    }
  }

  if (!loaded) return null;

  if (stage.kind === "landing") {
    return (
      <LandingScreen
        onChoose={handleChoose}
        onOpenBoard={(roundType) => setStage({ kind: "board", roundType })}
        error={error}
      />
    );
  }

  if (stage.kind === "matching") {
    return (
      <MatchingScreen
        displayName={stage.name}
        openingCm={stage.openingCm}
        roundType={stage.roundType}
        onEntered={enterSession}
        onCancel={() => setStage({ kind: "landing" })}
      />
    );
  }

  if (stage.kind === "board") {
    return <AllTimeBoardScreen roundType={stage.roundType} onBack={() => setStage({ kind: "landing" })} />;
  }

  // key: moving to a different pool (e.g. a new game) starts with fresh state
  return <GameShell key={stage.session.pool.id} session={stage.session} onLeave={handleLeave} onMerge={enterSession} />;
}

function GameShell({
  session,
  onLeave,
  onMerge,
}: {
  session: Session;
  onLeave: () => void;
  onMerge: (session: Session) => void;
}) {
  const { pool, players, rounds, currentRound, hostPlayerId, setPool, refetchRounds } =
    usePoolState(session.pool);
  const isHost = hostPlayerId === session.player.id;
  const isSolo = pool.max_players === 1;
  const totalRounds = pool.total_rounds ?? 8; // pools from before round lengths existed are 8-question games
  // After the results screen: thanks + social links, then the merch page, then home.
  const [outro, setOutro] = useState<"results" | "social" | "merch">("results");
  const askedQuestionIds = rounds.map((r) => r.question_id);

  async function startGame() {
    if (rounds.length === 0) {
      await createRound(pool.id, 1, totalRounds, askedQuestionIds);
      await refetchRounds();
    }
    const { data } = await supabase
      .from("pools")
      .update({ status: "active" })
      .eq("id", pool.id)
      .select()
      .single();
    if (data) setPool(data as typeof pool);
  }

  async function advanceRound() {
    if (!currentRound) return;
    await createRound(pool.id, currentRound.round_number + 1, totalRounds, askedQuestionIds);
    await refetchRounds();
  }

  async function finishGame() {
    const { data } = await supabase
      .from("pools")
      .update({ status: "finished" })
      .eq("id", pool.id)
      .select()
      .single();
    if (data) setPool(data as typeof pool);
  }

  // Our own opening height lives on the saved session; prefer it so this
  // player's screens work even if the database column isn't there yet.
  const me = {
    ...session.player,
    opening_height_cm:
      session.player.opening_height_cm ??
      players.find((p) => p.id === session.player.id)?.opening_height_cm,
  };
  const playersWithMe = players.map((p) => (p.id === me.id ? { ...p, opening_height_cm: me.opening_height_cm } : p));

  // Backing out of the lobby: take me off the list (the pool closes if it's empty).
  async function leaveLobby() {
    await leaveLobbyRpc(pool.id, me.id).catch(() => {});
    onLeave();
  }

  if (pool.status === "waiting") {
    return (
      <LobbyScreen
        pool={pool}
        players={playersWithMe}
        me={me}
        isHost={isHost}
        onStart={startGame}
        onLeave={leaveLobby}
        onMerge={onMerge}
      />
    );
  }

  if (pool.status === "active" && currentRound) {
    return (
      <QuestionScreen
        poolId={pool.id}
        round={currentRound}
        player={me}
        isHost={isHost}
        isSolo={isSolo}
        playerCount={players.length}
        totalRounds={totalRounds}
        onAdvance={advanceRound}
        onFinish={finishGame}
      />
    );
  }

  if (pool.status === "finished" && outro === "social") {
    return <ThanksScreen onNext={() => setOutro("merch")} />;
  }

  if (pool.status === "finished" && outro === "merch") {
    return <MerchScreen onDone={onLeave} />;
  }

  if (pool.status === "finished") {
    // Solo players land on the all-time board; pool players see who won.
    if (isSolo) {
      return (
        <AllTimeBoardScreen
          roundType={pool.round_type ?? DEFAULT_ROUND_TYPE}
          finished={{ poolId: pool.id, playerId: me.id }}
          onPlayAgain={() => setOutro("social")}
        />
      );
    }
    return (
      <LeaderboardScreen
        poolId={pool.id}
        players={playersWithMe}
        meId={me.id}
        totalRounds={totalRounds}
        onPlayAgain={() => setOutro("social")}
      />
    );
  }

  return (
    <div className="app" style={{ justifyContent: "center", alignItems: "center" }}>
      <p className="label">Setting the bar&hellip;</p>
    </div>
  );
}
