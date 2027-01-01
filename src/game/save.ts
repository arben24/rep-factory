import { EXERCISE_IDS, UPGRADE_IDS, newGame } from './state';
import type { GameState } from './state';

const KEY = 'repfactory-save';
const BROKEN_KEY = 'repfactory-save-defekt';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export const serialize = (s: GameState): string => JSON.stringify({ app: 'RepFactory', ...s });

const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isCount = (v: unknown): v is number => isAmount(v) && Number.isInteger(v);
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Liest einen Spielstand ein und prüft ihn streng. Wirft bei jedem Fehler. */
export function parseSave(text: string): GameState {
  const fail = (what: string): never => {
    throw new Error(`Ungültiger Spielstand (${what})`);
  };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail('keine JSON-Datei');
  }
  if (!isObject(raw) || raw.app !== 'RepFactory') return fail('nicht von RepFactory');
  if (raw.version !== 1) return fail('unbekannte Version');
  if (!isAmount(raw.energy) || !isAmount(raw.updatedAt) || !isAmount(raw.restBoostUntil)) return fail('Zahlen');
  if (!isCount(raw.stars) || !isObject(raw.upgrades) || !isObject(raw.days)) return fail('Aufbau');
  if (!(raw.lastGoalDay === null || isDay(raw.lastGoalDay))) return fail('Ruhetag');
  if (!(raw.lastStarWeek === null || isDay(raw.lastStarWeek))) return fail('Woche');

  const state = newGame(raw.updatedAt);
  state.energy = raw.energy;
  state.restBoostUntil = raw.restBoostUntil;
  state.stars = raw.stars;
  state.lastGoalDay = raw.lastGoalDay;
  state.lastStarWeek = raw.lastStarWeek;
  for (const id of UPGRADE_IDS) {
    const level = raw.upgrades[id] ?? 0;
    if (!isCount(level)) return fail(`Stufe ${id}`);
    state.upgrades[id] = level;
  }
  for (const [day, reps] of Object.entries(raw.days)) {
    if (!isDay(day) || !isObject(reps)) return fail('Trainingstage');
    const entry = { squat: 0, jumpingJack: 0 };
    for (const id of EXERCISE_IDS) {
      const count = reps[id] ?? 0;
      if (!isCount(count)) return fail('Wiederholungen');
      entry[id] = count;
    }
    state.days[day] = entry;
  }
  return state;
}

export function loadGame(store: Store, now: number): { state: GameState; broken: boolean } {
  const text = store.getItem(KEY);
  if (text === null) return { state: newGame(now), broken: false };
  try {
    return { state: parseSave(text), broken: false };
  } catch (error) {
    // Nichts wegwerfen: der defekte Stand bleibt unter einem eigenen Schlüssel erhalten.
    console.error(error);
    store.setItem(BROKEN_KEY, text);
    return { state: newGame(now), broken: true };
  }
}

export const saveGame = (store: Store, s: GameState): void => store.setItem(KEY, serialize(s));
