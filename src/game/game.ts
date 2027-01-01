import { CONFIG } from '../config';
import { EXERCISE_IDS } from '../counter/types';
import type { ExerciseId } from '../counter/types';
import { collectAchievements } from './achievements';
import type { Achievement } from './achievements';
import { dayKey, endOfDay, weekDays } from './calendar';
import { MACHINE_IDS, UPGRADE_IDS, noCounts } from './state';
import type { Counts, GameState, MachineId, UpgradeId } from './state';

const G = CONFIG.game;

/** Leistung einer Maschine pro Sekunde, mit Verdopplung bei jedem Meilenstein. */
const machineOutput = (id: MachineId, level: number): number =>
  level * G.upgrades[id].perSecond * 2 ** Math.floor(level / G.milestone);

/** Produktion pro Sekunde ohne Ruhetagsbonus. */
export const baseProduction = (s: GameState): number =>
  MACHINE_IDS.reduce((sum, id) => sum + machineOutput(id, s.upgrades[id]), 0) * permanentBonus(s);

/** Dauerhafter Faktor aus Sternen und Erfolgen. */
export const permanentBonus = (s: GameState): number =>
  (1 + s.stars * G.starBonus) * (1 + s.achievements.length * G.achievementBonus);

export const isBoosted = (s: GameState, now: number): boolean => now < s.restBoostUntil;

export const production = (s: GameState, now: number): number =>
  baseProduction(s) * (isBoosted(s, now) ? G.restBoost : 1);

export const storageHours = (s: GameState): number =>
  G.storageHours + s.upgrades.storage * G.upgrades.storage.hours;

export const pointsOn = (s: GameState, day: string): number =>
  EXERCISE_IDS.reduce((sum, id) => sum + (s.days[day]?.[id] ?? 0) * G.exercises[id].points, 0);

/** Der Tag nach einem erreichten Tagesziel ist Ruhetag. */
export const isRestDay = (s: GameState, now: number): boolean => s.lastGoalDay === dayKey(now, -1);

export function trainingBonus(s: GameState, now: number): number {
  const full = isRestDay(s, now) ? G.bonus.restDay : G.bonus.normal;
  const over = (pointsOn(s, dayKey(now)) / G.dailyGoal - 1) / (G.bonus.minAtGoals - 1);
  return full + (G.bonus.min - full) * Math.min(1, Math.max(0, over));
}

export const repGain = (s: GameState, exercise: ExerciseId, now: number): number => {
  const e = G.exercises[exercise];
  const gears = 1 + s.upgrades.gears * G.upgrades.gears.repBonus;
  return (e.base + e.seconds * baseProduction(s)) * gears * trainingBonus(s, now);
};

export const goalsThisWeek = (s: GameState, now: number): number =>
  weekDays(now).filter((day) => pointsOn(s, day) >= G.dailyGoal).length;

interface Gate { exercises: readonly ExerciseId[]; set: number }
export const gateOf = (id: UpgradeId): Gate | null => (G.unlocks as Partial<Record<UpgradeId, Gate>>)[id] ?? null;

/** Beste Serie, die für diese Freischaltung zählt. */
const gateRecord = (s: GameState, gate: Gate) => Math.max(...gate.exercises.map((id) => s.records[id]));

/** Schon gebaute Maschinen bleiben immer nutzbar. */
export const isUnlocked = (s: GameState, id: UpgradeId): boolean => {
  const gate = gateOf(id);
  return gate === null || s.upgrades[id] > 0 || gateRecord(s, gate) >= gate.set;
};

/** Nächste Maschine, die diese Übung freischaltet. */
export const nextUnlock = (s: GameState, exercise: ExerciseId): { id: MachineId; set: number } | null => {
  for (const id of MACHINE_IDS) {
    const gate = gateOf(id);
    if (gate?.exercises.includes(exercise) && !isUnlocked(s, id)) return { id, set: gate.set };
  }
  return null;
};

export interface RepResult {
  gain: number;
  goalReached: boolean;
  starEarned: boolean;
  /** Die laufende Serie ist länger als jede frühere. */
  record: boolean;
  unlocked: MachineId[];
  achievements: Achievement[];
}

/** Schreibt echte Wiederholungen gut. set ist die Länge der laufenden Serie am Stück. */
export function addRep(s: GameState, exercise: ExerciseId, now: number, amount = 1, set = amount): RepResult {
  advance(s, now);
  const today = dayKey(now);
  const before = pointsOn(s, today);
  const gain = repGain(s, exercise, now) * amount;
  earn(s, gain);
  (s.days[today] ??= noCounts())[exercise] += amount;

  const locked = MACHINE_IDS.filter((id) => !isUnlocked(s, id));
  const record = set > s.records[exercise];
  if (record) s.records[exercise] = set;
  const unlocked = locked.filter((id) => isUnlocked(s, id));

  const goalReached = before < G.dailyGoal && pointsOn(s, today) >= G.dailyGoal;
  // Wer am Ruhetag trainiert, verlängert den Ruhetagsbonus nicht. Jeden Tag Vollgas lohnt sich also nicht.
  if (goalReached && !isRestDay(s, now)) {
    s.lastGoalDay = today;
    s.restBoostUntil = endOfDay(now, 1);
  }
  const week = weekDays(now)[0]!;
  const starEarned = goalReached && s.lastStarWeek !== week && goalsThisWeek(s, now) >= G.weeklyGoal;
  if (starEarned) {
    s.stars += 1;
    s.lastStarWeek = week;
  }
  return { gain, goalReached, starEarned, record, unlocked, achievements: collectAchievements(s) };
}

function earn(s: GameState, amount: number): void {
  s.energy += amount;
  s.earned += amount;
}

/** Belohnung für ein vollständig geschafftes geführtes Training. */
export function finishWorkout(s: GameState, earnedInWorkout: number): { bonus: number; achievements: Achievement[] } {
  const bonus = earnedInWorkout * G.workoutBonus;
  earn(s, bonus);
  s.workouts += 1;
  return { bonus, achievements: collectAchievements(s) };
}

export interface AdvanceResult { gain: number; elapsedMs: number; storageFull: boolean }

/** Schreibt die Produktion seit dem letzten Aufruf gut, höchstens bis das Lager voll ist. */
export function advance(s: GameState, now: number): AdvanceResult {
  const elapsedMs = Math.max(0, now - s.updatedAt);
  const limit = storageHours(s) * 3_600_000;
  const counted = Math.min(elapsedMs, limit);
  const boosted = Math.min(counted, Math.max(0, s.restBoostUntil - s.updatedAt));
  const gain = (baseProduction(s) * (counted + boosted * (G.restBoost - 1))) / 1000;
  earn(s, gain);
  s.updatedAt = now;
  return { gain, elapsedMs, storageFull: elapsedMs >= limit };
}

export const isMaxed = (s: GameState, id: UpgradeId): boolean =>
  id === 'storage' && s.upgrades.storage >= G.upgrades.storage.maxLevel;

export const upgradeCost = (s: GameState, id: UpgradeId): number =>
  Math.ceil(G.upgrades[id].cost * G.upgrades[id].growth ** s.upgrades[id]);

export function buyUpgrade(s: GameState, id: UpgradeId, now: number): boolean {
  advance(s, now);
  const cost = upgradeCost(s, id);
  if (!isUnlocked(s, id) || isMaxed(s, id) || s.energy < cost) return false;
  s.energy -= cost;
  s.upgrades[id] += 1;
  return true;
}

/** Alles, was eine Anzeige braucht. Reines JSON, damit später auch der Fernseher damit arbeiten kann. */
export interface GameSnapshot {
  energy: number;
  perSecond: number;
  boosted: boolean;
  restDay: boolean;
  bonus: number;
  repGain: Counts;
  today: Counts;
  records: Counts;
  achievements: string[];
  kneePushups: boolean;
  points: number;
  dailyGoal: number;
  weekGoals: number;
  weeklyGoal: number;
  stars: number;
  storageHours: number;
  upgrades: Array<{
    id: UpgradeId;
    level: number;
    /** Leistung dieser Maschine pro Sekunde, null bei anderen Upgrades. */
    output: number | null;
    cost: number;
    affordable: boolean;
    maxed: boolean;
    /** Noch nötige Leistung, null wenn freigeschaltet. */
    gate: { exercises: readonly ExerciseId[]; set: number; best: number } | null;
  }>;
}

export function snapshot(s: GameState, now: number): GameSnapshot {
  const today = dayKey(now);
  return {
    energy: s.energy,
    perSecond: production(s, now),
    boosted: isBoosted(s, now),
    restDay: isRestDay(s, now),
    bonus: trainingBonus(s, now),
    repGain: Object.fromEntries(EXERCISE_IDS.map((id) => [id, repGain(s, id, now)])) as Counts,
    today: { ...noCounts(), ...s.days[today] },
    records: { ...s.records },
    achievements: [...s.achievements],
    kneePushups: s.kneePushups,
    points: pointsOn(s, today),
    dailyGoal: G.dailyGoal,
    weekGoals: goalsThisWeek(s, now),
    weeklyGoal: G.weeklyGoal,
    stars: s.stars,
    storageHours: storageHours(s),
    upgrades: UPGRADE_IDS.map((id) => {
      const cost = upgradeCost(s, id);
      const maxed = isMaxed(s, id);
      const machine = MACHINE_IDS.find((m) => m === id);
      const output = machine ? machineOutput(machine, s.upgrades[machine]) * permanentBonus(s) : null;
      const needed = gateOf(id);
      const gate = needed && !isUnlocked(s, id) ? { ...needed, best: gateRecord(s, needed) } : null;
      return { id, level: s.upgrades[id], output, cost, maxed, gate, affordable: !maxed && !gate && s.energy >= cost };
    }),
  };
}
