// ---- Round lengths ----
// The player picks one before a game. The all-time board keeps a separate
// ranking for each. (The database only accepts exactly these three pairs.)
export type RoundType = "speed" | "regular" | "advanced";
export const ROUND_TYPES: Record<RoundType, { label: string; short: string; questions: number }> = {
  speed: { label: "Speed round", short: "Speed", questions: 8 },
  regular: { label: "Regular round", short: "Regular", questions: 15 },
  advanced: { label: "Advanced round", short: "Advanced", questions: 20 },
};
export const ROUND_TYPE_ORDER: RoundType[] = ["speed", "regular", "advanced"];
export const DEFAULT_ROUND_TYPE: RoundType = "speed";
export const ROUND_TYPE_STORAGE_KEY = "trivia_round_type";

// Time per question. All levels get 15 seconds; kept per level so it can be
// tuned later without touching the game code.
export type Difficulty = "easy" | "medium" | "hard";
export const SECONDS_BY_DIFFICULTY: Record<Difficulty, number> = { easy: 15, medium: 15, hard: 15 };

/**
 * Questions get harder as the bar goes up: the first half of a round is easy,
 * the last ~eighth is expert, and the middle is medium.
 *   Speed (8):     1-4 easy, 5-7 medium, 8 expert
 *   Regular (15):  1-8 easy, 9-13 medium, 14-15 expert
 *   Advanced (20): 1-10 easy, 11-17 medium, 18-20 expert
 */
export function difficultyForRound(roundNumber: number, totalRounds: number = 8): Difficulty {
  const easy = Math.round(totalRounds * 0.5);
  const hard = Math.max(1, Math.round(totalRounds * 0.125));
  if (roundNumber <= easy) return "easy";
  if (roundNumber > totalRounds - hard) return "hard";
  return "medium";
}

/**
 * Question level follows the bar height (not the question number):
 *   up to 2.50 m        all easy
 *   2.51 m to 4.50 m    random mix of easy and medium
 *   above 4.50 m        medium, with expert questions becoming steadily more
 *                       likely until they are certain at 5.40 m and up
 */
export const LEVEL_EASY_MAX_CM = 250;
export const LEVEL_MIX_MAX_CM = 450;
export const LEVEL_ALL_HARD_CM = 540;

export function difficultyForHeight(barCm: number, rand: number = Math.random()): Difficulty {
  if (barCm <= LEVEL_EASY_MAX_CM) return "easy";
  if (barCm <= LEVEL_MIX_MAX_CM) return rand < 0.5 ? "easy" : "medium";
  const hardChance = Math.min(1, (barCm - LEVEL_MIX_MAX_CM) / (LEVEL_ALL_HARD_CM - LEVEL_MIX_MAX_CM));
  return rand < hardChance ? "hard" : "medium";
}

/** Pause after a right answer before the next question. */
export const REVEAL_MS = 1400;
/** Longer pause after a miss or time-out, so players can read the correct answer. */
export const LEARN_MS = 3000;
export const SESSION_STORAGE_KEY = "trivia_session";

export const SOLO_MAX_PLAYERS = 1;

export const POOL_TIERS: { label: string; maxPlayers: number }[] = [
  { label: "Duel (2 players)", maxPlayers: 2 },
  { label: "Small group (3-4)", maxPlayers: 4 },
  { label: "Large group (5-6)", maxPlayers: 6 },
];

// ---- Automatic pool pairing (no codes) ----
// Pool play drops you into a waiting pool of the same round length, or opens
// a new one. The pool starts itself: this many seconds after the latest
// player joins (as long as at least two are in), or almost at once when full.
export const POOL_AUTO_MAX_PLAYERS = 6;
export const POOL_MIN_TO_START = 2;
export const POOL_START_COUNTDOWN_S = 15;
export const POOL_FULL_COUNTDOWN_S = 3;

// ---- Opening height ("Night Final" rules) ----
// Every player picks their own opening height. Each right answer is a clear
// and raises their bar by BAR_RAISE_CM; a wrong answer is a miss and the bar
// stays. Points (not height) decide the standings.
export const OPENING_MIN_CM = 150;
export const OPENING_MAX_CM = 530;
export const OPENING_STEP_CM = 5;
export const OPENING_DEFAULT_CM = 240;
export const BAR_RAISE_CM = 15;
export const OPENING_STORAGE_KEY = "trivia_opening_cm";

export const OPENING_PRESETS: { label: string; cm: number }[] = [
  { label: "First-timer", cm: 150 },
  { label: "High school", cm: 300 },
  { label: "College", cm: 450 },
  { label: "Elite", cm: 530 },
];
