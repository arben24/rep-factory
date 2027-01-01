import { CONFIG } from '../config';
import type { ExerciseId } from './types';

const T = CONFIG.tempo;

/** Misst den Schwung: 0 = Stillstand oder erste Wiederholung, 1 = gleichmäßig im Zieltempo. */
export class TempoMeter {
  private exercise: ExerciseId | null = null;
  private lastT = 0;
  private level = 0;

  add(exercise: ExerciseId, set: number, t: number): number {
    if (exercise === 'plank') {
      this.level = Math.min(1, (set * 1000) / T.plankFullMs);
    } else {
      const decayed = this.current(t);
      const sameSet = this.exercise === exercise && set > 1;
      const ratio = sameSet ? Math.min(1, T.targetMs[exercise] / Math.max(1, t - this.lastT)) : 0;
      this.level = sameSet ? decayed + (ratio - decayed) * T.response : 0;
    }
    this.exercise = exercise;
    this.lastT = t;
    return this.level;
  }

  /** Schwung jetzt, nach einer Pause abgeklungen. */
  current(t: number): number {
    if (this.exercise === null) return 0;
    const grace = (this.exercise === 'plank' ? 1500 : T.targetMs[this.exercise]) * T.graceFactor;
    return this.level * Math.exp(-Math.max(0, t - this.lastT - grace) / T.decayMs);
  }

  reset(): void {
    this.exercise = null;
    this.level = 0;
  }
}
