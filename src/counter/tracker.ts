import { CONFIG } from '../config';
import type { PoseFrame } from '../pose/types';
import { Calibration } from './calibration';
import { PlankCounter, PushupCounter, readFloor } from './floor';
import { JumpingJackCounter } from './jumpingJack';
import { SetTracker } from './sets';
import { SquatCounter } from './squat';
import type { CounterEvent, ExerciseId, RejectReason, TrackingProblem } from './types';

export type TrackerEvent =
  | { type: 'ready' }
  | { type: 'rep'; exercise: ExerciseId; count: number; amount: number; /** Länge der laufenden Serie. */ set: number }
  | { type: 'rejected'; exercise: ExerciseId; reason: RejectReason };

/** So lange nach einer Armbewegung gehören Hinweise nicht zur Kniebeuge. */
const ARM_ACTIVITY_MS = 1500;

/** Kalibriert einmal und lässt danach alle Zähler gleichzeitig laufen. Die Übung wird dadurch von selbst erkannt. */
export class ExerciseTracker {
  readonly calibration = new Calibration();
  readonly squat = new SquatCounter();
  readonly jumpingJack = new JumpingJackCounter();
  readonly pushup = new PushupCounter();
  readonly plank = new PlankCounter();
  readonly sets = new SetTracker();
  /** Ob auf den Knien trainiert wird, lässt sich im Bild nicht sicher erkennen und wird deshalb eingestellt. */
  kneePushups = true;
  counts: Record<ExerciseId, number> = { squat: 0, jumpingJack: 0, kneePushup: 0, pushup: 0, plank: 0 };
  private armsActiveAt = -Infinity;
  private floorAt = -Infinity;
  private now = 0;

  /** Ist die Person gerade in Stützhaltung? */
  get onFloor(): boolean {
    return this.now - this.floorAt < 1000;
  }

  /** Solange Beine oder Stützhaltung zu sehen sind, geht es weiter. Kurz verdeckte Hände sind kein Problem. */
  get problem(): TrackingProblem | null {
    return this.calibration.done && !this.onFloor ? this.squat.status.problem : null;
  }

  /** Fortschritt der laufenden Bewegung bis zum Zählpunkt, 0 bis 1. */
  get progress(): number {
    if (this.onFloor) return this.plank.holding ? 1 : this.pushup.status.progress;
    return Math.max(this.squat.status.progress, this.jumpingJack.status.progress);
  }

  update(frame: PoseFrame): TrackerEvent | null {
    this.now = frame.t;
    if (!this.calibration.done) return this.calibration.update(frame) ? { type: 'ready' } : null;
    if (readFloor(frame)) this.floorAt = frame.t;

    const jack = this.jumpingJack.update(frame);
    const squat = this.squat.update(frame);
    const pushup = this.pushup.update(frame);
    const plank = this.plank.update(frame);
    if ((this.jumpingJack.status.angle ?? 0) > CONFIG.jumpingJack.armsDown) this.armsActiveAt = frame.t;

    if (pushup) return this.report(pushup, this.kneePushups ? 'kneePushup' : 'pushup', frame.t);
    if (plank) return this.report(plank, 'plank', frame.t);
    if (this.onFloor) return null;
    if (jack) return this.report(jack, 'jumpingJack', frame.t);
    // Beim Hampelmann federn die Knie. Das soll keine Hinweise zur Kniebeuge auslösen.
    const springing = squat?.type === 'rejected' && frame.t - this.armsActiveAt < ARM_ACTIVITY_MS;
    return squat && !springing ? this.report(squat, 'squat', frame.t) : null;
  }

  reset(): void {
    this.calibration.reset();
    for (const counter of [this.squat, this.jumpingJack, this.pushup, this.plank]) counter.reset();
    this.sets.reset();
    this.counts = { squat: 0, jumpingJack: 0, kneePushup: 0, pushup: 0, plank: 0 };
    this.armsActiveAt = this.floorAt = -Infinity;
  }

  private report(event: CounterEvent, exercise: ExerciseId, t: number): TrackerEvent {
    if (event.type === 'rejected') return { ...event, exercise };
    this.counts[exercise] += event.amount;
    return {
      type: 'rep',
      exercise,
      count: this.counts[exercise],
      amount: event.amount,
      set: this.sets.add(exercise, event.amount, t),
    };
  }
}
