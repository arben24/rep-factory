import type { ExerciseId } from '../counter/types';
import type { Counts, GameState } from './state';

interface PlanStep {
  exercise: 'squat' | 'jumpingJack' | 'pushup' | 'plank';
  /** Anteil des eigenen Rekords am Stück, begrenzt auf min bis max. */
  share: number;
  min: number;
  max: number;
  restMs: number;
}
export interface WorkoutPlan { id: string; name: string; text: string; rounds: number; steps: PlanStep[] }

const step = (exercise: PlanStep['exercise'], share: number, min: number, max: number, restS: number): PlanStep =>
  ({ exercise, share, min, max, restMs: restS * 1000 });

/** Die Umfänge wachsen mit den eigenen Rekorden und sind nach oben begrenzt. */
export const WORKOUTS: readonly WorkoutPlan[] = [
  { id: 'start', name: 'Frühschicht', text: 'Kurz und locker zum Einstieg', rounds: 2,
    steps: [step('jumpingJack', 0.5, 10, 30, 20), step('squat', 0.6, 6, 20, 40)] },
  { id: 'strength', name: 'Kraftschicht', text: 'Beine, Arme und Rumpf', rounds: 3,
    steps: [step('squat', 0.6, 6, 25, 40), step('pushup', 0.6, 2, 15, 40), step('plank', 0.6, 10, 60, 60)] },
  { id: 'pushups', name: 'Liegestütz-Aufbau', text: 'Viele kurze Sätze auf dem Weg zu 10 am Stück', rounds: 5,
    steps: [step('pushup', 0.5, 2, 12, 60)] },
  { id: 'circuit', name: 'Volllast', text: 'Ganzer Körper, wenig Pause', rounds: 3,
    steps: [step('jumpingJack', 0.5, 15, 50, 15), step('squat', 0.6, 8, 25, 20), step('pushup', 0.5, 2, 15, 20), step('plank', 0.5, 10, 60, 60)] },
  { id: 'express', name: 'Expressschicht', text: 'Wenn es schnell gehen muss', rounds: 1,
    steps: [step('jumpingJack', 0.6, 15, 50, 15), step('squat', 0.7, 8, 30, 20), step('pushup', 0.6, 2, 15, 20), step('plank', 0.6, 10, 60, 30)] },
  { id: 'legs', name: 'Beinpresse', text: 'Kniebeugen in drei Größen, von leicht bis kräftig', rounds: 2,
    steps: [step('squat', 0.4, 5, 15, 30), step('squat', 0.6, 7, 25, 40), step('squat', 0.8, 9, 35, 75)] },
  { id: 'core', name: 'Stromschicht', text: 'Starker Rumpf, und die Stadtbatterie füllt sich', rounds: 4,
    steps: [step('plank', 0.6, 10, 75, 30), step('jumpingJack', 0.3, 8, 25, 40)] },
  { id: 'cardio', name: 'Hochofen', text: 'Bringt den Kreislauf in Schwung, ohne Boden', rounds: 4,
    steps: [step('jumpingJack', 0.5, 12, 50, 20), step('squat', 0.4, 5, 20, 40)] },
];

const RESCUE: WorkoutPlan = { id: 'rescue', name: 'Stadteinsatz', text: 'Aufwärmen, alle Schäden reparieren und Strom laden', rounds: 1, steps: [] };
/** Training, das genau das erledigt, was die Stadt gerade braucht. null, wenn nichts kaputt ist. */
export function rescueWorkout(s: GameState): { plan: WorkoutPlan; steps: WorkoutStep[] } | null {
  const { damages } = s.care;
  if (damages.length === 0) return null;
  const warmup = step('jumpingJack', 0.5, 10, 30, 20);
  const charge = step('plank', 0.6, 10, 60, 0);
  const extra = (one: PlanStep) => planSteps({ ...RESCUE, steps: [one] }, s.records, s.kneePushups)[0]!;
  const repairs = damages.map((d): WorkoutStep => ({
    exercise: d.exercise === 'pushup' && s.kneePushups ? 'kneePushup' : d.exercise, amount: d.goal - d.done, restMs: 40_000, round: 1,
  }));
  return {
    plan: RESCUE,
    steps: [
      // Hampelmänner und Plank nur, wenn sie nicht ohnehin zu einer Reparatur gehören.
      ...(damages.some((d) => d.exercise === 'jumpingJack') ? [] : [extra(warmup)]),
      ...repairs,
      ...(damages.some((d) => d.exercise === 'plank') ? [] : [extra(charge)]),
    ],
  };
}

export interface WorkoutStep { exercise: ExerciseId; amount: number; restMs: number; round: number }

export function planSteps(plan: WorkoutPlan, records: Counts, kneePushups: boolean): WorkoutStep[] {
  return Array.from({ length: plan.rounds }, (_, i) =>
    plan.steps.map((s) => {
      const exercise: ExerciseId = s.exercise === 'pushup' && kneePushups ? 'kneePushup' : s.exercise;
      const amount = Math.min(s.max, Math.max(s.min, Math.round(records[exercise] * s.share)));
      return { exercise, amount, restMs: s.restMs, round: i + 1 };
    }),
  ).flat();
}

/** Führt durch ein Training: Übung, Pause, nächste Übung. Kennt keine Uhr, die Zeit kommt von außen. */
export class WorkoutRun {
  index = 0;
  done = 0;
  restUntil: number | null = null;

  constructor(readonly plan: WorkoutPlan, readonly steps: WorkoutStep[]) {}

  get step(): WorkoutStep | null {
    return this.steps[this.index] ?? null;
  }
  get finished(): boolean {
    return this.index >= this.steps.length;
  }

  /** Zählt eine Wiederholung. Wer schon in der Pause weitermacht, beendet sie damit. */
  add(exercise: ExerciseId, amount: number, t: number): 'progress' | 'step-done' | 'finished' | null {
    const step = this.step;
    if (!step || step.exercise !== exercise) return null;
    this.restUntil = null;
    this.done += amount;
    if (this.done < step.amount) return 'progress';
    this.done = 0;
    this.index += 1;
    if (this.finished) return 'finished';
    this.restUntil = t + step.restMs;
    return 'step-done';
  }

  /** Gibt einmal true zurück, wenn die Pause vorbei ist. */
  tick(t: number): boolean {
    if (this.restUntil === null || t < this.restUntil) return false;
    this.restUntil = null;
    return true;
  }

  /** Nach einer Unterbrechung geht die Pause dort weiter, wo sie stand. */
  delay(ms: number): void {
    if (this.restUntil !== null) this.restUntil += ms;
  }

  skip(t: number): void {
    if (this.restUntil !== null) this.restUntil = t;
  }
}
