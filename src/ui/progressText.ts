import type { ExerciseId } from '../counter/types';
import type { GameSnapshot } from '../game/game';
import { machineOf } from '../game/state';
import { machineName } from './texts';

/** Was die laufende Serie als Nächstes bringt: einen Umbau der Maschine oder den eigenen Rekord. */
export function nextGoalText(s: GameSnapshot, exercise: ExerciseId, set: number): string {
  const machine = s.machines.find((m) => m.id === machineOf(exercise))!;
  // Für spätere Umbauten zählen nur normale Liegestütze.
  const counts = exercise !== 'kneePushup' || machine.next?.knees === true;
  if (machine.next && counts) return `noch ${machine.next.set - set} bis ${machineName(machine.id, machine.tier + 1)}`;
  const record = s.records[exercise];
  return set >= record ? 'Dein Rekord!' : `Rekord ${record}`;
}
