import type { ExerciseId } from '../../counter/types';
import { LM } from '../../pose/types';
import type { Figure } from '../scene/worker';

type Joint = readonly [number, number];
type Side = Record<'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle' | 'foot', Joint>;

const mix = (a: Joint, b: Joint, k: number): Joint => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
const shift = ([x, y]: Joint, dx: number, dy = 0): Joint => [x + dx, y + dy];

/** Gelenk zwischen zwei Punkten bei fester Länge beider Hälften. bend wählt die Seite, auf die es ausweicht. */
function joint(a: Joint, b: Joint, length: number, bend: 1 | -1): Joint {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const far = Math.hypot(dx, dy) || 1e-6;
  const out = Math.sqrt(Math.max(0, length ** 2 - (far / 2) ** 2)) * bend;
  return [(a[0] + b[0]) / 2 - (dy / far) * out, (a[1] + b[1]) / 2 + (dx / far) * out];
}

function figure(nose: Joint, left: Side, right: Side, leftIsFar: boolean): Figure {
  const joints: Record<number, Joint> = {
    [LM.nose]: nose,
    [LM.leftShoulder]: left.shoulder, [LM.leftElbow]: left.elbow, [LM.leftWrist]: left.wrist,
    [LM.leftHip]: left.hip, [LM.leftKnee]: left.knee, [LM.leftAnkle]: left.ankle, [LM.leftFoot]: left.foot,
    [LM.rightShoulder]: right.shoulder, [LM.rightElbow]: right.elbow, [LM.rightWrist]: right.wrist,
    [LM.rightHip]: right.hip, [LM.rightKnee]: right.knee, [LM.rightAnkle]: right.ankle, [LM.rightFoot]: right.foot,
  };
  return { at: (i) => joints[i]!, leftIsFar };
}

const LEG = 0.232;
const ARM = 0.15;

/** Schräg von vorn, Hände an der Stange. */
function squat(k: number): Figure {
  const side = (x: number): Side => {
    const shoulder = mix([x * 0.09, 0.78], [0.02 + x * 0.085, 0.53], k);
    const hip = mix([x * 0.06, 0.5], [-0.16 + x * 0.06, 0.29], k);
    const ankle: Joint = [0.01 + x * 0.085, 0.05];
    const wrist = shift(shoulder, x * 0.05, 0.02);
    return { shoulder, elbow: shift(shoulder, x * 0.09, -0.1), wrist, hip, knee: joint(hip, ankle, LEG, 1), ankle, foot: shift(ankle, 0.09, -0.03) };
  };
  return figure(mix([0.03, 0.91], [0.09, 0.655], k), side(1), side(-1), false);
}

/** Von vorn. Die Arme schwingen seitlich nach oben. */
function jack(k: number): Figure {
  const hop = Math.sin(k * Math.PI) * 0.035;
  const angle = (-80 + 150 * k) * (Math.PI / 180);
  const side = (x: number): Side => {
    const shoulder: Joint = [x * 0.1, 0.78 + hop];
    const along = (far: number): Joint => shift(shoulder, x * Math.cos(angle) * far, Math.sin(angle) * far);
    const hip: Joint = [x * 0.065, 0.5 + hop];
    const ankle = mix([x * 0.055, 0.05 + hop], [x * 0.2, 0.06 + hop], k);
    return { shoulder, elbow: along(ARM), wrist: along(ARM * 1.95), hip, knee: mix(hip, ankle, 0.5), ankle, foot: shift(ankle, x * 0.04, -0.03) };
  };
  return figure([0, 0.91 + hop], side(1), side(-1), false);
}

/** Von der Seite, Kopf rechts. high ist die Höhe der Schultern. */
function lying(high: number, forearms: boolean): Figure {
  const ankle: Joint = [-0.5, 0.06];
  const body = 0.73;
  const shoulder: Joint = [ankle[0] + Math.sqrt(body ** 2 - (high - ankle[1]) ** 2), high];
  const side = (dx: number): Side => {
    const s = shift(shoulder, dx);
    const wrist: Joint = forearms ? [s[0] + 0.14, 0.03] : [0.24 + dx, 0.03];
    return {
      shoulder: s, wrist, elbow: forearms ? [s[0] + 0.005, 0.03] : joint(s, wrist, ARM, -1),
      hip: shift(mix(ankle, shoulder, 0.62), dx), knee: shift(mix(ankle, shoulder, 0.31), dx), ankle: shift(ankle, dx), foot: shift(ankle, dx + 0.025, -0.045),
    };
  };
  return figure(shift(shoulder, 0.12, 0.045), side(-0.012), side(0.012), true);
}

/** Haltung einer Übung. drive wie im Training: 0 = Ausgangslage, 1 = tief bzw. offen. */
export function poseOf(exercise: ExerciseId, drive: number): Figure {
  switch (exercise) {
    case 'squat': return squat(drive);
    case 'jumpingJack': return jack(drive);
    case 'kneePushup':
    case 'pushup': return lying(0.32 - 0.19 * drive, false);
    case 'plank': return lying(0.18, true);
  }
}
