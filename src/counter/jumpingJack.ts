import { CONFIG } from '../config';
import type { JumpingJackConfig } from '../config';
import { LM } from '../pose/types';
import type { PoseFrame } from '../pose/types';
import { SmoothingFilter, clamp01, jointAngle } from './geometry';
import { isVisible } from './legs';
import type { CounterEvent, CounterStatus, ExerciseCounter } from './types';

interface JackReading {
  /** Kleinerer der beiden Armwinkel: beide Arme müssen nach oben. */
  arms: number;
  /** Fußabstand als Anteil der Beinlänge. */
  feet: number;
}

const POINTS = [
  LM.leftShoulder, LM.rightShoulder, LM.leftWrist, LM.rightWrist,
  LM.leftHip, LM.rightHip, LM.leftAnkle, LM.rightAnkle,
] as const;

/** Wertet die Bildebene aus, denn Hampelmänner finden fast nur seitlich statt. */
export function readJack({ image, aspect }: PoseFrame): JackReading | null {
  if (!image || !POINTS.every((i) => isVisible(image[i]))) return null;
  const at = (i: number) => ({ ...image[i]!, x: image[i]!.x * aspect, z: 0 });
  const [ls, rs, lw, rw, lh, rh, la, ra] = POINTS.map(at) as [P, P, P, P, P, P, P, P];
  const legLength = (Math.hypot(lh.x - la.x, lh.y - la.y) + Math.hypot(rh.x - ra.x, rh.y - ra.y)) / 2;
  if (legLength === 0) return null;
  return {
    arms: Math.min(jointAngle(lh, ls, lw), jointAngle(rh, rs, rw)),
    feet: Math.abs(la.x - ra.x) / legLength,
  };
}
type P = { x: number; y: number; z: number; visibility: number };

/** Zählt Hampelmänner: geschlossen -> offen -> geschlossen. Auch die Variante mit Schritten statt Sprüngen. */
export class JumpingJackCounter implements ExerciseCounter {
  private count = 0;
  private phase: CounterStatus['phase'] = 'unknown';
  private arms: number | null = null;
  private problem: CounterStatus['problem'] = null;
  private readonly armFilter: SmoothingFilter;
  private readonly feetFilter: SmoothingFilter;
  private lastSeen: number | null = null;
  private closedAt = 0;
  /** Höchster Armwinkel bei offenen Füßen seit der letzten geschlossenen Haltung. */
  private attempt = 0;

  constructor(private readonly config: JumpingJackConfig = CONFIG.jumpingJack) {
    this.armFilter = new SmoothingFilter(config.smoothingMs);
    this.feetFilter = new SmoothingFilter(config.smoothingMs);
  }

  /** phase "down" heißt hier geschlossen, "up" offen. angle ist der Armwinkel. */
  get status(): CounterStatus {
    return { count: this.count, phase: this.phase, angle: this.arms, progress: clamp01(((this.arms ?? 0) - this.config.armsDown) / (this.config.armsUp - this.config.armsDown)), problem: this.problem };
  }

  reset(): void {
    this.count = 0;
    this.problem = null;
    this.lastSeen = null;
    this.loseTrack();
  }

  update(frame: PoseFrame): CounterEvent | null {
    const c = this.config;
    const reading = readJack(frame);
    if (!reading) {
      if (this.lastSeen === null || frame.t - this.lastSeen > CONFIG.visibility.graceMs) {
        this.problem = frame.image ? 'legs-hidden' : 'no-person';
        this.loseTrack();
      }
      return null;
    }
    this.lastSeen = frame.t;
    this.problem = null;
    const arms = this.armFilter.next(reading.arms, frame.t);
    const feet = this.feetFilter.next(reading.feet, frame.t);
    this.arms = arms;

    if (arms <= c.armsDown && feet <= c.feetTogether) return this.close(frame.t);
    if (this.phase === 'down') {
      if (feet >= c.feetApart) this.attempt = Math.max(this.attempt, arms);
      if (arms >= c.armsUp && feet >= c.feetApart) this.phase = 'up';
    }
    return null;
  }

  private close(t: number): CounterEvent | null {
    const c = this.config;
    const { phase, attempt } = this;
    const duration = t - this.closedAt;
    this.phase = 'down';
    this.closedAt = t;
    this.attempt = 0;
    if (phase === 'down') {
      return attempt >= c.armsAttempt ? { type: 'rejected', reason: 'arms-low' } : null;
    }
    if (phase !== 'up') return null;
    if (duration < c.minRepMs) return { type: 'rejected', reason: 'too-fast' };
    if (duration > c.maxRepMs) return { type: 'rejected', reason: 'too-slow' };
    this.count += 1;
    return { type: 'rep', count: this.count, amount: 1 };
  }

  private loseTrack(): void {
    this.phase = 'unknown';
    this.arms = null;
    this.attempt = 0;
    this.armFilter.reset();
    this.feetFilter.reset();
  }
}
