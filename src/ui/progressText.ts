import { CONFIG } from '../config';
import type { ExerciseId } from '../counter/types';
import type { GameSnapshot } from '../game/game';
import type { RideRun } from '../game/ride';
import { machineOf } from '../game/state';
import type { WorkoutRun } from '../game/workout';
import { amountText, machineName } from './texts';

/** Was die laufende Serie als Nächstes bringt: einen Umbau der Maschine oder den eigenen Rekord. */
export function nextGoalText(s: GameSnapshot, exercise: ExerciseId, set: number): string {
  const machine = s.machines.find((m) => m.id === machineOf(exercise))!;
  // Für spätere Umbauten zählen nur normale Liegestütze.
  const counts = exercise !== 'kneePushup' || machine.next?.knees === true;
  if (machine.next && counts) return `noch ${machine.next.set - set} bis ${machineName(machine.id, machine.tier + 1)}`;
  const record = s.records[exercise];
  return set >= record ? 'Dein Rekord!' : `Rekord ${record}`;
}

/** Antwort auf „Wie viele noch?“: im geführten Training die laufende Übung, auf einer Fahrt das Ziel, sonst das Tagesziel. */
export function remainingText(
  s: Pick<GameSnapshot, 'points' | 'dailyGoal'>, exercise: ExerciseId, workout: WorkoutRun | null, ride: RideRun | null, t: number,
): { title: string; text: string } {
  if (workout) {
    const { step, restUntil } = workout;
    if (!step) return { title: 'Alles geschafft!', text: 'Das Training ist fertig' };
    if (restUntil !== null) {
      const seconds = Math.max(1, Math.ceil((restUntil - t) / 1000));
      return { title: `Noch ${seconds} ${seconds === 1 ? 'Sekunde' : 'Sekunden'} Pause`, text: `Danach ${amountText(step.exercise, step.amount)}` };
    }
    return { title: `Noch ${amountText(step.exercise, step.amount - workout.done)}`, text: `Runde ${step.round} von ${workout.plan.rounds}` };
  }
  if (ride) return ride.finished ? { title: 'Am Ziel!', text: 'Die Fahrt ist geschafft' } : { title: `Noch ${amountText(ride.exercise, ride.left)}`, text: 'Bis ans Ziel' };
  const points = s.dailyGoal - s.points;
  return points > 0
    ? { title: `Noch ${amountText(exercise, Math.ceil(points / CONFIG.game.exercises[exercise].points))}`, text: 'Bis zum Tagesziel' }
    : { title: 'Tagesziel geschafft!', text: 'Alles Weitere ist Zugabe' };
}
