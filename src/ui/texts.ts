import type { CalibrationIssue } from '../counter/calibration';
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

export const EXERCISE_TEXT: Record<ExerciseId, string> = {
  squat: 'Kniebeugen',
  jumpingJack: 'Hampelmänner',
};

/** Zum Beispiel "1 Kniebeuge und 12 Hampelmänner". */
export const countText = (counts: Record<ExerciseId, number>): string =>
  [
    counts.squat > 0 && `${counts.squat} ${counts.squat === 1 ? 'Kniebeuge' : 'Kniebeugen'}`,
    counts.jumpingJack > 0 && `${counts.jumpingJack} ${counts.jumpingJack === 1 ? 'Hampelmann' : 'Hampelmänner'}`,
  ].filter(Boolean).join(' und ');

const u = CONFIG.game.upgrades;
const rate = (n: number) => `+${n.toLocaleString('de-DE')} Energie pro Sekunde`;
export const UPGRADE_TEXT: Record<UpgradeId, { name: string; effect: string }> = {
  crank: { name: 'Kurbelgenerator', effect: rate(u.crank.perSecond) },
  conveyor: { name: 'Förderband', effect: rate(u.conveyor.perSecond) },
  press: { name: 'Stanzpresse', effect: rate(u.press.perSecond) },
  gears: { name: 'Getriebe', effect: `+${u.gears.repBonus * 100} % Energie pro Wiederholung` },
  storage: { name: 'Lager', effect: `läuft ${u.storage.hours} Stunde länger ohne dich` },
};
