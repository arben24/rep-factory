import { CONFIG } from '../config';
import type { ExerciseId } from '../counter/types';
import { dayKey, endOfDay, weekDays } from './calendar';
import { EXERCISE_IDS, UPGRADE_IDS } from './state';
import type { GameState, UpgradeId } from './state';

const G = CONFIG.game;

const MACHINES = ['crank', 'conveyor', 'press'] as const;

/** Leistung einer Maschine pro Sekunde, mit Verdopplung bei jedem Meilenstein. */
const machineOutput = (id: (typeof MACHINES)[number], level: number): number =>
  level * G.upgrades[id].perSecond * 2 ** Math.floor(level / G.milestone);

/** Produktion pro Sekunde ohne Ruhetagsbonus. */
export const baseProduction = (s: GameState): number =>
  MACHINES.reduce((sum, id) => sum + machineOutput(id, s.upgrades[id]), 0) * (1 + s.stars * G.starBonus);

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

export interface RepResult { gain: number; goalReached: boolean; starEarned: boolean }

/** Schreibt eine echte Wiederholung gut. */
export function addRep(s: GameState, exercise: ExerciseId, now: number): RepResult {
  advance(s, now);
  const today = dayKey(now);
  const before = pointsOn(s, today);
  const gain = repGain(s, exercise, now);
  s.energy += gain;
  const day = (s.days[today] ??= { squat: 0, jumpingJack: 0 });
  day[exercise] += 1;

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
  return { gain, goalReached, starEarned };
}

export interface AdvanceResult { gain: number; elapsedMs: number; storageFull: boolean }

/** Schreibt die Produktion seit dem letzten Aufruf gut, höchstens bis das Lager voll ist. */
export function advance(s: GameState, now: number): AdvanceResult {
  const elapsedMs = Math.max(0, now - s.updatedAt);
  const limit = storageHours(s) * 3_600_000;
  const counted = Math.min(elapsedMs, limit);
  const boosted = Math.min(counted, Math.max(0, s.restBoostUntil - s.updatedAt));
  const gain = (baseProduction(s) * (counted + boosted * (G.restBoost - 1))) / 1000;
  s.energy += gain;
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
  if (isMaxed(s, id) || s.energy < cost) return false;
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
  repGain: Record<ExerciseId, number>;
  today: Record<ExerciseId, number>;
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
    repGain: { squat: repGain(s, 'squat', now), jumpingJack: repGain(s, 'jumpingJack', now) },
    today: { squat: 0, jumpingJack: 0, ...s.days[today] },
    points: pointsOn(s, today),
    dailyGoal: G.dailyGoal,
    weekGoals: goalsThisWeek(s, now),
    weeklyGoal: G.weeklyGoal,
    stars: s.stars,
    storageHours: storageHours(s),
    upgrades: UPGRADE_IDS.map((id) => {
      const cost = upgradeCost(s, id);
      const maxed = isMaxed(s, id);
      const machine = MACHINES.find((m) => m === id);
      const output = machine ? machineOutput(machine, s.upgrades[machine]) * (1 + s.stars * G.starBonus) : null;
      return { id, level: s.upgrades[id], output, cost, maxed, affordable: !maxed && s.energy >= cost };
    }),
  };
}
