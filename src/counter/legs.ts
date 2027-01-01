import { CONFIG } from '../config';
import { LM } from '../pose/types';
import type { Point, PoseFrame } from '../pose/types';
import { jointAngle } from './geometry';

export interface LegReading {
  /** Kniewinkel, Mittelwert beider Beine, gewichtet nach Sichtbarkeit. */
  angle: number;
  /** Unterschied zwischen beiden Knien, 0 wenn nur ein Bein gut sichtbar ist. */
  asymmetry: number;
  /** Mittelpunkt der Füße im Bild, in Einheiten der Bildhöhe. */
  feet: { x: number; y: number };
  /** Abstand Hüfte zu Knöchel im Bild, in Einheiten der Bildhöhe. */
  legLength: number;
}

/** Neigung des Oberkörpers gegen die Senkrechte in Grad: 0 = aufrecht, 90 = waagerecht. */
export function torsoTilt(world: Point[]): number {
  const mid = (axis: 'x' | 'y' | 'z', a: number, b: number) => (world[a]![axis] + world[b]![axis]) / 2;
  const along = (axis: 'x' | 'y' | 'z') =>
    mid(axis, LM.leftShoulder, LM.rightShoulder) - mid(axis, LM.leftHip, LM.rightHip);
  return (Math.atan2(Math.hypot(along('x'), along('z')), -along('y')) * 180) / Math.PI;
}

const LEGS = [
  [LM.leftHip, LM.leftKnee, LM.leftAnkle],
  [LM.rightHip, LM.rightKnee, LM.rightAnkle],
] as const;

const isInFrame = (p: Point) => {
  const m = CONFIG.visibility.frameMargin;
  return p.x >= -m && p.x <= 1 + m && p.y >= -m && p.y <= 1 + m;
};

export function isVisible(p: Point | undefined): p is Point {
  return p !== undefined && p.visibility >= CONFIG.visibility.min && isInFrame(p);
}

/**
 * Liest beide Beine aus. Gibt null zurück, wenn kein Bein gut sichtbar ist.
 *
 * Schräg zur Kamera ist das hintere Bein oft halb verdeckt und seine Sichtbarkeit schwankt um
 * den Grenzwert. Es zählt deshalb mit fließendem Gewicht mit, statt an- und auszugehen.
 */
export function readLegs(frame: PoseFrame): LegReading | null {
  const { image, world, aspect } = frame;
  if (!image || !world) return null;

  const legs = LEGS.map(([hip, knee, ankle]) => {
    const points = [image[hip]!, image[knee]!, image[ankle]!] as const;
    const [h, , a] = points;
    return {
      weight: points.every(isInFrame) ? Math.min(...points.map((p) => p.visibility)) : 0,
      angle: jointAngle(world[hip]!, world[knee]!, world[ankle]!),
      footX: a.x * aspect,
      footY: a.y,
      length: Math.hypot((h.x - a.x) * aspect, h.y - a.y),
    };
  });
  const clear = legs.filter((leg) => leg.weight >= CONFIG.visibility.min);
  if (clear.length === 0) return null;

  const total = legs.reduce((sum, leg) => sum + leg.weight, 0);
  const mean = (key: 'angle' | 'footX' | 'footY' | 'length') =>
    legs.reduce((sum, leg) => sum + leg[key] * leg.weight, 0) / total;
  return {
    angle: mean('angle'),
    asymmetry: clear.length === 2 ? Math.abs(clear[0]!.angle - clear[1]!.angle) : 0,
    feet: { x: mean('footX'), y: mean('footY') },
    legLength: mean('length'),
  };
}
