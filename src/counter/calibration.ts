import { CONFIG } from '../config';
import { LM } from '../pose/types';
import type { PoseFrame } from '../pose/types';
import { readFloor } from './floor';
import { isVisible, readLegs } from './legs';

export type CalibrationIssue =
  | 'no-person'
  | 'head-hidden'
  | 'feet-hidden'
  | 'too-close'
  | 'too-far'
  | 'not-standing';

/** Prüft ein einzelnes Bild: ganzer Körper sichtbar, Abstand passend, aufrecht stehend? */
export function checkFraming(frame: PoseFrame): CalibrationIssue | null {
  const { image } = frame;
  if (!image) return 'no-person';
  // Wer schon im Liegestütz oder Plank ist, muss nicht erst aufstehen.
  if (readFloor(frame)) return null;

  const nose = image[LM.nose];
  const ankles = [image[LM.leftAnkle], image[LM.rightAnkle]].filter(isVisible);
  if (ankles.length === 0) return 'feet-hidden';
  // Die Nase gilt auch von hinten oder der Seite: hier zählt nur, ob sie im Bild liegt.
  if (!nose || nose.y < 0 || nose.y > 1) return 'head-hidden';

  const height = Math.max(...ankles.map((a) => a.y)) - nose.y;
  const legs = readLegs(frame);
  if (!legs) return 'feet-hidden';
  if (legs.angle < CONFIG.calibration.minStandingAngle) return 'not-standing';
  if (height > CONFIG.calibration.maxBodyHeight) return 'too-close';
  if (height < CONFIG.calibration.minBodyHeight) return 'too-far';
  return null;
}

/** Fertig, sobald die Aufstellung eine kurze Zeit am Stück passt. */
export class Calibration {
  private okSince: number | null = null;
  issue: CalibrationIssue | null = 'no-person';
  done = false;

  /** Gibt genau einmal true zurück, nämlich beim Abschluss. */
  update(frame: PoseFrame): boolean {
    if (this.done) return false;
    this.issue = checkFraming(frame);
    if (this.issue) {
      this.okSince = null;
      return false;
    }
    this.okSince ??= frame.t;
    this.done = frame.t - this.okSince >= CONFIG.calibration.holdMs;
    return this.done;
  }

  reset(): void {
    this.okSince = null;
    this.issue = 'no-person';
    this.done = false;
  }
}
