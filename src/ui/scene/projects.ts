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
  fireTruck: [
    beam.line(SILVER, 2, [10, 17], [72, 9]), beam.line(SILVER, 2, [10, 22], [72, 14]),
    beam.line(SILVER, 1.4, [20, 16], [20, 21]), beam.line(SILVER, 1.4, [32, 14.5], [32, 19]), beam.line(SILVER, 1.4, [44, 13], [44, 17.5]), beam.line(SILVER, 1.4, [56, 11.5], [56, 16]),
    sheet.box('#d9382c', 6, 23, 58, 22, 2), sheet.box('#e0463a', 64, 15, 28, 30, 4),
    steel.box('#aab6c3', 11, 27, 20, 13, 1), steel.disc(IRON, 45, 33, 7), steel.disc(SILVER, 45, 33, 3),
    beam.box(BEAM, 5, 44, 88, 5, 1),
    steel.disc(DARK, 22, 51, 9), steel.disc(SILVER, 22, 51, 3.5), steel.disc(DARK, 76, 51, 9), steel.disc(SILVER, 76, 51, 3.5),
    power.box(GLASS, 74, 19, 15, 11, 2), power.box('#5ab4ff', 70, 10, 10, 5, 2), power.disc(LIGHT, 90, 38, 2.6),
  ],
  bus: [
    sheet.box('#2f9f8f', 8, 4, 84, 23, 4), sheet.box('#38b3a1', 8, 25, 84, 21, 2),
    beam.box(BEAM, 8, 24, 84, 3), beam.box(BEAM, 8, 44, 84, 5, 1),
    ...[13, 29, 45, 61].map((x) => power.box(GLASS, x, 8, 13, 11, 1.5)), power.box(GLASS, 77, 8, 12, 11, 1.5),
    ...[13, 29, 45].map((x) => power.box(GLASS, x, 29, 13, 10, 1.5)), power.box(GLASS, 77, 29, 12, 10, 1.5),
    steel.box(IRON, 61, 29, 12, 17, 1),
    steel.disc(DARK, 24, 50, 9), steel.disc(SILVER, 24, 50, 3.5), steel.disc(DARK, 80, 50, 9), steel.disc(SILVER, 80, 50, 3.5),
    power.disc(LIGHT, 91, 42, 2.4),
  ],
  submarine: [
    steel.line(SILVER, 2.6, [52, 14], [52, 3], [60, 3]),
    sheet.box('#f2b92e', 40, 12, 22, 18, 4),
    steel.poly(IRON, [14, 36], [3, 24], [3, 52], [14, 42]),
    sheet.box('#ffc63a', 10, 24, 82, 26, 13), sheet.poly('#c9921f', [16, 42], [88, 42], [80, 50], [22, 50]),
    beam.line(BEAM, 3.4, [30, 49], [24, 59]), beam.line(BEAM, 3.4, [70, 49], [76, 59]), beam.box(BEAM, 16, 56, 68, 4, 1),
    steel.disc(SILVER, 34, 34, 6), steel.disc(SILVER, 52, 34, 6), steel.disc(SILVER, 70, 34, 6),
    power.disc(GLASS, 34, 34, 4), power.disc(GLASS, 52, 34, 4), power.disc(GLASS, 70, 34, 4), power.disc(LIGHT, 87, 37, 3),
  ],
  helicopter: [
    sheet.poly('#3a8fc4', [50, 22], [92, 18], [92, 24], [54, 38]), sheet.poly('#e0574b', [88, 20], [93, 6], [98, 6], [95, 24]),
    beam.line(BEAM, 3.4, [42, 18], [42, 9]), beam.line(SILVER, 2.6, [4, 9], [82, 9]),
    sheet.box('#46a7e0', 16, 17, 46, 28, 14),
    steel.line(IRON, 2.4, [30, 44], [27, 53]), steel.line(IRON, 2.4, [50, 44], [53, 53]), steel.line(IRON, 3, [14, 54], [66, 54]),
    beam.box(BEAM, 24, 39, 34, 4, 2),
    steel.disc(DARK, 94, 14, 6), steel.disc(SILVER, 94, 14, 2),
    power.poly(GLASS, [20, 33], [22, 25], [30, 20], [36, 20], [36, 33]), power.box(GLASS, 40, 21, 12, 11, 2), power.disc(LIGHT, 20, 39, 2.6),
  ],
  airship: [
    sheet.poly('#e0574b', [18, 14], [3, 2], [7, 20]), sheet.poly('#e0574b', [18, 28], [3, 40], [7, 22]),
    sheet.box('#f4f5f7', 8, 4, 86, 34, 17), sheet.box('#e0574b', 10, 18, 82, 6, 3),
    beam.line(BEAM, 2.4, [38, 37], [40, 44]), beam.line(BEAM, 2.4, [62, 37], [60, 44]),
    beam.box('#8a5a34', 34, 43, 32, 10, 4),
    steel.box(IRON, 24, 40, 9, 6, 3), steel.box(IRON, 67, 40, 9, 6, 3), steel.line(SILVER, 1.4, [50, 53], [50, 59]), steel.box(DARK, 42, 57, 16, 3, 1),
    power.disc(GLASS, 41, 47, 2.4), power.disc(GLASS, 50, 47, 2.4), power.disc(GLASS, 59, 47, 2.4), power.disc('#ff6b5e', 92, 21, 2.4),
  ],
  station: [
    beam.box(SILVER, 3, 26, 94, 4, 1), beam.line(BEAM, 3, [44, 44], [36, 59]), beam.line(BEAM, 3, [56, 44], [64, 59]), beam.box(BEAM, 30, 56, 40, 4, 1),
    ...[4, 19, 69, 84].map((x) => power.box('#3f6fc0', x, 6, 12, 44, 1)),
    ...[4, 19, 69, 84].flatMap((x) => [20, 35].map((y) => steel.line('#9fc4f5', 1, [x, y], [x + 12, y]))),
    steel.box('#dfe6ea', 43, 6, 14, 42, 6),
    sheet.box('#f4f6f8', 34, 18, 32, 20, 8), sheet.box('#ffb224', 34, 26, 32, 4),
    power.disc(GLASS, 41, 22.5, 2.4), power.disc(GLASS, 59, 22.5, 2.4), power.disc(GLASS, 50, 12, 3), power.disc('#6ff0c2', 50, 4, 2),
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
