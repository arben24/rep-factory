import { MACHINE_IDS } from '../../game/state';
import type { MachineId, Materials, ProjectId } from '../../game/state';
import type { Ctx } from './canvas';

type Pt = readonly [number, number];
type Shape =
  | { kind: 'box'; at: readonly [x: number, y: number, w: number, h: number, radius?: number] }
  | { kind: 'disc'; at: readonly [x: number, y: number, r: number] }
  | { kind: 'poly'; at: readonly Pt[] }
  | { kind: 'line'; at: readonly Pt[]; width: number };
interface Piece { material: MachineId; color: string; shape: Shape }

const piece = (material: MachineId) => ({
  box: (color: string, ...at: [number, number, number, number, number?]): Piece => ({ material, color, shape: { kind: 'box', at } }),
  disc: (color: string, ...at: [number, number, number]): Piece => ({ material, color, shape: { kind: 'disc', at } }),
  poly: (color: string, ...at: Pt[]): Piece => ({ material, color, shape: { kind: 'poly', at } }),
  line: (color: string, width: number, ...at: Pt[]): Piece => ({ material, color, shape: { kind: 'line', at, width } }),
});
const sheet = piece('squat');
const steel = piece('jumpingJack');
const beam = piece('pushup');
const power = piece('plank');

const IRON = '#56616e';
const DARK = '#2d353f';
const SILVER = '#aab6c3';
const BEAM = '#e0a02c';
const LIGHT = '#fff0a8';
const GLASS = '#8fe3ff';

/** Zeichenfläche je Projekt: 100 breit, 60 hoch, Boden bei 60. Reihenfolge = von hinten nach vorn. */
const PIECES: Record<ProjectId, Piece[]> = {
  tractor: [
    beam.line(BEAM, 3, [18, 28], [18, 9]), beam.line(BEAM, 3, [46, 28], [44, 9]),
    power.box(GLASS, 21, 11, 21, 17, 1),
    sheet.box('#3c9d54', 12, 5, 38, 5, 2),
    beam.box(BEAM, 20, 39, 60, 6, 2),
    steel.line(IRON, 4, [66, 26], [66, 11]),
    sheet.box('#46b562', 44, 24, 40, 16, 4),
    sheet.poly('#3c9d54', [12, 40], [14, 30], [24, 25], [38, 25], [46, 34], [46, 40]),
    steel.disc(DARK, 28, 43, 17), steel.disc(SILVER, 28, 43, 7),
    steel.disc(DARK, 75, 50, 10), steel.disc(SILVER, 75, 50, 4),
    power.disc(LIGHT, 84, 30, 3),
  ],
  locomotive: [
    steel.poly(IRON, [68, 23], [71, 8], [79, 8], [76, 23]),
    sheet.box('#c8473d', 34, 21, 52, 20, 9),
    steel.box(IRON, 50, 15, 9, 8, 3),
    sheet.box('#a83930', 10, 11, 25, 31, 2),
    sheet.box('#7c2922', 6, 6, 33, 6, 2),
    power.box(GLASS, 15, 16, 15, 11, 1),
    beam.box(BEAM, 6, 40, 84, 6, 1),
    beam.poly(BEAM, [86, 44], [97, 58], [84, 58]),
    steel.disc(DARK, 22, 50, 10), steel.disc(DARK, 44, 50, 10), steel.disc(DARK, 66, 50, 10),
    beam.line(SILVER, 3, [22, 51], [66, 51]),
    power.disc(LIGHT, 88, 26, 4),
  ],
  crane: [
    beam.box(BEAM, 30, 12, 8, 36), beam.line(BEAM, 1.6, [34, 2], [8, 12]), beam.line(BEAM, 1.6, [34, 2], [88, 12]),
    beam.box(BEAM, 4, 11, 92, 4, 1),
    steel.box(IRON, 5, 15, 14, 11, 1),
    steel.line(SILVER, 1.6, [76, 15], [76, 32]),
    sheet.box('#3f84dd', 64, 32, 24, 13, 1),
    sheet.box('#5aa2f5', 38, 15, 13, 11, 2),
    power.box(GLASS, 42, 17, 7, 6, 1),
    sheet.box('#3f84dd', 20, 42, 28, 12, 2),
    steel.box(DARK, 14, 53, 42, 7, 2),
    power.disc('#ff6b5e', 34, 3, 2.6), power.disc(LIGHT, 92, 17, 2.8),
  ],
  ship: [
    steel.poly(IRON, [26, 15], [28, 3], [37, 3], [37, 15]),
    beam.line(BEAM, 3, [68, 38], [68, 8]), beam.line(BEAM, 2.4, [68, 12], [88, 28]),
    sheet.box('#e9edf2', 20, 14, 23, 11, 2),
    sheet.box('#d3dae2', 14, 24, 36, 14, 2),
    power.box(GLASS, 24, 17, 16, 4, 1),
    steel.box('#d9774a', 56, 29, 20, 9, 1),
    sheet.poly('#2f6fc0', [3, 37], [97, 37], [91, 48], [8, 48]),
    sheet.poly('#b5403a', [8, 48], [91, 48], [85, 57], [14, 57]),
    beam.box(BEAM, 12, 56, 75, 3, 1),
    steel.disc(SILVER, 8, 53, 4),
    power.disc(LIGHT, 20, 42, 2), power.disc(LIGHT, 34, 42, 2), power.disc(LIGHT, 48, 42, 2), power.disc(LIGHT, 68, 7, 2.6),
  ],
  plane: [
    beam.line(SILVER, 2.4, [30, 38], [30, 52]), beam.line(SILVER, 2.4, [78, 36], [78, 52]),
    steel.disc(DARK, 30, 54, 5), steel.disc(DARK, 78, 54, 5),
    sheet.poly('#e0574b', [6, 25], [2, 5], [13, 5], [27, 24]),
    sheet.poly('#e9edf2', [6, 25], [16, 22], [80, 22], [97, 31], [90, 38], [22, 38]),
    beam.box(BEAM, 20, 33, 66, 2.4, 1),
    power.box(GLASS, 27, 26, 6, 4, 1.5), power.box(GLASS, 39, 26, 6, 4, 1.5), power.box(GLASS, 51, 26, 6, 4, 1.5),
    power.poly(GLASS, [78, 23], [82, 23], [91, 28], [78, 28]),
    steel.box(IRON, 44, 41, 19, 8, 4),
    sheet.poly('#c8d1db', [44, 34], [66, 34], [44, 46], [32, 46]),
  ],
  rocket: [
    beam.box(BEAM, 66, 5, 4, 51), beam.box(BEAM, 76, 5, 4, 51),
    beam.line(BEAM, 2, [68, 50], [78, 36], [68, 22], [78, 8]), beam.line(BEAM, 3, [57, 20], [68, 20]), beam.line(BEAM, 3, [57, 37], [68, 37]),
    steel.poly(IRON, [43, 50], [57, 50], [60, 56], [40, 56]),
    steel.poly('#d9503f', [42, 34], [42, 50], [31, 54], [33, 44]), steel.poly('#d9503f', [58, 34], [58, 50], [69, 54], [67, 44]),
    sheet.box('#c8d1db', 42, 37, 16, 14), sheet.box('#e9edf2', 42, 24, 16, 13), sheet.box('#f6f8fa', 42, 13, 16, 11),
    sheet.poly('#d9503f', [42, 13], [45, 5], [50, 1], [55, 5], [58, 13]),
    power.disc(GLASS, 50, 19, 3.6),
    steel.box(DARK, 22, 55, 64, 5, 1),
    power.disc('#ff6b5e', 73, 4, 2.4), power.disc(LIGHT, 27, 53, 2.2), power.disc(LIGHT, 82, 53, 2.2),
  ],
};

function trace(ctx: Ctx, shape: Shape): void {
  ctx.beginPath();
  if (shape.kind === 'box') {
    const [x, y, w, h, r = 0] = shape.at;
    ctx.roundRect(x, y, w, h, r);
  } else if (shape.kind === 'disc') ctx.arc(shape.at[0], shape.at[1], shape.at[2], 0, Math.PI * 2);
  else {
    shape.at.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    if (shape.kind === 'poly') ctx.closePath();
  }
}

/** Oberste und unterste Stelle, damit ein Teil von unten nach oben wachsen kann. */
function span(shape: Shape): [top: number, bottom: number] {
  if (shape.kind === 'box') return [shape.at[1], shape.at[1] + shape.at[3]];
  if (shape.kind === 'disc') return [shape.at[1] - shape.at[2], shape.at[1] + shape.at[2]];
  const pad = shape.kind === 'line' ? shape.width / 2 : 0;
  const ys = shape.at.map((p) => p[1]);
  return [Math.min(...ys) - pad, Math.max(...ys) + pad];
}

/** Anteil je Werkstoff, der schon verbaut ist, 0 bis 1. */
export type Progress = Materials;
export const complete: Progress = { squat: 1, jumpingJack: 1, pushup: 1, plank: 1 };

/** Zeichnet ein Projekt: Fehlendes als Bauplan, Verbautes in Farbe. (x, y) ist links unten. */
export function drawProject(ctx: Ctx, id: ProjectId, x: number, y: number, width: number, progress: Progress): void {
  const pieces = PIECES[id];
  ctx.save();
  ctx.translate(x, y - width * 0.6);
  ctx.scale(width / 100, width / 100);
  ctx.lineCap = ctx.lineJoin = 'round';
  const index = Object.fromEntries(MACHINE_IDS.map((m) => [m, 0])) as Materials;
  for (const { material, color, shape } of pieces) {
    const count = pieces.filter((p) => p.material === material).length;
    const part = Math.min(1, Math.max(0, progress[material] * count - index[material]++));
    if (part < 1) {
      trace(ctx, shape);
      ctx.strokeStyle = 'rgba(160, 200, 240, 0.4)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
    if (part <= 0) continue;
    ctx.save();
    if (part < 1) {
      const [top, bottom] = span(shape);
      ctx.beginPath();
      ctx.rect(-5, bottom - (bottom - top) * part, 110, (bottom - top) * part);
      ctx.clip();
    }
    trace(ctx, shape);
    if (shape.kind === 'line') {
      ctx.strokeStyle = color;
      ctx.lineWidth = shape.width;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}
