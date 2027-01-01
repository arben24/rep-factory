import type { CalibrationIssue } from '../counter/calibration';
import type { CounterStatus, RejectReason, TrackingProblem } from '../counter/types';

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
