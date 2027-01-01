import { CONFIG } from '../config';
import type { SquatConfig } from '../config';
import type { PoseFrame } from '../pose/types';
import { SmoothingFilter, clamp01 } from './geometry';
import { readLegs, torsoTilt } from './legs';
import type { LegReading } from './legs';
import type { CounterEvent, CounterStatus, ExerciseCounter, RejectReason } from './types';

/**
 * Zählt Kniebeugen: oben -> unten -> oben.
 *
 * Beim Gehen ist immer ein Bein fast gestreckt, der Mittelwert beider Knie bleibt also hoch.
 * Zusätzlich dürfen die Füße während einer Wiederholung nicht wandern.
 */
export class SquatCounter implements ExerciseCounter {
  private count = 0;
  private phase: CounterStatus['phase'] = 'unknown';
  private angle: number | null = null;
  private problem: CounterStatus['problem'] = null;

  private readonly filter: SmoothingFilter;
  private lastSeen: number | null = null;
  /** Zuletzt aufrechte Haltung, zugleich Startpunkt der nächsten Wiederholung. */
  private standing: { t: number; legs: LegReading } | null = null;
  private lowest = 180;
  private bottom: LegReading | null = null;

  constructor(private readonly config: SquatConfig = CONFIG.squat) {
    this.filter = new SmoothingFilter(config.smoothingMs);
  }

  get status(): CounterStatus {
    const { upAngle, downAngle } = this.config;
    const progress = this.angle === null ? 0 : clamp01((upAngle - this.angle) / (upAngle - downAngle));
    return { count: this.count, phase: this.phase, angle: this.angle, progress, problem: this.problem };
  }

  /** Wie tief es gerade geht: 1 heißt tief. reached bleibt bis zum Aufrichten. */
  get depth(): { now: number; reached: boolean } {
    const { upAngle, deepAngle } = this.config;
    return {
      now: this.angle === null ? 0 : clamp01((upAngle - this.angle) / (upAngle - deepAngle)),
      reached: this.phase === 'down' && this.lowest <= deepAngle,
    };
  }

  reset(): void {
    this.count = 0;
    this.problem = null;
    this.lastSeen = null;
    this.loseTrack();
  }

  update(frame: PoseFrame): CounterEvent | null {
    const legs = readLegs(frame);
    if (!legs) {
      if (this.lastSeen === null || frame.t - this.lastSeen > CONFIG.visibility.graceMs) {
        this.problem = frame.image ? 'legs-hidden' : 'no-person';
        this.loseTrack();
      }
      return null;
    }
    this.lastSeen = frame.t;
    this.problem = null;
    // Auf dem Boden zählt nichts, sonst wäre schon das Hinknien eine Kniebeuge.
    if (torsoTilt(frame.world!) > this.config.maxTilt) {
      this.loseTrack();
      return null;
    }

    const angle = this.filter.next(legs.angle, frame.t);
    this.angle = angle;
    if (angle < this.lowest) {
      this.lowest = angle;
      this.bottom = legs;
    }

    if (angle >= this.config.upAngle) return this.arriveUp(frame.t, legs);
    if (angle <= this.config.downAngle && this.phase === 'up') this.phase = 'down';
    return null;
  }

  private arriveUp(t: number, legs: LegReading): CounterEvent | null {
    const { standing, bottom, lowest, phase } = this;
    this.phase = 'up';
    this.standing = { t, legs };
    this.lowest = 180;
    this.bottom = null;

    if (!standing || !bottom) return null;
    if (phase === 'up') {
      // Nicht tief genug. Beim Umherlaufen soll dieser Hinweis nicht erscheinen.
      const isAttempt = lowest <= this.config.shallowAngle && !this.check(standing, bottom, legs, t);
      return isAttempt ? { type: 'rejected', reason: 'shallow' } : null;
    }
    if (phase !== 'down') return null;

    const reason = this.check(standing, bottom, legs, t);
    if (reason) return { type: 'rejected', reason };
    this.count += 1;
    return { type: 'rep', count: this.count, amount: 1, deep: lowest <= this.config.deepAngle };
  }

  private check(
    start: { t: number; legs: LegReading },
    bottom: LegReading,
    end: LegReading,
    t: number,
  ): RejectReason | null {
    const c = this.config;
    const duration = t - start.t;
    const drift = (legs: LegReading) =>
      Math.hypot(legs.feet.x - start.legs.feet.x, legs.feet.y - start.legs.feet.y) / start.legs.legLength;
    if (Math.max(drift(bottom), drift(end)) > c.maxFootDrift) return 'moved';
    if (bottom.asymmetry > c.maxAsymmetry) return 'asymmetric';
    if (duration < c.minRepMs) return 'too-fast';
    if (duration > c.maxRepMs) return 'too-slow';
    return null;
  }

  private loseTrack(): void {
    this.phase = 'unknown';
    this.angle = null;
    this.standing = null;
    this.lowest = 180;
    this.bottom = null;
    this.filter.reset();
  }
}
