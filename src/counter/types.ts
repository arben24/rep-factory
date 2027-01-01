import type { PoseFrame } from '../pose/types';

/** Alle Übungen, die die App zählt. */
export type ExerciseId = 'squat' | 'jumpingJack' | 'kneePushup' | 'pushup' | 'plank';
export const EXERCISE_IDS: readonly ExerciseId[] = ['squat', 'jumpingJack', 'kneePushup', 'pushup', 'plank'];

export type RejectReason = 'shallow' | 'too-fast' | 'too-slow' | 'moved' | 'asymmetric' | 'arms-low';

export type CounterEvent =
  | { type: 'rep'; count: number; /** 1, beim Plank die neuen Sekunden. */ amount: number; /** Kniebeuge mit waagerechten Oberschenkeln. */ deep?: boolean }
  | { type: 'rejected'; reason: RejectReason };

export type TrackingProblem = 'no-person' | 'legs-hidden';

export interface CounterStatus {
  count: number;
  phase: 'unknown' | 'up' | 'down';
  /** Geglätteter Hauptwinkel der Übung, oder null ohne brauchbare Sicht. */
  angle: number | null;
  /** Wie weit die Bewegung bis zum Zählpunkt ist, 0 bis 1. */
  progress: number;
  /** Warum gerade nicht gezählt wird. */
  problem: TrackingProblem | null;
}

/** Gemeinsame Schnittstelle für alle Übungen. */
export interface ExerciseCounter {
  readonly status: CounterStatus;
  update(frame: PoseFrame): CounterEvent | null;
  reset(): void;
}
