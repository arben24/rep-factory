import type { ExerciseId } from '../counter/types';
import type { GameSnapshot } from '../game/game';
import { UPGRADE_TEXT } from './texts';

/** Was die laufende Serie als Nächstes bringt: eine Maschine oder den eigenen Rekord. */
export function nextUnlockText(s: GameSnapshot, exercise: ExerciseId, set: number): string {
  const next = s.upgrades.find((u) => u.gate?.exercises.includes(exercise));
  if (next?.gate) return `noch ${next.gate.set - set} bis ${UPGRADE_TEXT[next.id].name}`;
  const record = s.records[exercise];
  return set >= record ? 'Dein Rekord!' : `Rekord ${record}`;
}
