import { CONFIG } from '../config';
import { EXERCISE_IDS } from '../counter/types';
import { ACHIEVEMENTS } from './achievements';
import { LOT_COUNT, foodStart, maxLevel } from './city';
import { QUEST_SLOTS } from './quests';
import { BUILDING_IDS, GIFT_IDS, MACHINE_IDS, newGame, noCounts, noGifts, noMaterials, noRides } from './state';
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
  const { version } = raw;
  if (version !== 1 && version !== 2 && version !== 3) return fail('unbekannte Version');
  if (!isCount(raw.stars) || !isObject(raw.days)) return fail('Aufbau');
  if (!(raw.lastGoalDay === null || isDay(raw.lastGoalDay))) return fail('Ruhetag');
  if (!(raw.lastStarWeek === null || isDay(raw.lastStarWeek))) return fail('Woche');

  /** Liest bekannte Schlüssel, fehlende zählen als null. */
  const read = <T extends Record<string, number>>(empty: T, value: unknown, valid: (v: unknown) => v is number, what: string): T => {
    if (!isObject(value)) return fail(what);
    return Object.fromEntries(
      Object.keys(empty).map((key) => {
        const n = value[key] ?? 0;
        return [key, valid(n) ? n : fail(what)];
      }),
    ) as T;
  };

  const state = newGame();
  state.stars = raw.stars;
  state.lastGoalDay = raw.lastGoalDay;
  state.lastStarWeek = raw.lastStarWeek;
  state.kneePushups = raw.kneePushups !== false;
  for (const [day, reps] of Object.entries(raw.days)) {
    if (!isDay(day)) return fail('Trainingstage');
    state.days[day] = read(noCounts(), reps, isCount, 'Wiederholungen');
  }
  // Tiefe Kniebeugen und Wochenplan gibt es erst später.
  const { deep = {}, goals = {}, deepRecord = 0 } = raw;
  if (!isObject(deep) || !isObject(goals) || !isCount(deepRecord)) return fail('Wochenplan');
  for (const [day, count] of Object.entries(deep)) {
    if (!isCount(count) || count > (state.days[day]?.squat ?? 0)) return fail('tiefe Kniebeugen');
    state.deep[day] = count;
  }
  for (const [week, goal] of Object.entries(goals)) {
    if (!isDay(week) || !isCount(goal) || goal < CONFIG.game.plan.min || goal > CONFIG.game.plan.max) return fail('Wochenplan');
    state.goals[week] = goal;
  }
  state.deepRecord = deepRecord;
  state.records = read(noCounts(), raw.records ?? {}, isCount, 'Rekorde');
  const workouts = raw.workouts ?? 0;
  const achievements = raw.achievements ?? [];
  if (!isCount(workouts) || !Array.isArray(achievements)) return fail('Erfolge');
  state.workouts = workouts;
  state.achievements = ACHIEVEMENTS.map((a) => a.id).filter((id) => achievements.includes(id));

  if (version !== 3) {
    // Früher produzierten Maschinen von selbst. Übernommen wird, was wirklich trainiert wurde:
    // jede bisherige Wiederholung zählt als Energie, mit dem normalen Bonus.
    for (const day of Object.values(state.days)) {
      for (const id of EXERCISE_IDS) state.energy += day[id] * CONFIG.game.exercises[id].energy * CONFIG.game.bonus.normal;
    }
    return state;
  }
  if (!isAmount(raw.energy) || !isCount(raw.projectsDone) || !isCount(raw.fullSteam)) return fail('Zahlen');
  state.energy = raw.energy;
  state.projectsDone = raw.projectsDone;
  state.fullSteam = raw.fullSteam;
  state.levels = read(noMaterials(), raw.levels, isCount, 'Maschinen');
  state.built = read(noMaterials(), raw.built, isAmount, 'Bauprojekt');
  // Ältere Stände der Version 3 kennen noch keine Stadt.
  const city = raw.city ?? {};
  if (!isObject(city)) return fail('Stadt');
  for (const [key, lot] of Object.entries(city)) {
    const index = Number(key);
    if (!isCount(index) || index >= LOT_COUNT || !isObject(lot)) return fail('Grundstück');
    const type = [...BUILDING_IDS, ...GIFT_IDS].find((id) => id === lot.type);
    if (!type || !isCount(lot.level) || lot.level < 1 || lot.level > maxLevel(type)) return fail('Gebäude');
    state.city[index] = { type, level: lot.level };
  }
  // Auch Aufträge kamen erst später dazu.
  const { quests = [], questSerial = 0, questsDone = 0, questBricks = 0 } = raw;
  if (!Array.isArray(quests) || quests.length > QUEST_SLOTS) return fail('Aufträge');
  if (!isCount(questSerial) || !isCount(questsDone) || !isCount(questBricks)) return fail('Aufträge');
  state.quests = quests.map((q: unknown) => {
    if (!isObject(q)) return fail('Auftrag');
    const exercise = MACHINE_IDS.find((id) => id === q.exercise);
    const kind = (['total', 'set', 'steam'] as const).find((k) => k === q.kind);
    const gift = GIFT_IDS.find((id) => id === q.gift) ?? null;
    if (!exercise || !kind || (q.gift !== null && gift === null)) return fail('Auftrag');
    if (!isCount(q.serial) || !isCount(q.goal) || q.goal < 1 || !isCount(q.done)) return fail('Auftrag');
    if (!(q.finishedOn === null || isDay(q.finishedOn))) return fail('Auftrag');
    return { serial: q.serial, exercise, kind, goal: q.goal, done: q.done, gift, finishedOn: q.finishedOn };
  });
  Object.assign(state, { questSerial, questsDone, questBricks });
  state.gifts = read(noGifts(), raw.gifts ?? {}, isCount, 'Geschenke');
  if (raw.care !== undefined) {
    const { care } = raw;
    if (!isObject(care) || !Array.isArray(care.damages)) return fail('Erhalt');
    const { day, power, food, wear, serial, repaired } = care;
    if (!(day === null || isDay(day)) || !isAmount(power) || !(food === undefined || isAmount(food)) || !isAmount(wear) || !isCount(serial) || !isCount(repaired)) return fail('Erhalt');
    const damages = care.damages.map((d: unknown) => {
      if (!isObject(d)) return fail('Schaden');
      const exercise = MACHINE_IDS.find((id) => id === d.exercise);
      if (!exercise || !isCount(d.lot) || !state.city[d.lot] || !isCount(d.goal) || d.goal < 1 || !isCount(d.done)) return fail('Schaden');
      return { lot: d.lot, exercise, goal: d.goal, done: d.done };
    });
    state.care = { day, power, food: 0, wear, damages, serial, repaired };
    // Wer schon eine Stadt hatte, als es noch keinen Hunger gab, beginnt mit dem Anfangsvorrat.
    state.care.food = food ?? foodStart(state);
  }
  if (raw.rides !== undefined) {
    const { rides } = raw;
    if (!isObject(rides) || !(rides.lastDay === null || isDay(rides.lastDay))) return fail('Fahrten');
    state.rides = { done: read(noRides(), rides.done, isCount, 'Fahrten'), lastDay: rides.lastDay };
  }
  if (raw.log !== undefined) {
    if (!isObject(raw.log)) return fail('Statistik');
    for (const [day, entry] of Object.entries(raw.log)) {
      if (!isDay(day) || !isObject(entry) || !isCount(entry.residents)) return fail('Statistik');
      const best = entry.deep ?? 0;
      if (!isCount(best)) return fail('Statistik');
      state.log[day] = { best: read(noCounts(), entry.best, isCount, 'Statistik'), deep: best, residents: entry.residents };
    }
  }
  return state;
}

export function loadGame(store: Store): { state: GameState; broken: boolean } {
  const text = store.getItem(KEY);
  if (text === null) return { state: newGame(), broken: false };
  try {
    return { state: parseSave(text), broken: false };
  } catch (error) {
    // Nichts wegwerfen: der defekte Stand bleibt unter einem eigenen Schlüssel erhalten.
    console.error(error);
    store.setItem(BROKEN_KEY, text);
    return { state: newGame(), broken: true };
  }
}

export const saveGame = (store: Store, s: GameState): void => store.setItem(KEY, serialize(s));
