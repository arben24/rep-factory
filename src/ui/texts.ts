import type { CalibrationIssue } from '../counter/calibration';
import { EXERCISE_IDS } from '../counter/types';
import type { CounterStatus, ExerciseId, RejectReason, TrackingProblem } from '../counter/types';
import type { UpgradeId } from '../game/state';
import { CONFIG } from '../config';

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

export const gateText = (gate: { exercises: readonly ExerciseId[]; set: number }): string => {
  const [first] = gate.exercises;
  // Zählen beide Varianten, reicht der kurze Name.
  const exercise = gate.exercises.includes('pushup') ? 'pushup' : first!;
  const also = gate.exercises.includes('kneePushup') ? ' (auch Knie)' : '';
  return `${amountText(exercise, gate.set)} am Stück${also}`;
};

const u = CONFIG.game.upgrades;
const rate = (n: number) => `+${n.toLocaleString('de-DE')} Energie/s`;
export const UPGRADE_TEXT: Record<UpgradeId, { name: string; effect: string }> = {
  crank: { name: 'Kurbelgenerator', effect: rate(u.crank.perSecond) },
  conveyor: { name: 'Förderband', effect: rate(u.conveyor.perSecond) },
  press: { name: 'Stanzpresse', effect: rate(u.press.perSecond) },
  hammer: { name: 'Schmiedehammer', effect: rate(u.hammer.perSecond) },
  furnace: { name: 'Hochofen', effect: rate(u.furnace.perSecond) },
  turbine: { name: 'Turbine', effect: rate(u.turbine.perSecond) },
  gears: { name: 'Getriebe', effect: `+${u.gears.repBonus * 100} % Energie pro Wiederholung` },
  storage: { name: 'Lager', effect: `${u.storage.hours} Stunde länger Produktion ohne dich` },
};
