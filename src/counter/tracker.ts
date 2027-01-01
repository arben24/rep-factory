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
  | { type: 'rep'; exercise: ExerciseId; count: number; amount: number; /** Länge der laufenden Serie. */ set: number; /** Davon zuletzt tief in Folge, 0 wenn diese Wiederholung nicht tief war. */ deepSet: number }
  | { type: 'rejected'; exercise: ExerciseId; reason: RejectReason };

/** So lange nach einer Armbewegung gehören Hinweise nicht zur Kniebeuge. */
const ARM_ACTIVITY_MS = 1500;
/** So lange nach einem offenen Hampelmann kann eine Kniebewegung nur Federn sein. */
const JACK_ACTIVITY_MS = 1200;
/** Ab hier gilt das Beugen als begonnene Kniebeuge. */
const SQUAT_STARTED = 0.35;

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
  private jackOpenAt = -Infinity;
  private focus: ExerciseId = 'squat';
  /** Übung, die das geführte Training gerade erwartet. Hilft nur der Anzeige, gezählt wird immer alles. */
  expected: ExerciseId | null = null;
  private now = 0;
  private deepSet = 0;

  /** Ist die Person gerade in Stützhaltung? */
  get onFloor(): boolean {
    return this.now - this.floorAt < 1000;
  }

  /** Solange Beine oder Stützhaltung zu sehen sind, geht es weiter. Kurz verdeckte Hände sind kein Problem. */
  get problem(): TrackingProblem | null {
    return this.calibration.done && !this.onFloor ? this.squat.status.problem : null;
  }

  /** Übung, die gerade gemacht wird, und wie weit die Bewegung ist (0 bis 1). Treibt die Maschine live an. */
  get live(): { exercise: ExerciseId; drive: number } {
    const counter = {
      squat: this.squat, jumpingJack: this.jumpingJack, kneePushup: this.pushup, pushup: this.pushup, plank: this.plank,
    }[this.focus];
    return { exercise: this.focus, drive: this.calibration.done ? counter.status.progress : 0 };
  }

  private updateFocus(t: number): void {
    const pushup = this.kneePushups ? 'kneePushup' : 'pushup';
    if (this.onFloor) {
      this.focus = this.plank.holding || this.expected === 'plank' ? 'plank' : pushup;
      return;
    }
    if (this.jumpingJack.status.phase === 'up') {
      this.jackOpenAt = t;
      this.focus = 'jumpingJack';
    } else if (this.squat.status.progress > SQUAT_STARTED && t - this.jackOpenAt > JACK_ACTIVITY_MS) this.focus = 'squat';
  }

  /** Zeigt schon vor der ersten Bewegung die passende Maschine. */
  expect(exercise: ExerciseId | null): void {
    if (exercise === this.expected) return;
    this.expected = exercise;
    if (exercise) this.focus = exercise;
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

    this.updateFocus(frame.t);

    if (pushup) return this.report(pushup, this.kneePushups ? 'kneePushup' : 'pushup', frame.t);
    if (plank) return this.report(plank, 'plank', frame.t);
    if (this.onFloor) return null;
    if (jack) return this.report(jack, 'jumpingJack', frame.t);
    // Beim Hampelmann federn die Knie. Das soll keine Hinweise zur Kniebeuge auslösen.
    const springing = squat?.type === 'rejected' && frame.t - this.armsActiveAt < ARM_ACTIVITY_MS;
    return squat && !springing ? this.report(squat, 'squat', frame.t) : null;
  }

  /** Vergisst halbe Bewegungen, zum Beispiel nach einer Pause. Gezähltes und Serien bleiben. */
  interrupt(): void {
    for (const counter of [this.squat, this.jumpingJack, this.pushup, this.plank]) counter.reset();
    this.armsActiveAt = this.floorAt = this.jackOpenAt = -Infinity;
  }

  reset(): void {
    this.calibration.reset();
    this.interrupt();
    this.sets.reset();
    this.counts = { squat: 0, jumpingJack: 0, kneePushup: 0, pushup: 0, plank: 0 };
    this.focus = this.expected ?? 'squat';
  }

  private report(event: CounterEvent, exercise: ExerciseId, t: number): TrackerEvent {
    if (event.type === 'rejected') return { ...event, exercise };
    this.counts[exercise] += event.amount;
    const set = this.sets.add(exercise, event.amount, t);
    if (exercise === 'squat') this.deepSet = !event.deep ? 0 : set === event.amount ? 1 : this.deepSet + 1;
    return {
      type: 'rep',
      exercise,
      count: this.counts[exercise],
      amount: event.amount,
      set,
      deepSet: exercise === 'squat' ? this.deepSet : 0,
    };
  }
}
