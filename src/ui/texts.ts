import type { CalibrationIssue } from '../counter/calibration';
import { EXERCISE_IDS } from '../counter/types';
import type { CounterStatus, ExerciseId, RejectReason, TrackingProblem } from '../counter/types';
import { projectAt } from '../game/game';
import type { NextTier } from '../game/game';
import type { MachineId, ProjectId } from '../game/state';

export const CALIBRATION_TEXT: Record<CalibrationIssue, string> = {
  'no-person': 'Stell dich ins Bild',
  'head-hidden': 'Kopf nicht im Bild',
  'feet-hidden': 'Füße nicht gut zu sehen',
  'too-close': 'Etwas weiter weg',
  'too-far': 'Etwas näher heran',
  'not-standing': 'Stell dich aufrecht hin',
};

export const REJECT_TEXT: Record<RejectReason, string> = {
  shallow: 'Etwas tiefer',
  'too-fast': 'Langsamer',
  'too-slow': 'Zu lange Pause, nicht gezählt',
  moved: 'Füße am Platz lassen',
  'arms-low': 'Arme höher',
  asymmetric: 'Beide Beine gleichmäßig beugen',
};

export const PROBLEM_TEXT: Record<TrackingProblem, string> = {
  'no-person': 'Ich sehe dich nicht',
  'legs-hidden': 'Beine nicht gut zu sehen',
};

export const PHASE_TEXT: Record<CounterStatus['phase'], string> = {
  unknown: '–',
  up: 'oben',
  down: 'unten',
};

const NAMES: Record<ExerciseId, readonly [one: string, many: string]> = {
  squat: ['Kniebeuge', 'Kniebeugen'],
  jumpingJack: ['Hampelmann', 'Hampelmänner'],
  kneePushup: ['Liegestütz auf den Knien', 'Liegestütze auf den Knien'],
  pushup: ['Liegestütz', 'Liegestütze'],
  plank: ['Sekunde Plank', 'Sekunden Plank'],
};
/** Zum Beispiel "1 Kniebeuge" oder "30 Sekunden Plank". */
export const amountText = (exercise: ExerciseId, amount: number): string =>
  `${amount} ${NAMES[exercise][amount === 1 ? 0 : 1]}`;
export const exerciseName = (exercise: ExerciseId): string => NAMES[exercise][1];

export const countText = (counts: Record<ExerciseId, number>): string =>
  EXERCISE_IDS.filter((id) => counts[id] > 0).map((id) => amountText(id, counts[id])).join(', ');

/** Was jede Maschine herstellt und wie sie nach jedem Umbau heißt. */
export const MATERIAL_TEXT: Record<MachineId, { name: string; per: string; machines: readonly string[] }> = {
  squat: { name: 'Bleche', per: 'Kniebeuge', machines: ['Handpresse', 'Stanzpresse', 'Hydraulikpresse', 'Pressenstraße', 'Titanpresse'] },
  jumpingJack: { name: 'Stahl', per: 'Hampelmann', machines: ['Blasebalg', 'Schmelzofen', 'Hochofen', 'Stahlwerk', 'Sonnenofen'] },
  pushup: { name: 'Träger', per: 'Liegestütz', machines: ['Hammer', 'Schmiedehammer', 'Dampfhammer', 'Hydraulikhammer', 'Titanhammer'] },
  plank: { name: 'Strom', per: 'Sekunde Plank', machines: ['Kurbelgenerator', 'Dynamo', 'Turbine', 'Kraftwerk', 'Fusionsreaktor'] },
};
export const machineName = (id: MachineId, tier: number): string => MATERIAL_TEXT[id].machines[tier]!;
export const tierText = (id: MachineId, next: NextTier): string =>
  `${amountText(id, next.set)} am Stück${next.knees ? ' (auch Knie)' : ''}`;

const PROJECT_TEXT: Record<ProjectId, string> = {
  tractor: 'Traktor', locomotive: 'Lokomotive', crane: 'Kran', ship: 'Frachtschiff', plane: 'Flugzeug', rocket: 'Rakete',
};
export function projectName(index: number): string {
  const { id, round } = projectAt(index);
  return PROJECT_TEXT[id] + (round > 0 ? ` ${round + 1}` : '');
}
