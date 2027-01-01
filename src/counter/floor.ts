import { CONFIG } from '../config';
import type { PushupConfig } from '../config';
import { LM } from '../pose/types';
import type { PoseFrame } from '../pose/types';
import { SmoothingFilter, clamp01, jointAngle } from './geometry';
import { isVisible, torsoTilt } from './legs';
import type { CounterEvent, CounterStatus, ExerciseCounter } from './types';

interface FloorReading {
  elbow: number;
  hip: number;
  /** null, wenn die Füße nicht im Bild sind. Für Liegestütze sind sie nicht nötig. */
  knee: number | null;
  /** Höhe der Schultern über der Stützstelle, als Anteil der Oberkörperlänge. */
  shoulderHeight: number;
}

const SIDES = [
  [LM.leftShoulder, LM.leftElbow, LM.leftWrist, LM.leftHip, LM.leftKnee, LM.leftAnkle],
  [LM.rightShoulder, LM.rightElbow, LM.rightWrist, LM.rightHip, LM.rightKnee, LM.rightAnkle],
] as const;

/**
 * Liest die Stützhaltung aus der besser sichtbaren Körperseite.
 * Die andere Seite ist bei Liegestützen seitlich zur Kamera fast immer verdeckt.
 */
export function readFloor({ image, world, aspect }: PoseFrame): FloorReading | null {
  if (!image || !world || torsoTilt(world) < CONFIG.floor.minTilt) return null;
  const weight = (side: (typeof SIDES)[number]) => Math.min(...side.slice(0, 4).map((i) => image[i]!.visibility));
  const side = weight(SIDES[0]) >= weight(SIDES[1]) ? SIDES[0] : SIDES[1];
  const [shoulder, elbow, wrist, hip, knee, ankle] = side;
  if (![shoulder, elbow, wrist, hip].every((i) => isVisible(image[i]))) return null;
  const angle = (a: number, b: number, c: number) => jointAngle(world[a]!, world[b]!, world[c]!);
  const hipAngle = angle(shoulder, hip, knee);
  if (hipAngle < CONFIG.floor.minHipAngle) return null;
  const s = image[shoulder]!;
  const h = image[hip]!;
  const torso = Math.hypot((s.x - h.x) * aspect, s.y - h.y);
  return {
    elbow: angle(shoulder, elbow, wrist),
    hip: hipAngle,
    knee: isVisible(image[ankle]) ? angle(hip, knee, ankle) : null,
    shoulderHeight: torso === 0 ? 0 : (Math.max(image[wrist]!.y, image[elbow]!.y) - s.y) / torso,
  };
}

/** Zählt Liegestütze: oben -> unten -> oben. Auf den Knien gilt dieselbe Bewegung. */
export class PushupCounter implements ExerciseCounter {
  private count = 0;
  private phase: CounterStatus['phase'] = 'unknown';
  private angle: number | null = null;
  private lastSeen = -Infinity;
  private upAt = 0;
  private lowest = 180;
  private readonly filter: SmoothingFilter;

  constructor(private readonly config: PushupConfig = CONFIG.pushup) {
    this.filter = new SmoothingFilter(config.smoothingMs);
  }

  get status(): CounterStatus {
    const { upAngle, downAngle } = this.config;
    const progress = this.angle === null ? 0 : clamp01((upAngle - this.angle) / (upAngle - downAngle));
    return { count: this.count, phase: this.phase, angle: this.angle, progress, problem: null };
  }

  reset(): void {
    this.count = 0;
    this.loseTrack();
  }

  update(frame: PoseFrame): CounterEvent | null {
    const c = this.config;
    const reading = readFloor(frame);
    if (!reading) {
      if (frame.t - this.lastSeen > CONFIG.visibility.graceMs) this.loseTrack();
      return null;
    }
    this.lastSeen = frame.t;
    const angle = this.filter.next(reading.elbow, frame.t);
    this.angle = angle;
    this.lowest = Math.min(this.lowest, angle);
    if (angle <= c.downAngle && this.phase === 'up') this.phase = 'down';
    if (angle < c.upAngle) return null;

    const { phase, lowest } = this;
    const duration = frame.t - this.upAt;
    this.phase = 'up';
    this.upAt = frame.t;
    this.lowest = 180;
    if (phase === 'up') return lowest <= c.shallowAngle ? { type: 'rejected', reason: 'shallow' } : null;
    if (phase !== 'down') return null;
    if (duration < c.minRepMs) return { type: 'rejected', reason: 'too-fast' };
    if (duration > c.maxRepMs) return { type: 'rejected', reason: 'too-slow' };
    this.count += 1;
    return { type: 'rep', count: this.count, amount: 1 };
  }

  private loseTrack(): void {
    this.phase = 'unknown';
    this.angle = null;
    this.lowest = 180;
    this.filter.reset();
  }
}

/** Zählt gehaltene Sekunden im Unterarmstütz oder im hohen Stütz. */
export class PlankCounter implements ExerciseCounter {
  private count = 0;
  private since: number | null = null;
  private credited = 0;
  private elbowMin = 180;
  private elbowMax = 0;
  private lastSeen = -Infinity;
  private elbow: number | null = null;
  private progress = 0;

  get status(): CounterStatus {
    return {
      count: this.count,
      phase: this.since === null ? 'unknown' : 'up',
      angle: this.elbow,
      progress: this.progress,
      problem: null,
    };
  }

  /** Wird gerade wirklich gehalten und gezählt? */
  get holding(): boolean {
    return this.credited > 0;
  }

  reset(): void {
    this.count = 0;
    this.stop();
  }

  update(frame: PoseFrame): CounterEvent | null {
    const c = CONFIG.plank;
    const r = readFloor(frame);
    const straight =
      r !== null && r.hip >= c.minHipAngle && (r.knee === null || r.knee >= c.minKneeAngle) && r.shoulderHeight >= c.minShoulderHeight;
    if (!straight) {
      if (frame.t - this.lastSeen > CONFIG.visibility.graceMs) this.stop();
      return null;
    }
    this.lastSeen = frame.t;
    this.elbow = r.elbow;
    this.elbowMin = Math.min(this.elbowMin, r.elbow);
    this.elbowMax = Math.max(this.elbowMax, r.elbow);
    if (this.elbowMax - this.elbowMin > c.maxElbowChange) this.stop();
    if (this.since === null) {
      this.since = frame.t;
      this.elbowMin = this.elbowMax = r.elbow;
      return null;
    }
    const held = frame.t - this.since;
    this.progress = clamp01(held / c.startMs);
    if (held < c.startMs) return null;
    const amount = Math.floor(held / 1000) - this.credited;
    if (amount === 0) return null;
    this.credited += amount;
    this.count += amount;
    return { type: 'rep', count: this.count, amount };
  }

  private stop(): void {
    this.since = null;
    this.credited = 0;
    this.elbow = null;
    this.progress = 0;
    this.elbowMin = 180;
    this.elbowMax = 0;
  }
}
