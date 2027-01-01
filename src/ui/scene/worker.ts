import { LM } from '../../pose/types';
import type { Point, PoseFrame } from '../../pose/types';
import { disc, line } from './canvas';
import type { Ctx } from './canvas';

type Joint = readonly [x: number, y: number];
/** Körperhaltung in Körpergrößen: x nach rechts, y nach oben, Boden bei 0. */
export interface Figure { at: (landmark: number) => Joint; leftIsFar: boolean }

const DRAWN = [
  LM.nose, LM.leftShoulder, LM.rightShoulder, LM.leftElbow, LM.rightElbow, LM.leftWrist, LM.rightWrist,
  LM.leftHip, LM.rightHip, LM.leftKnee, LM.rightKnee, LM.leftAnkle, LM.rightAnkle, LM.leftFoot, LM.rightFoot,
] as const;

/** Übersetzt erkannte Haltungen in die Spielfigur: gespiegelt, geglättet und auf den Boden gestellt. */
export class WorkerPose {
  private height: number | null = null;
  private centre: number | null = null;
  private floor: number | null = null;
  private joints = new Map<number, [number, number]>();
  private leftIsFar = false;
  private lastT = 0;

  update(frame: PoseFrame): void {
    const { image, world, aspect, t } = frame;
    if (!image || !world) return;
    const dt = Math.min(200, Math.max(1, t - this.lastT));
    this.lastT = t;
    const x = (p: Point) => -p.x * aspect; // gespiegelt, wie vor einem Spiegel
    const body = bodyHeight(world);
    // Maßstab: echte Körpergröße in Metern gegen die Größe im Bild, unabhängig von der Haltung.
    const scale = imageScale(image, world, aspect) * body;
    this.height = this.height === null ? scale : this.height + (scale - this.height) * (1 - Math.exp(-dt / 1200));

    const lowest = Math.max(...[LM.leftAnkle, LM.rightAnkle, LM.leftFoot, LM.rightFoot].map((i) => image[i]!.y));
    // Der Boden folgt nach unten sofort und nach oben langsam. So bleiben Sprünge sichtbar.
    this.floor = this.floor === null || lowest > this.floor ? lowest : this.floor + (lowest - this.floor) * (1 - Math.exp(-dt / 900));
    const middle = (x(image[LM.leftShoulder]!) + x(image[LM.rightShoulder]!) + 2 * x(image[LM.leftHip]!) + x(image[LM.leftAnkle]!) + x(image[LM.rightAnkle]!)) / 6;
    this.centre = this.centre === null ? middle : this.centre + (middle - this.centre) * (1 - Math.exp(-dt / 500));

    const k = 1 - Math.exp(-dt / 35);
    for (const i of DRAWN) {
      const target: [number, number] = [(x(image[i]!) - this.centre) / this.height, (this.floor - image[i]!.y) / this.height];
      const old = this.joints.get(i);
      this.joints.set(i, old ? [old[0] + (target[0] - old[0]) * k, old[1] + (target[1] - old[1]) * k] : target);
    }
    this.leftIsFar = world[LM.leftShoulder]!.z + world[LM.leftHip]!.z > world[LM.rightShoulder]!.z + world[LM.rightHip]!.z;
  }

  get figure(): Figure | null {
    if (this.joints.size === 0) return null;
    return { at: (i) => this.joints.get(i)!, leftIsFar: this.leftIsFar };
  }

  reset(): void {
    this.height = this.centre = this.floor = null;
    this.joints.clear();
  }
}

/** Verschiebt und verkleinert die Figur so weit, dass sie zwischen left und right passt, z. B. im Liegestütz. */
export function fitWorker(f: Figure, size: number, left: number, right: number): { x: number; size: number } {
  const xs = DRAWN.map((i) => f.at(i)[0]);
  const margin = 0.13; // Kopf mit Helm und Hände ragen über die Gelenke hinaus
  const min = Math.min(...xs) - margin;
  const max = Math.max(...xs) + margin;
  const fitted = Math.min(size, (right - left) / (max - min));
  const x = Math.min(right - max * fitted, Math.max(left - min * fitted, (left + right) / 2));
  return { x, size: fitted };
}

const length3 = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
function segments(points: Point[], measure: (a: Point, b: Point) => number): number {
  const leg = (h: number, k: number, a: number) => measure(points[h]!, points[k]!) + measure(points[k]!, points[a]!);
  const torso = measure(points[LM.leftShoulder]!, points[LM.leftHip]!) + measure(points[LM.rightShoulder]!, points[LM.rightHip]!);
  return (leg(LM.leftHip, LM.leftKnee, LM.leftAnkle) + leg(LM.rightHip, LM.rightKnee, LM.rightAnkle) + torso) / 2;
}
/** Bein und Oberkörper ergeben etwa drei Viertel der Körpergröße. */
const bodyHeight = (world: Point[]) => segments(world, length3) / 0.76;
/** Bildeinheiten pro Meter in der Bildebene. */
const imageScale = (image: Point[], world: Point[], aspect: number) =>
  segments(image, (a, b) => Math.hypot((a.x - b.x) * aspect, a.y - b.y)) /
  Math.max(0.2, segments(world, (a, b) => Math.hypot(a.x - b.x, a.y - b.y)));

/** Ruhige Haltung für die Fabrikansicht: der Arbeiter dreht an der Kurbel oder ruht sich aus. */
export function idleFigure(t: number, resting: boolean): Figure {
  const s = Math.sin(t * 1.6);
  const breathe = s * 0.006;
  const joints: Record<number, Joint> = resting
    ? {
        [LM.nose]: [-0.2, 0.5 + breathe], [LM.leftShoulder]: [-0.16, 0.37 + breathe], [LM.rightShoulder]: [-0.19, 0.37 + breathe],
        [LM.leftElbow]: [-0.06, 0.26], [LM.rightElbow]: [-0.12, 0.24], [LM.leftWrist]: [0.08, 0.27], [LM.rightWrist]: [0.02, 0.2],
        [LM.leftHip]: [-0.16, 0.08], [LM.rightHip]: [-0.18, 0.08], [LM.leftKnee]: [0.06, 0.27], [LM.rightKnee]: [0.08, 0.1],
        [LM.leftAnkle]: [0.15, 0.04], [LM.rightAnkle]: [0.3, 0.05], [LM.leftFoot]: [0.22, 0.02], [LM.rightFoot]: [0.35, 0.09],
      }
    : {
        [LM.nose]: [0.02, 0.91 + breathe], [LM.leftShoulder]: [0.11, 0.78 + breathe], [LM.rightShoulder]: [-0.1, 0.78 + breathe],
        [LM.leftElbow]: [0.19, 0.63], [LM.rightElbow]: [-0.19, 0.64], [LM.leftWrist]: [0.12, 0.52 + breathe], [LM.rightWrist]: [-0.1, 0.52 + breathe],
        [LM.leftHip]: [0.07, 0.5], [LM.rightHip]: [-0.07, 0.5], [LM.leftKnee]: [0.09, 0.27], [LM.rightKnee]: [-0.09, 0.27],
        [LM.leftAnkle]: [0.1, 0.05], [LM.rightAnkle]: [-0.1, 0.05], [LM.leftFoot]: [0.16, 0.02], [LM.rightFoot]: [-0.15, 0.02],
      };
  return { at: (i) => joints[i]!, leftIsFar: false };
}

const SUIT = '#3f84dd';
const SUIT_FAR = '#2b5fa6';
const SHIRT = '#f0e6d2';
const SHIRT_FAR = '#c9bda5';
const SKIN = '#e9b58d';
const SKIN_FAR = '#c48f69';
const BOOT = '#4a3728';
const HELMET = '#ffb224';

/** Zeichnet den Arbeiter. size ist die Körpergröße in Pixeln, strength (0 bis 1) macht ihn kräftiger. */
export function drawWorker(ctx: Ctx, f: Figure, x: number, floorY: number, size: number, strength: number): void {
  const p = (i: number): Joint => {
    const [jx, jy] = f.at(i);
    return [x + jx * size, floorY - jy * size];
  };
  const arm = size * (0.056 + 0.03 * strength);
  const leg = size * (0.082 + 0.022 * strength);
  const limb = (left: boolean) => {
    const far = left === f.leftIsFar;
    const [shoulder, elbow, wrist] = left
      ? [LM.leftShoulder, LM.leftElbow, LM.leftWrist] : [LM.rightShoulder, LM.rightElbow, LM.rightWrist];
    const [hip, knee, ankle, foot] = left
      ? [LM.leftHip, LM.leftKnee, LM.leftAnkle, LM.leftFoot] : [LM.rightHip, LM.rightKnee, LM.rightAnkle, LM.rightFoot];
    return {
      leg: () => {
        line(ctx, [p(hip), p(knee), p(ankle)], leg, far ? SUIT_FAR : SUIT);
        line(ctx, [p(ankle), p(foot)], leg * 0.85, BOOT);
      },
      arm: () => {
        line(ctx, [p(shoulder), p(elbow)], arm * 1.15, far ? SHIRT_FAR : SHIRT);
        line(ctx, [p(elbow), p(wrist)], arm * 0.9, far ? SKIN_FAR : SKIN);
        disc(ctx, ...p(wrist), arm * 0.72, far ? '#b98b2a' : '#e0a92f');
      },
    };
  };
  const far = limb(f.leftIsFar);
  const near = limb(!f.leftIsFar);
  far.arm();
  far.leg();

  // Oberkörper: Hemd, darüber Latzhose
  const [ls, rs, lh, rh] = [p(LM.leftShoulder), p(LM.rightShoulder), p(LM.leftHip), p(LM.rightHip)];
  const width = size * (0.1 + 0.035 * strength);
  const shape = (a: Joint, b: Joint, c: Joint, d: Joint, color: string, stroke: number) => {
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineWidth = stroke;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(...a);
    for (const q of [b, c, d]) ctx.lineTo(...q);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };
  const mix = (a: Joint, b: Joint, k: number): Joint => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  // Die Kopfachse zeigt von den Schultern zur Nase, aber nie unnatürlich weit vom Rücken weg.
  const neck = mix(ls, rs, 0.5);
  const nose = p(LM.nose);
  const hips = mix(lh, rh, 0.5);
  const spine = Math.atan2(neck[1] - hips[1], neck[0] - hips[0]);
  const towards = Math.atan2(nose[1] - neck[1], nose[0] - neck[0]);
  const turn = Math.atan2(Math.sin(towards - spine), Math.cos(towards - spine));
  const angle = spine + Math.max(-0.7, Math.min(0.7, turn));
  const r = size * 0.072;
  const head: Joint = [neck[0] + Math.cos(angle) * size * 0.135, neck[1] + Math.sin(angle) * size * 0.135];
  line(ctx, [neck, head], size * 0.055, SKIN_FAR);
  shape(ls, rs, rh, lh, SHIRT, width);
  shape(mix(ls, lh, 0.42), mix(rs, rh, 0.42), rh, lh, SUIT, width * 0.96);
  near.leg();

  // Kopf mit Helm
  disc(ctx, ...head, r, SKIN);
  ctx.save();
  ctx.translate(...head);
  ctx.rotate(angle + Math.PI / 2);
  ctx.fillStyle = HELMET;
  ctx.beginPath();
  ctx.arc(0, -r * 0.15, r * 1.12, Math.PI, 0);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-r * 1.4, -r * 0.28, r * 2.8, r * 0.26, r * 0.13);
  ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.roundRect(-r * 0.16, -r * 1.3, r * 0.32, r * 0.95, r * 0.15);
  ctx.fill();
  ctx.fillStyle = '#2a211b';
  disc(ctx, -r * 0.33, r * 0.22, r * 0.11, '#2a211b');
  disc(ctx, r * 0.33, r * 0.22, r * 0.11, '#2a211b');
  ctx.restore();
  near.arm();
}
