import { supabase } from "../supabaseClient";
import {
  BAR_RAISE_CM,
  POOL_AUTO_MAX_PLAYERS,
  ROUND_TYPES,
  SECONDS_BY_DIFFICULTY,
  difficultyForHeight,
  difficultyForRound,
  type Difficulty,
  type RoundType,
} from "../constants";
import type { OpenPool, Player, Pool, Session } from "../types";

/**
 * Add a player to a pool with their opening height.
 *
 * If the database hasn't had migration 0004 applied yet (no
 * opening_height_cm column), retry without it so joining never breaks.
 * The height is still kept on the local session, so this player's own
 * screens work; other players just won't see it in the standings.
 */
async function insertPlayer(poolId: string, displayName: string, openingCm: number) {
  const first = await supabase
    .from("players")
    .insert({ pool_id: poolId, display_name: displayName, opening_height_cm: openingCm })
    .select()
    .single();

  const missingColumn =
    first.error &&
    (first.error.code === "PGRST204" ||
      first.error.code === "42703" ||
      /opening_height_cm/.test(first.error.message ?? ""));

  const result = missingColumn
    ? await supabase
        .from("players")
        .insert({ pool_id: poolId, display_name: displayName })
        .select()
        .single()
    : first;

  if (result.data) {
    result.data = { ...result.data, opening_height_cm: openingCm };
  }
  return result;
}

function randomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no O/0/I/1 confusion
  let out = "";
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export async function createPool(
  displayName: string,
  maxPlayers: number,
  openingCm: number,
  roundType: RoundType
): Promise<Session> {
  const { data: pool, error: poolErr } = await supabase
    .from("pools")
    .insert({
      code: randomCode(), // still required by the database; players never see or type it
      name: "Pole Vault Trivia",
      max_players: maxPlayers,
      round_type: roundType,
      total_rounds: ROUND_TYPES[roundType].questions,
    })
    .select()
    .single();
  if (poolErr || !pool) throw poolErr ?? new Error("Could not create pool");

  const { data: player, error: playerErr } = await insertPlayer(pool.id, displayName, openingCm);
  if (playerErr || !player) throw playerErr ?? new Error("Could not join pool");

  return { pool: pool as Pool, player: player as Player };
}

export async function joinPoolById(
  poolId: string,
  displayName: string,
  openingCm: number
): Promise<Session> {
  const { data: pool, error: poolErr } = await supabase
    .from("pools")
    .select("*")
    .eq("id", poolId)
    .single();
  if (poolErr || !pool) throw new Error("That pool isn't available anymore.");
  if (pool.status !== "waiting") throw new Error("That pool has already started.");

  const { count } = await supabase
    .from("players")
    .select("id", { count: "exact", head: true })
    .eq("pool_id", pool.id);
  if ((count ?? 0) >= pool.max_players) throw new Error("That pool just filled up.");

  const { data: player, error: playerErr } = await insertPlayer(pool.id, displayName, openingCm);
  if (playerErr || !player) {
    throw new Error(
      playerErr?.message.includes("unique")
        ? "That name is already taken in this pool."
        : "Could not join pool -- it may have just filled up."
    );
  }

  return { pool: pool as Pool, player: player as Player };
}

const RECENT_KEY = "bar-exam-recent-questions";
const RECENT_MAX = 180;

function loadRecentQuestionIds(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function rememberQuestionId(id: string) {
  try {
    const next = [...loadRecentQuestionIds().filter((x) => x !== id), id].slice(-RECENT_MAX);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* private mode: skip */
  }
}

function pick<T extends { difficulty: string }>(list: T[], want: string): T[] | null {
  const at = list.filter((q) => q.difficulty === want);
  return at.length ? at : null;
}

/** Pick an unused question at the right difficulty for this round. */
/**
 * The bar height the next question should match: each player's opening height
 * plus 15 cm per right answer so far. Solo uses that one player; in pool play
 * (everyone gets the same question) it is the average across the pool.
 */
async function currentBarCm(poolId: string): Promise<number | null> {
  const [{ data: ps }, { data: lb }] = await Promise.all([
    supabase.from("players").select("id, opening_height_cm").eq("pool_id", poolId),
    supabase.from("leaderboard").select("player_id, correct_answers").eq("pool_id", poolId),
  ]);
  if (!ps || ps.length === 0) return null;
  const clears = new Map((lb ?? []).map((r) => [r.player_id as string, Number(r.correct_answers)]));
  const bars = ps.map(
    (p) => (p.opening_height_cm ?? 240) + (clears.get(p.id as string) ?? 0) * BAR_RAISE_CM
  );
  return bars.reduce((a, b) => a + b, 0) / bars.length;
}

export async function pickNextQuestion(
  want: Difficulty,
  excludeIds: string[] = []
): Promise<{ id: string; difficulty: Difficulty }> {
  const { data, error } = await supabase.from("questions_public").select("id, difficulty");
  if (error || !data || data.length === 0) throw new Error("No questions available.");
  // Never repeat inside a game. Across games on this device, prefer questions
  // not seen recently; if a level runs short, fall back step by step (never run dry).
  const recent = new Set(loadRecentQuestionIds());
  const unused = data.filter((q) => !excludeIds.includes(q.id));
  const fresh = unused.filter((q) => !recent.has(q.id));
  const pool =
    pick(fresh, want) ?? pick(unused, want) ?? (fresh.length ? fresh : null) ?? (unused.length ? unused : data);
  const q = pool[Math.floor(Math.random() * pool.length)];
  rememberQuestionId(q.id);
  const difficulty = (["easy", "medium", "hard"].includes(q.difficulty) ? q.difficulty : want) as Difficulty;
  return { id: q.id, difficulty };
}

/**
 * Start a round: pick the question and set its clock (15 s). If another
 * device already created this round, that's fine: the unique
 * (pool_id, round_number) rule keeps just one.
 */
export async function createRound(
  poolId: string,
  roundNumber: number,
  totalRounds: number,
  excludeIds: string[] = []
) {
  const bar = await currentBarCm(poolId);
  const want = bar === null ? difficultyForRound(roundNumber, totalRounds) : difficultyForHeight(bar);
  const q = await pickNextQuestion(want, excludeIds);
  const endsAt = new Date(Date.now() + SECONDS_BY_DIFFICULTY[q.difficulty] * 1000).toISOString();
  await supabase.from("rounds").insert({
    pool_id: poolId,
    question_id: q.id,
    round_number: roundNumber,
    ends_at: endsAt,
  });
}

/** Solo practice: a pool sized for one player that starts itself immediately. */
export async function createSoloSession(
  displayName: string,
  openingCm: number,
  roundType: RoundType
): Promise<Session> {
  const session = await createPool(displayName, 1, openingCm, roundType);
  await createRound(session.pool.id, 1, session.pool.total_rounds);
  await supabase.from("pools").update({ status: "active" }).eq("id", session.pool.id);

  return session;
}

/**
 * Pool play without codes: join the fullest waiting pool of the same round
 * length, or open a new one. Two people who tap at the exact same moment can
 * each open their own pool; the lobby screen sorts that out (see
 * findOlderPool) so they end up together.
 */
export async function quickMatch(
  displayName: string,
  openingCm: number,
  roundType: RoundType
): Promise<Session> {
  const { data } = await supabase.from("open_pools").select("*").eq("round_type", roundType);
  const candidates = ((data ?? []) as OpenPool[]).sort(
    (a, b) => b.player_count - a.player_count || a.created_at.localeCompare(b.created_at)
  );
  for (const c of candidates) {
    try {
      return await joinPoolById(c.id, displayName, openingCm);
    } catch {
      /* full, started, or that name is taken there: try the next one */
    }
  }
  return createPool(displayName, POOL_AUTO_MAX_PLAYERS, openingCm, roundType);
}

/** If I'm alone in my own pool, is there an older waiting pool of the same kind I should be in instead? */
export async function findOlderPool(mine: Pool): Promise<OpenPool | null> {
  const { data } = await supabase.from("open_pools").select("*").eq("round_type", mine.round_type);
  const older = ((data ?? []) as OpenPool[])
    .filter((p) => p.id !== mine.id)
    .filter((p) => p.created_at < mine.created_at || (p.created_at === mine.created_at && p.id < mine.id))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  return older[0] ?? null;
}

/** Tell the database I'm still in the lobby (it drops people who go quiet). */
export async function pingLobby(poolId: string, playerId: string) {
  await supabase.rpc("lobby_ping", { p_pool_id: poolId, p_player_id: playerId });
}

/** Back out of a lobby (the database refuses once the game has started). */
export async function leaveLobby(poolId: string, playerId: string) {
  await supabase.rpc("leave_lobby", { p_pool_id: poolId, p_player_id: playerId });
}
