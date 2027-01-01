import { CONFIG } from '../config';
import type { ExerciseId } from './types';

/** Zählt Serien "am Stück". Eine zu lange Pause beginnt eine neue Serie. */
export class SetTracker {
  private readonly sets = new Map<ExerciseId, { size: number; t: number }>();

  add(exercise: ExerciseId, amount: number, t: number): number {
    const size = this.current(exercise, t) + amount;
    this.sets.set(exercise, { size, t });
    return size;
  }

  current(exercise: ExerciseId, t: number): number {
    const set = this.sets.get(exercise);
    return set && t - set.t <= CONFIG.setPauseMs[exercise] ? set.size : 0;
  }

  reset(): void {
    this.sets.clear();
  }
}
