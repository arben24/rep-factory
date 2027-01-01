import type { MachineId } from '../../game/state';
import { COLOR, MATERIAL_COLOR, box, disc, gear, line, polygon, tierColor } from './canvas';
import type { Ctx } from './canvas';

/** Was eine Maschine gerade tut. Alles davon kommt aus der Bewegung des Spielers. */
export interface Motion {
  /** Stellung der Übung: 0 = Ausgangslage, 1 = tief bzw. offen genug. */
  drive: number;
  /** Schwung, 0 bis 1. */
  momentum: number;
  /** Drehwinkel der Räder. */
  wheel: number;
  /** Klingt nach jedem Schlag von 1 auf 0 ab. */
  strike: number;
  /** Ladung der Batterie, 0 bis 1. */
  charge: number;
  /** Seite, an der beim Liegestütz die Schultern sind: -1 links, 1 rechts. */
  side: -1 | 1;
  time: number;
}
export const atRest = (): Motion => ({ drive: 0, momentum: 0, wheel: 0, strike: 0, charge: 0, side: 1, time: 0 });

type Pt = readonly [number, number];
const HAMMER_ARM = 42;
const hammerAngle = (drive: number) => 0.31 - 0.66 * drive;
const pressHead = (drive: number) => -86 + 34 * drive;
const bellowsPlate = (drive: number) => -10 - 36 * drive;

/** Punkte, an denen der Körper angreift. Einheit: Hundertstel der Maschinenhöhe, Ursprung unten in der Mitte. */
export function anchors(id: MachineId, m: Motion): Pt[] {
  switch (id) {
    case 'squat': return [[-32, pressHead(m.drive) + 6], [32, pressHead(m.drive) + 6]];
    case 'jumpingJack': return [[-42, bellowsPlate(m.drive) + 4], [42, bellowsPlate(m.drive) + 4]];
    case 'pushup': {
      const a = hammerAngle(m.drive);
      return [[m.side * HAMMER_ARM * Math.cos(a), -62 - HAMMER_ARM * Math.sin(a)]];
    }
    case 'plank': return [[-34, -3], [-2, -3]];
  }
}

/** Hier kommt das fertige Teil heraus. */
export const outlet = (id: MachineId, m: Motion): Pt =>
  id === 'pushup' ? [-m.side * 42, -24] : id === 'plank' ? [38, -50] : [0, -24];

/** Zeichnet eine Maschine mit der Höhe h, die bei (x, base) auf dem Boden steht. */
export function drawMachine(ctx: Ctx, id: MachineId, x: number, base: number, h: number, tier: number, level: number, m: Motion): void {
  ctx.save();
  ctx.translate(x, base);
  ctx.scale(h / 100, h / 100);
  DRAW[id](ctx, tierColor(tier), tier, m);
  // Ein Lämpchen je fünf Stufen
  for (let i = 0; i < Math.min(6, Math.floor(level / 5)); i++) disc(ctx, -12.5 + i * 5, -4.5, 1.6, COLOR.energy);
  ctx.restore();
}

const DRAW: Record<MachineId, (ctx: Ctx, color: string, tier: number, m: Motion) => void> = {
  /** Presse: Der Querbalken fährt mit den Schultern herunter und stanzt. */
  squat(ctx, color, tier, m) {
    const head = pressHead(m.drive);
    for (const x of [-46, 39]) box(ctx, x, -94, 7, 94, COLOR.metalDark, 1);
    if (tier >= 2) for (const x of [-20, 14]) box(ctx, x, -92, 6, head + 92, COLOR.metalDark, 1);
    box(ctx, -5, -92, 10, head + 92, COLOR.metal, 1);
    box(ctx, -50, -100, 100, 11, color, 3);
    box(ctx, -50, -9, 100, 9, COLOR.metalDeep, 2);
    box(ctx, -24, -22, 48, 13, COLOR.metalDark, 2);
    // Blech, beim Stanzen glüht es kurz auf
    box(ctx, -28, -25, 56, 3, m.strike > 0.15 ? '#ffffff' : MATERIAL_COLOR.squat, 1);
    box(ctx, -12, head + 6, 24, 20, color, 2);
    box(ctx, -15, head + 24, 30, 4, COLOR.metal, 1);
    box(ctx, -38, head, 76, 8, COLOR.metal, 2);
  },

  /** Ofen: Die Arme drücken links und rechts den Blasebalg zusammen. */
  jumpingJack(ctx, color, tier, m) {
    const plate = bellowsPlate(m.drive);
    for (const side of [-1, 1]) {
      line(ctx, [[side * 36, -66], [side * 16, -58]], 6, COLOR.metalDark);
      const folds = 4;
      const points: Pt[] = [];
      for (let i = 0; i <= folds * 2; i++) points.push([side * (i % 2 === 0 ? 31 : 27), -60 + ((plate + 60) * i) / (folds * 2)]);
      for (let i = folds * 2; i >= 0; i--) points.push([side * (i % 2 === 0 ? 53 : 57), -60 + ((plate + 60) * i) / (folds * 2)]);
      polygon(ctx, points, COLOR.crate);
      for (let i = 2; i < folds * 2; i += 2) {
        const y = -60 + ((plate + 60) * i) / (folds * 2);
        line(ctx, [[side * 31, y], [side * 53, y]], 1.2, COLOR.crateDark);
      }
      box(ctx, side * 42 - 14, -66, 28, 6, color, 2);
      box(ctx, side * 42 - 14, plate, 28, 5, COLOR.metal, 2);
    }
    const heat = Math.min(1, 0.2 + 0.65 * m.momentum + 0.3 * m.strike);
    box(ctx, -9, -98, 18, 34, COLOR.metalDark, 2);
    box(ctx, -12, -100, 24, 5, color, 2);
    box(ctx, -24, -70, 48, 70, COLOR.metalDeep, 7);
    for (let i = 0; i <= Math.min(2, tier); i++) box(ctx, -25, -66 + i * 9, 50, 4, color, 1);
    box(ctx, -15, -38, 30, 29, '#170f0c', 9);
    const flame = (width: number, height: number, c: string, speed: number) => {
      const sway = Math.sin(m.time * speed) * 2;
      polygon(ctx, [[-width, -11], [-width * 0.6, -11 - height * 0.55], [-width * 0.2 + sway, -11 - height * 0.4], [sway, -11 - height],
        [width * 0.35 + sway, -11 - height * 0.5], [width * 0.7, -11 - height * 0.7], [width, -11]], c);
    };
    flame(12, 24 * heat, COLOR.glow, 11);
    flame(7, 15 * heat, COLOR.amber, 15);
    ctx.globalAlpha = heat * 0.5;
    disc(ctx, 0, -102, 3 + heat * 4, COLOR.glow);
    ctx.globalAlpha = 1;
  },

  /** Schmiedehammer: Runter hebt den Hammer, Hochdrücken lässt ihn schlagen. */
  pushup(ctx, color, tier, m) {
    const a = hammerAngle(m.drive);
    const out = -m.side;
    const hx = out * HAMMER_ARM * Math.cos(a);
    const hy = -62 + HAMMER_ARM * Math.sin(a);
    box(ctx, -52, -7, 104, 7, COLOR.metalDeep, 2);
    polygon(ctx, [[-13, -7], [13, -7], [5, -66], [-5, -66]], COLOR.metalDark);
    if (tier >= 2) box(ctx, out * 20 - 4, -46, 8, 40, COLOR.metal, 2);
    // Amboss mit glühendem Träger
    polygon(ctx, [[out * 42 - 9, -7], [out * 42 + 9, -7], [out * 42 + 14, -19], [out * 42 - 14, -19]], COLOR.metal);
    box(ctx, out * 42 - 15, -23, 30, 4, m.strike > 0.1 ? '#fff2c9' : COLOR.glow, 1);
    line(ctx, [[hx, hy], [-hx, -62 - HAMMER_ARM * Math.sin(a)]], 8, color);
    disc(ctx, 0, -62, 7, COLOR.metal);
    disc(ctx, 0, -62, 3, COLOR.metalDeep);
    box(ctx, hx - 3, hy, 6, 10, COLOR.metalDark);
    box(ctx, hx - 12, hy + 6, 24, 20, color, 3);
    box(ctx, hx - 12, hy + 22, 24, 4, COLOR.metal, 1);
  },

  /** Generator: Solange du hältst, dreht er sich und lädt die Batterie. */
  plank(ctx, color, tier, m) {
    box(ctx, -52, -7, 104, 7, COLOR.metalDeep, 2);
    box(ctx, -40, -18, 44, 12, COLOR.metalDark, 2);
    disc(ctx, -18, -44, 33, color);
    disc(ctx, -18, -44, 27, COLOR.wallDark);
    gear(ctx, -18, -44, 20, 8 + tier * 2, m.wheel, m.drive > 0.9 ? COLOR.energy : COLOR.metal, COLOR.wallDark);
    line(ctx, [[14, -44], [27, -44]], 4, COLOR.metalDark);
    box(ctx, 33, -74, 10, 6, COLOR.metal, 1);
    box(ctx, 25, -69, 26, 62, COLOR.metalDeep, 4);
    box(ctx, 28, -66, 20, 56, '#0f1318', 2);
    const fill = 56 * m.charge;
    box(ctx, 28, -10 - fill, 20, fill, COLOR.energy, 2);
    polygon(ctx, [[40, -52], [32, -36], [37, -36], [35, -24], [44, -41], [39, -41]], m.charge > 0.6 ? '#1d6b52' : COLOR.metal);
  },
};

/** Werkstoff als kleines Teil, das ins Bauprojekt fliegt. */
export function drawPart(ctx: Ctx, id: MachineId, x: number, y: number, size: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(id === 'plank' ? 0 : angle);
  ctx.scale(size / 10, size / 10);
  const color = MATERIAL_COLOR[id];
  if (id === 'squat') {
    box(ctx, -6, -4, 12, 8, color, 1);
    for (const dx of [-4, 4]) for (const dy of [-2.2, 2.2]) disc(ctx, dx, dy, 0.8, COLOR.wallDark);
  } else if (id === 'jumpingJack') {
    polygon(ctx, [[-6, 3.5], [6, 3.5], [4, -3.5], [-4, -3.5]], color);
    box(ctx, -3.5, -3.5, 7, 2, '#ffd9a8', 0.5);
  } else if (id === 'pushup') {
    box(ctx, -7, -4.5, 14, 2.6, color);
    box(ctx, -7, 1.9, 14, 2.6, color);
    box(ctx, -5.5, -2, 11, 4, COLOR.amberDark);
  } else polygon(ctx, [[1, -8], [-5, 1], [-1, 1], [-2, 8], [5, -2], [1, -2]], color);
  ctx.restore();
}
