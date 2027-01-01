import { CONFIG } from '../config';
import type { ExerciseId } from '../counter/types';
import { collectAchievements } from './achievements';
import type { Achievement } from './achievements';
import { dayKey, weekDays } from './calendar';
import { advanceCare, deliver } from './care';
import type { Cargo, CareResult } from './care';
import { bricksEarned, cityBonus, citySnapshot, grow } from './city';
import type { CitySnapshot } from './city';
import { goalOn, goalReachedOn, pointsOn } from './points';
import { advanceQuests, questBricks } from './quests';
import { RIDES } from './ride';
import { logSet } from './stats';
import { planWeek, weekView } from './week';
import type { WeekView } from './week';
import { MACHINE_IDS, PROJECT_IDS, machineOf, noCounts, noMaterials } from './state';
import type { Counts, GameState, MachineId, Materials, ProjectId, Quest, RideId } from './state';

const G = CONFIG.game;

// --- Regelmäßigkeit

/** Der Tag nach einem erreichten Tagesziel ist Ruhetag. */
export const isRestDay = (s: GameState, now: number): boolean => s.lastGoalDay === dayKey(now, -1);

export function trainingBonus(s: GameState, now: number): number {
  const full = isRestDay(s, now) ? G.bonus.restDay : G.bonus.normal;
  const over = (pointsOn(s, dayKey(now)) / goalOn(s, dayKey(now)) - 1) / (G.bonus.minAtGoals - 1);
  return full + (G.bonus.min - full) * Math.min(1, Math.max(0, over));
}

export const goalsThisWeek = (s: GameState, now: number): number =>
  weekDays(now).filter((day) => goalReachedOn(s, day)).length;

/** Tiefe Kniebeugen kommen erst, wenn die Beine genug Ausdauer haben. */
export const deepUnlocked = (s: GameState): boolean => s.records.squat >= G.deep.unlock;

// --- Maschinen

/** Beste Serie, die für den Umbau mit diesem Index zählt. */
const tierRecord = (s: GameState, id: MachineId, index: number): number =>
  id === 'pushup' && index === 0 ? Math.max(s.records.pushup, s.records.kneePushup) : s.records[id];

/** Umbaustufe einer Maschine. Sie hängt nur von der eigenen Leistung am Stück ab, nicht von Energie. */
export function tierOf(s: GameState, id: MachineId): number {
  const missing = G.machines[id].tiers.findIndex((set, i) => tierRecord(s, id, i) < set);
  return missing === -1 ? G.machines[id].tiers.length : missing;
}

export interface NextTier { set: number; best: number; /** Zählen auch Liegestütze auf den Knien? */ knees: boolean }
export function nextTier(s: GameState, id: MachineId): NextTier | null {
  const index = tierOf(s, id);
  const set = G.machines[id].tiers[index];
  return set === undefined ? null : { set, best: tierRecord(s, id, index), knees: id === 'pushup' && index === 0 };
}

export const upgradeCost = (s: GameState, id: MachineId): number =>
  Math.ceil(G.machines[id].cost * G.costGrowth ** s.levels[id]);

export function buyUpgrade(s: GameState, id: MachineId): boolean {
  const cost = upgradeCost(s, id);
  if (s.energy < cost) return false;
  s.energy -= cost;
  s.levels[id] += 1;
  return true;
}

/** Dauerhafter Faktor aus Sternen, Erfolgen und Stadt. */
export const permanentBonus = (s: GameState): number =>
  (1 + s.stars * G.starBonus) * (1 + s.achievements.length * G.achievementBonus) * cityBonus(s);

/** Faktor einer Maschine ohne Tagesbonus und Schwung. */
export const machinePower = (s: GameState, id: MachineId): number =>
  G.levelFactor ** s.levels[id] * G.tierFactor ** tierOf(s, id) * permanentBonus(s);

export const tempoFactor = (tempo: number): number => 1 + CONFIG.tempo.bonus * tempo;

/** Ertrag einer Wiederholung bei gegebenem Schwung (0 bis 1). */
export function repYield(s: GameState, exercise: ExerciseId, now: number, tempo: number): { parts: number; energy: number } {
  const factor = machinePower(s, machineOf(exercise)) * trainingBonus(s, now) * tempoFactor(tempo);
  const e = G.exercises[exercise];
  return { parts: e.parts * factor, energy: e.energy * factor };
}

// --- Bauprojekte

export const projectAt = (index: number): { id: ProjectId; round: number } => ({
  id: PROJECT_IDS[index % PROJECT_IDS.length]!,
  round: Math.floor(index / PROJECT_IDS.length),
});

export function projectNeeds(index: number): Materials {
  const { id, round } = projectAt(index);
  const needs = noMaterials();
  for (const m of MACHINE_IDS) needs[m] = Math.round(G.projects[id][m] * G.projectRoundFactor ** round);
  return needs;
}

// --- Training

export interface RepResult {
  /** Bauteile. Auf einer Fahrt entstehen keine, dafür cargo. */
  parts: number;
  cargo: Cargo | null;
  energy: number;
  goalReached: boolean;
  starEarned: boolean;
  /** Die laufende Serie ist länger als jede frühere. */
  record: boolean;
  /** Zählte als tiefe Kniebeuge. */
  deep: boolean;
  /** Mit dieser Serie wurden tiefe Kniebeugen freigeschaltet. */
  deepOpened: boolean;
  /** Maschine, die durch diese Serie umgebaut wurde. */
  rebuilt: MachineId | null;
  /** Nummer des eben fertig gewordenen Projekts. */
  projectDone: number | null;
  /** Neu verdiente Bausteine für die Stadt, auch aus Aufträgen. */
  bricks: number;
  /** Eben erledigte Aufträge. */
  quests: Quest[];
  care: CareResult;
  achievements: Achievement[];
}

/**
 * Schreibt echte Wiederholungen gut. set ist die Länge der laufenden Serie am Stück, tempo der Schwung, ride die laufende Fahrt,
 * deepSet die Serie tiefer Kniebeugen bis hierher, 0 bei einer halbtiefen.
 */
export function addRep(s: GameState, exercise: ExerciseId, now: number, amount = 1, set = amount, tempo = 0, ride: RideId | null = null, deepSet = 0): RepResult {
  const machine = machineOf(exercise);
  const today = dayKey(now);
  planWeek(s, now);
  const open = deepUnlocked(s);
  const deep = exercise === 'squat' && open && deepSet > 0;
  const weight = deep ? G.deep.factor : 1;
  const before = pointsOn(s, today);
  const bricksBefore = bricksEarned(s);
  const one = repYield(s, exercise, now, tempo);
  // Wer fährt, steht nicht an der Maschine: keine Bauteile, kein Strom und keine Reparatur, sondern Ladung.
  const driving = ride !== null && RIDES[ride].exercise === machine ? ride : null;
  const parts = driving ? 0 : one.parts * amount * weight;
  const energy = one.energy * amount * weight * (driving === 'rocket' ? G.rides.rocketEnergy : 1);
  s.energy += energy;
  (s.days[today] ??= noCounts())[exercise] += amount;
  if (deep) {
    s.deep[today] = (s.deep[today] ?? 0) + amount;
    s.deepRecord = Math.max(s.deepRecord, deepSet);
  }
  if (tempo >= CONFIG.tempo.fullSteam) s.fullSteam += amount;

  const needs = projectNeeds(s.projectsDone);
  s.built[machine] = Math.min(needs[machine], s.built[machine] + parts);
  let projectDone: number | null = null;
  if (MACHINE_IDS.every((id) => s.built[id] >= needs[id])) {
    projectDone = s.projectsDone;
    grow(s, () => { s.projectsDone += 1; });
    s.built = noMaterials();
  }

  const tier = tierOf(s, machine);
  const record = set > s.records[exercise];
  if (record) s.records[exercise] = set;
  const rebuilt = tierOf(s, machine) > tier ? machine : null;

  logSet(s, exercise, today, set, deep ? deepSet : 0);
  const cargo = driving ? deliver(s, driving, exercise, amount, tempo, weight) : null;
  const care = driving ? { repaired: [], lightsOn: false } : advanceCare(s, exercise, amount, weight);
  const quests = advanceQuests(s, exercise, now, amount, set, tempo);
  const goalReached = before < goalOn(s, today) && goalReachedOn(s, today);
  if (goalReached && !isRestDay(s, now)) s.lastGoalDay = today;
  const week = weekDays(now)[0]!;
  const starEarned = goalReached && s.lastStarWeek !== week && goalsThisWeek(s, now) >= G.weeklyGoal;
  if (starEarned) {
    s.stars += 1;
    s.lastStarWeek = week;
  }
  return {
    parts, cargo, energy, goalReached, starEarned, record, deep, deepOpened: !open && deepUnlocked(s), rebuilt, projectDone,
    bricks: bricksEarned(s) - bricksBefore + quests.reduce((sum, q) => sum + questBricks(q), 0),
    quests: quests.map((q) => ({ ...q })), care, achievements: collectAchievements(s),
  };
}

/** Belohnung für ein vollständig geschafftes geführtes Training. */
export function finishWorkout(s: GameState, earnedInWorkout: number): { bonus: number; achievements: Achievement[] } {
  const bonus = earnedInWorkout * G.workoutBonus;
  s.energy += bonus;
  s.workouts += 1;
  return { bonus, achievements: collectAchievements(s) };
}

// --- Anzeige

/** Alles, was eine Anzeige braucht. Reines JSON, damit später auch ein Fernseher damit arbeiten kann. */
export interface GameSnapshot {
  energy: number;
  restDay: boolean;
  bonus: number;
  points: number;
  dailyGoal: number;
  weekGoals: number;
  weeklyGoal: number;
  week: WeekView;
  deep: { open: boolean; record: number };
  stars: number;
  today: Counts;
  records: Counts;
  project: { index: number; needs: Materials; built: Materials };
  city: CitySnapshot;
  quests: Quest[];
  machines: Array<{
    id: MachineId;
    level: number;
    tier: number;
    /** Teile pro Wiederholung ohne Schwung. */
    parts: number;
    cost: number;
    affordable: boolean;
    next: NextTier | null;
  }>;
}

export function snapshot(s: GameState, now: number): GameSnapshot {
  const today = dayKey(now);
  return {
    energy: s.energy,
    restDay: isRestDay(s, now),
    bonus: trainingBonus(s, now),
    points: pointsOn(s, today),
    dailyGoal: goalOn(s, today),
    weekGoals: goalsThisWeek(s, now),
    weeklyGoal: G.weeklyGoal,
    week: weekView(s, now),
    deep: { open: deepUnlocked(s), record: s.deepRecord },
    stars: s.stars,
    today: { ...noCounts(), ...s.days[today] },
    records: { ...s.records },
    project: { index: s.projectsDone, needs: projectNeeds(s.projectsDone), built: { ...s.built } },
    city: citySnapshot(s),
    quests: s.quests.map((q) => ({ ...q })),
    machines: MACHINE_IDS.map((id) => {
      const exercise = id === 'pushup' && s.kneePushups ? 'kneePushup' : id;
      const cost = upgradeCost(s, id);
      return {
        id, cost, level: s.levels[id], tier: tierOf(s, id), next: nextTier(s, id),
        parts: repYield(s, exercise, now, 0).parts, affordable: s.energy >= cost,
      };
    }),
  };
}
