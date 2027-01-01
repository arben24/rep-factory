import { LANDMARK_COUNT, LM } from '../../src/pose/types';
import type { Point, PoseFrame } from '../../src/pose/types';

/** Kleiner Zufallsgenerator mit festem Startwert, damit Tests reproduzierbar sind. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Body {
  /** Kniewinkel in Grad. */
  left: number;
  right: number;
  /** Seitliche Position der Person in Metern. */
  x?: number;
  visibility?: number;
}

const THIGH = 0.42;
const SHIN = 0.42;
const rad = (deg: number) => (deg * Math.PI) / 180;

/**
 * Einfaches Strichmännchen: 2 m vor einer Hochkant-Kamera, um `turn` Grad gedreht.
 * `noise` ist das Messrauschen in Metern.
 */
export function bodyFrame(
  t: number,
  body: Body,
  { turn = 45, noise = 0, random = seeded(1) }: { turn?: number; noise?: number; random?: () => number } = {},
): PoseFrame {
  const jitter = () => (random() - 0.5) * 2 * noise;
  const visibility = body.visibility ?? 0.95;
  const points: Point[] = Array.from({ length: LANDMARK_COUNT }, () => ({ x: 0, y: 0, z: 0, visibility }));
  const set = (i: number, forward: number, y: number, side: number) => {
    const a = rad(turn);
    points[i] = {
      x: forward * Math.sin(a) + side * Math.cos(a) + jitter(),
      y: y + jitter(),
      z: -forward * Math.cos(a) + side * Math.sin(a) + jitter(),
      visibility,
    };
  };
  const leg = (hip: number, knee: number, ankle: number, angle: number, side: number) => {
    const half = rad((180 - angle) / 2);
    set(hip, 0, 0, side);
    set(knee, THIGH * Math.sin(half), THIGH * Math.cos(half), side);
    set(ankle, 0, (THIGH + SHIN) * Math.cos(half), side);
  };
  leg(LM.leftHip, LM.leftKnee, LM.leftAnkle, body.left, -0.1);
  leg(LM.rightHip, LM.rightKnee, LM.rightAnkle, body.right, 0.1);
  set(LM.nose, 0.1, -0.7, 0);
  set(LM.leftShoulder, 0, -0.5, -0.18);
  set(LM.rightShoulder, 0, -0.5, 0.18);

  // Der tiefste Fuß steht auf dem Boden, die Hüfte sinkt also bei der Kniebeuge.
  const floor = Math.max(points[LM.leftAnkle]!.y, points[LM.rightAnkle]!.y);
  const scale = 1 / 2.5; // 2,5 m Bildhöhe
  const aspect = 0.75;
  const image = points.map((p) => ({
    x: 0.5 + ((p.x + (body.x ?? 0)) * scale) / aspect,
    y: 0.9 + (p.y - floor) * scale,
    z: p.z * scale,
    visibility: p.visibility,
  }));
  return { t, aspect, image, world: points };
}

/** Kniewinkel einer Kniebeuge zum Zeitpunkt phase (0..1): oben -> unten -> oben. */
export const squatAngle = (phase: number, depth: number, top = 172) =>
  top - (top - depth) * 0.5 * (1 - Math.cos(2 * Math.PI * phase));
