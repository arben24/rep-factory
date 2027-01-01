import { CONFIG } from '../config';
import type { PoseFrame } from '../pose/types';
import { Calibration } from './calibration';
import { JumpingJackCounter } from './jumpingJack';
import { SquatCounter } from './squat';
import type { CounterEvent, ExerciseId, TrackingProblem } from './types';

export type TrackerEvent = { type: 'ready' } | (CounterEvent & { exercise: ExerciseId });

/** So lange nach einer Armbewegung gehören Hinweise nicht zur Kniebeuge. */
const ARM_ACTIVITY_MS = 1500;

/** Kalibriert einmal und lässt danach alle Zähler gleichzeitig laufen. Die Übung wird dadurch von selbst erkannt. */
export class ExerciseTracker {
  readonly calibration = new Calibration();
  readonly squat = new SquatCounter();
  readonly jumpingJack = new JumpingJackCounter();
  private armsActiveAt = -Infinity;

  /** Solange Beine zu sehen sind, geht es weiter. Kurz verdeckte Hände sind kein Problem. */
  get problem(): TrackingProblem | null {
    return this.calibration.done ? this.squat.status.problem : null;
  }

  get counts(): Record<ExerciseId, number> {
    return { squat: this.squat.status.count, jumpingJack: this.jumpingJack.status.count };
  }

  update(frame: PoseFrame): TrackerEvent | null {
    if (!this.calibration.done) return this.calibration.update(frame) ? { type: 'ready' } : null;

    const jack = this.jumpingJack.update(frame);
    const squat = this.squat.update(frame);
    if ((this.jumpingJack.status.angle ?? 0) > CONFIG.jumpingJack.armsDown) this.armsActiveAt = frame.t;

    if (jack) return { ...jack, exercise: 'jumpingJack' };
    if (!squat) return null;
    // Beim Hampelmann federn die Knie. Das soll keine Hinweise zur Kniebeuge auslösen.
    if (squat.type === 'rejected' && frame.t - this.armsActiveAt < ARM_ACTIVITY_MS) return null;
    return { ...squat, exercise: 'squat' };
  }

  reset(): void {
    this.calibration.reset();
    this.squat.reset();
    this.jumpingJack.reset();
    this.armsActiveAt = -Infinity;
  }
}
