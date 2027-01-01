import type { PoseFrame } from '../pose/types';

/** Alle Übungen, die die App zählt. */
export type ExerciseId = 'squat' | 'jumpingJack';

export type RejectReason = 'shallow' | 'too-fast' | 'too-slow' | 'moved' | 'asymmetric' | 'arms-low';

export type CounterEvent =
  | { type: 'rep'; count: number; durationMs: number; depth: number }
  | { type: 'rejected'; reason: RejectReason };

export type TrackingProblem = 'no-person' | 'legs-hidden';

export interface CounterStatus {
  count: number;
  phase: 'unknown' | 'up' | 'down';
  /** Geglätteter Hauptwinkel der Übung, oder null ohne brauchbare Sicht. */
  angle: number | null;
  /** Warum gerade nicht gezählt wird. */
  problem: TrackingProblem | null;
}

/** Gemeinsame Schnittstelle für alle Übungen. */
export interface ExerciseCounter {
  readonly status: CounterStatus;
  update(frame: PoseFrame): CounterEvent | null;
  reset(): void;
}
