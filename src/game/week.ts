import { CONFIG } from '../config';
import type { ExerciseId } from '../counter/types';
import { dayKey, mondayOf, weekDays } from './calendar';
import { goalOn, goalReachedOn, pointsOn } from './points';
import type { GameState } from './state';
import type { WorkoutPlan, WorkoutStep } from './workout';

const G = CONFIG.game;
const P = G.plan;
const WEEK_MS = 7 * 86_400_000;

const goalsIn = (s: GameState, monday: string): number =>
  weekDays(new Date(`${monday}T12:00:00`).getTime()).filter((day) => goalReachedOn(s, day)).length;
/** Woche davor, für die es einen Plan gab. */
const plannedBefore = (s: GameState, monday: string): string | undefined => Object.keys(s.goals).filter((m) => m < monday).sort().at(-1);

/**
 * Legt zu Wochenbeginn das Tagesziel fest: nach einer vollen Woche etwas mehr, nach Wochen ohne Tagesziel weniger.
 * Es wächst gleichmäßig und nur bis zu einer Grenze, damit eine Einheit kurz bleibt.
 */
export function planWeek(s: GameState, now: number): boolean {
  const week = mondayOf(dayKey(now));
  if (s.goals[week] !== undefined) return false;
  const last = plannedBefore(s, week);
  let goal: number = G.dailyGoal;
  if (last !== undefined) {
    const reached = goalsIn(s, last);
    const first = plannedBefore(s, last) === undefined;
    const missed = Math.round((Date.parse(week) - Date.parse(last)) / WEEK_MS) - 1;
    // In der ersten Woche fehlen vielleicht schon ein paar Tage, das soll niemandem schaden.
    const change = reached >= G.weeklyGoal ? P.more : reached === 0 && !first ? -P.less : 0;
    goal = Math.min(P.max, Math.max(P.min, s.goals[last]! + change - missed * P.less));
  }
  s.goals[week] = goal;
  return true;
}

/** done: Ziel geschafft, part: trainiert, planned: Trainingstag, rest: Ruhetag oder frei. */
export interface WeekDay { day: string; state: 'done' | 'part' | 'planned' | 'rest'; today: boolean }
export interface WeekView {
  goal: number;
  /** Unterschied zum vorigen Plan, null in der ersten Woche. */
  change: number | null;
  days: WeekDay[];
}

/** Die Trainingstage verteilen sich von selbst auf den Rest der Woche, immer mit einem Ruhetag dazwischen. */
export function weekView(s: GameState, now: number): WeekView {
  const today = dayKey(now);
  const week = mondayOf(today);
  const last = plannedBefore(s, week);
  let open = G.weeklyGoal - goalsIn(s, week);
  let busy = false;
  const days = weekDays(now).map((day): WeekDay => {
    const done = goalReachedOn(s, day);
    // Heute gilt derselbe Ruhetag wie überall im Spiel.
    if (day === today) busy = s.lastGoalDay === dayKey(now, -1);
    const planned = !done && !busy && open > 0 && day >= today;
    if (planned) open -= 1;
    busy = done || planned;
    return { day, today: day === today, state: done ? 'done' : planned ? 'planned' : pointsOn(s, day) > 0 ? 'part' : 'rest' };
  });
  const goal = goalOn(s, today);
  return { goal, change: last === undefined ? null : goal - s.goals[last]!, days };
}

// --- Training des Tages

type Move = 'squat' | 'jumpingJack' | 'pushup' | 'plank';
/** Umfang eines Satzes als Anteil am eigenen Rekord, begrenzt auf [min, max]. */
const SETS: Record<Move, readonly [share: number, min: number, max: number]> = {
  jumpingJack: [0.5, 10, 40], squat: [0.6, 6, 25], pushup: [0.6, 2, 15], plank: [0.6, 10, 60],
};
/** Jeder Trainingstag der Woche hat einen anderen Schwerpunkt. */
const FOCUS: ReadonlyArray<{ name: string; moves: readonly Move[] }> = [
  { name: 'Beine', moves: ['jumpingJack', 'squat', 'plank'] },
  { name: 'Arme und Rumpf', moves: ['pushup', 'squat', 'plank'] },
  { name: 'Ganzer Körper', moves: ['jumpingJack', 'squat', 'pushup', 'plank'] },
];

/** Training, das bis zum heutigen Tagesziel reicht. null, wenn es schon geschafft oder heute Ruhetag ist. */
export function dailyWorkout(s: GameState, now: number): { plan: WorkoutPlan; steps: WorkoutStep[] } | null {
  const today = dayKey(now);
  const left = goalOn(s, today) - pointsOn(s, today);
  if (left <= 0 || s.lastGoalDay === dayKey(now, -1)) return null;
  const focus = FOCUS[goalsIn(s, mondayOf(today)) % FOCUS.length]!;
  const round = focus.moves.map((move) => {
    const exercise: ExerciseId = move === 'pushup' && s.kneePushups ? 'kneePushup' : move;
    const [share, min, max] = SETS[move];
    return { exercise, amount: Math.min(max, Math.max(min, s.records[exercise] * share)) };
  });
  const worth = () => round.reduce((sum, { exercise, amount }) => sum + amount * G.exercises[exercise].points, 0);
  const last = () => round.at(-1)!;
  // Fehlt nur noch wenig, genügen weniger Übungen.
  while (round.length > 1 && worth() - last().amount * G.exercises[last().exercise].points >= left) round.pop();
  const points = worth();
  // Lieber eine Runde mehr als zu große Sätze.
  const rounds = Math.min(P.maxRounds, Math.ceil(left / (points * 1.1)));
  const scale = left / (rounds * points);
  const steps = Array.from({ length: rounds }, (_, r) => round.map(({ exercise, amount }, i): WorkoutStep => ({
    exercise, amount: exercise === 'plank' ? Math.ceil((amount * scale) / 5 - 1e-9) * 5 : Math.ceil(amount * scale - 1e-9), round: r + 1, restMs: i === round.length - 1 ? P.roundRestMs : P.restMs,
  }))).flat();
  return { plan: { id: 'today', name: `Training des Tages: ${focus.name}`, text: 'Bringt dich bis zum Tagesziel', rounds, steps: [] }, steps };
}

/** Geschätzte Dauer in Minuten, mit Pausen. */
export const workoutMinutes = (steps: readonly WorkoutStep[]): number => Math.max(1, Math.round(steps.reduce((sum, step, i) =>
  sum + step.amount * (step.exercise === 'plank' ? 1000 : CONFIG.tempo.targetMs[step.exercise]) + (i < steps.length - 1 ? step.restMs : 0), 0) / 60_000));
