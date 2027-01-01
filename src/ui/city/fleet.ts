import { CITY_SIZE } from '../../game/city';
import { PROJECT_IDS } from '../../game/state';
import type { ProjectId, RideId } from '../../game/state';
import { person } from './kit';
import { hash } from './iso';
import type { Iso } from './iso';
import { submarine } from './sky';

/** Etwas, das nach Tiefe sortiert gezeichnet wird. */
export interface Item { depth: number; draw: (g: Iso, t: number) => void }

/** Wie oft jedes Fahrzeug schon gebaut wurde. */
export const fleetOf = (projectsDone: number): Record<ProjectId, number> =>
  Object.fromEntries(PROJECT_IDS.map((id, i) => [id, Math.floor((projectsDone + PROJECT_IDS.length - 1 - i) / PROJECT_IDS.length)])) as Record<ProjectId, number>;

type Area = readonly [x0: number, y0: number, x1: number, y1: number];
/** Arbeitsplätze der Fahrzeuge rund um die Stadt. Dort wachsen keine Bäume. */
export const AREAS = {
  tractor: [18.6, 2, 22, 12],
  locomotive: [-2, -2, CITY_SIZE + 2, CITY_SIZE + 2],
  crane: [18.6, 13, 21.6, 17],
  ship: [3, 18.8, 12, 23.5],
  plane: [0, -5.6, 16, -2.3],
  rocket: [-5.6, 4, -2.3, 12.5],
} as const satisfies Partial<Record<ProjectId, Area>>;

/** Fahrzeug, das gerade von einer Übung bewegt wird. at ist der Anteil der Strecke, lift die Flughöhe der Rakete. */
export interface Drive { id: RideId; at: number; lift: number }

/** Quader in Fahrtrichtung (dx, dy), Mitte bei (x, y). */
export function cart(g: Iso, x: number, y: number, dx: number, length: number, width: number, z0: number, z1: number, color: string, roof = color): void {
  const [a, b] = dx !== 0 ? [length / 2, width / 2] : [width / 2, length / 2];
  g.prism(x - a, y - b, x + a, y + b, z0, z1, color, roof);
}

// --- Traktor auf den Feldern

const CROPS = ['#d9b43f', '#8fc04a', '#c99a3a', '#6fae47'] as const;
/** harvested: schon abgeerntete Strecke, in Feldern Fahrt. */
export function drawFields(g: Iso, harvested = 0): void {
  const [x0, y0, x1, y1] = AREAS.tractor;
  const rows = 4;
  const width = (x1 - x0) / rows;
  for (let i = 0; i < rows; i++) {
    g.flat(x0 + i * width, y0, x0 + (i + 0.94) * width, y1, CROPS[i]!);
    for (let k = 1; k < 4; k++) g.stroke([[x0 + (i + k / 4.2) * width, y0 + 0.1], [x0 + (i + k / 4.2) * width, y1 - 0.1]], 0.05, g.tone(CROPS[i]!, 0.82));
    const share = Math.min(1, Math.max(0, harvested / ROW - i));
    if (share <= 0) continue;
    const long = (y1 - y0) * share;
    const [a, b] = i % 2 ? [y1 - long, y1] : [y0, y0 + long];
    g.flat(x0 + i * width, a, x0 + (i + 0.94) * width, b, '#b08a58', 0.001);
    for (let y = y0 + 0.9; y < y1; y += 1.5) if (y > a && y < b) g.cylinder(x0 + (i + 0.47) * width, y, 0.13, 0, 0.2, '#e6c34a', '#f3dc8a');
  }
}
/** Fahrt entlang einer Reihe. */
const ROW = AREAS.tractor[3] - AREAS.tractor[1] - 1.2;
const ROWS = 4;
/** Stelle des Traktors nach d Feldern Fahrt. s ist die Richtung. */
function tractorAt(d: number): { x: number; y: number; s: number } {
  const [x0, y0, x1] = AREAS.tractor;
  const row = Math.floor(d / ROW) % ROWS;
  const k = (d % ROW) / ROW;
  const back = row % 2 === 1;
  return { x: x0 + ((row + 0.47) * (x1 - x0)) / ROWS, y: y0 + 0.6 + (back ? 1 - k : k) * ROW, s: back ? -1 : 1 };
}
function tractor(d: number, t: number): Item {
  const { x, y, s } = tractorAt(d);
  return {
    depth: x + y,
    draw: (g) => {
      for (const side of [-0.17, 0.17]) g.prism(x + side - 0.05, y - s * 0.16 - 0.16, x + side + 0.05, y - s * 0.16 + 0.16, 0, 0.3, '#2d353f');
      cart(g, x, y, 0, 0.62, 0.24, 0.1, 0.32, '#46b562');
      cart(g, x, y - s * 0.14, 0, 0.28, 0.26, 0.32, 0.56, '#8fd0e8', '#3c9d54');
      g.ball(x, y + s * 0.2, 0.5 + 0.05 * Math.sin(t * 9), 0.05, '#c9d2d9');
    },
  };
}

// --- Zug auf dem Ring

const RING = { from: -1.5, to: CITY_SIZE + 1.5 };
const SIDE = RING.to - RING.from;
export function drawRails(g: Iso): void {
  const { from: a, to: b } = RING;
  const corners = [[a, a], [b, a], [b, b], [a, b], [a, a]] as const;
  g.stroke(corners, 0.62, g.tone('#b7a888'));
  const { ctx } = g;
  ctx.setLineDash([Math.max(1, g.scale * 0.1), Math.max(1, g.scale * 0.22)]);
  ctx.lineCap = 'butt';
  g.stroke(corners, 0.4, g.tone('#7a5a3c'));
  ctx.setLineDash([]);
  for (const o of [-0.13, 0.13]) g.stroke([[a + o, a + o], [b - o, a + o], [b - o, b - o], [a + o, b - o], [a + o, a + o]], 0.045, g.tone('#56616e'));
}
/** Stelle auf dem Gleisring nach d Feldern Fahrt. */
export function onRing(d: number): { x: number; y: number; dx: number } {
  const way = ((d % (SIDE * 4)) + SIDE * 4) % (SIDE * 4);
  const k = way % SIDE;
  const { from: a, to: b } = RING;
  return [{ x: a + k, y: a, dx: 1 }, { x: b, y: a + k, dx: 0 }, { x: b - k, y: b, dx: -1 }, { x: a, y: b - k, dx: 0 }][Math.floor(way / SIDE)]!;
}
/** Die Fahrt beginnt am Westbahnhof. */
const RIDE_START = SIDE * 3.5;
/** Bahnhöfe in der Mitte jeder Seite, in Fahrtrichtung ab Norden. gone: so viele haben ihre Fahrgäste schon abgegeben. */
function stations(gone: number): Item[] {
  return Array.from({ length: 4 }, (_, i) => {
    const at = onRing(SIDE * (i + 0.5));
    // Der Bahnsteig liegt zwischen Gleis und Stadt.
    const [inX, inY] = [at.x < 0 ? 1 : at.x > CITY_SIZE ? -1 : 0, at.y < 0 ? 1 : at.y > CITY_SIZE ? -1 : 0];
    const [cx, cy] = [at.x + inX * 0.72, at.y + inY * 0.72];
    const [a, b] = inX === 0 ? [1.5, 0.3] : [0.3, 1.5];
    return {
      depth: cx + cy,
      draw: (g: Iso, t: number) => {
        g.prism(cx - a, cy - b, cx + a, cy + b, 0, 0.1, '#c4c9cf');
        for (const k of [-0.7, 0.7]) g.stroke([[cx + k * a * (inX === 0 ? 1 : 0), cy + k * b * (inX === 0 ? 0 : 1), 0.1], [cx + k * a * (inX === 0 ? 1 : 0), cy + k * b * (inX === 0 ? 0 : 1), 0.55]], 0.05, g.tone('#56616e'));
        if (i >= gone)
          for (let n = 0; n < 5; n++) {
            const k = (n / 4 - 0.5) * 1.7;
            person(g, cx + (inX === 0 ? k * a * 0.9 : 0.1), cy + (inX === 0 ? 0.1 : k * b * 0.9), WAITING[(n + i) % WAITING.length]!, -0.1 - Math.abs(Math.sin(t * 3 + n)) * 0.02);
          }
        g.prism(cx - a * 0.85, cy - b * 0.85, cx + a * 0.85, cy + b * 0.85, 0.55, 0.61, '#c8513f', '#e0574b');
      },
    };
  });
}
const WAITING = ['#5aa2f5', '#ffb224', '#f4f5f7', '#6ad08f', '#a78bf0'] as const;
function train(head: number, n: number, t: number): Item[] {
  return Array.from({ length: 5 }, (_, i) => {
    const { x, y, dx } = onRing(head - i * 0.98);
    return {
      depth: x + y,
      draw: (g: Iso) => {
        cart(g, x, y, dx, 0.86, 0.4, 0.05, 0.14, '#2d353f');
        if (i === 0) {
          cart(g, x, y, dx, 0.82, 0.36, 0.14, 0.44, '#c8473d', '#a83930');
          g.cylinder(x, y, 0.06, 0.44, 0.66, '#3a4552');
          for (let k = 0; k < 4; k++) {
            const p = (t * 0.7 + k / 4) % 1;
            g.ctx.globalAlpha = 0.5 * (1 - p);
            g.ball(x - p * 0.3, y - p * 0.3, 0.75 + p * 1.1, 0.08 + p * 0.18, '#eef2f5');
          }
          g.ctx.globalAlpha = 1;
        } else {
          const color = ['#3f84dd', '#e0a02c', '#3c9d54', '#8a63c9'][(i - 1 + n) % 4]!;
          cart(g, x, y, dx, 0.82, 0.36, 0.14, i % 2 ? 0.48 : 0.36, color);
        }
      },
    };
  });
}

// --- Turmkran auf der Baustelle

export function drawSite(g: Iso): void {
  const [x0, y0, x1, y1] = AREAS.crane;
  g.flat(x0, y0, x1, y1, '#cbb48a');
  g.flat(x0 + 0.3, y0 + 0.3, x0 + 1.5, y0 + 1.5, '#a8adb3', 0.02);
}
function crane(n: number, t: number): Item[] {
  const [x0, y0] = AREAS.crane;
  const [x, y] = [x0 + 2.1, y0 + 1.1 + n * 1.9];
  const [bx, by] = [x0 + 0.9, y0 + 0.9 + n * 1.9];
  const beam = '#f0b02e';
  return [
    {
      depth: bx + by,
      draw: (g) => {
        // Rohbau
        for (let floor = 0; floor < 3; floor++) {
          for (const [cx, cy] of [[-0.45, 0.45], [0.45, 0.45], [0.45, -0.45]] as const) g.stroke([[bx + cx, by + cy, floor * 0.45], [bx + cx, by + cy, floor * 0.45 + 0.45]], 0.07, g.tone('#9aa5ad'));
          g.prism(bx - 0.5, by - 0.5, bx + 0.5, by + 0.5, floor * 0.45 + 0.38, floor * 0.45 + 0.45, '#c4c9cf');
        }
      },
    },
    {
      depth: x + y,
      draw: (g) => {
        const top = 2.9;
        for (const o of [-0.08, 0.08]) g.stroke([[x + o, y - o, 0], [x + o, y - o, top]], 0.045, g.tone(beam));
        for (let i = 0; i < 9; i++) g.stroke([[x + (i % 2 ? 0.08 : -0.08), y - (i % 2 ? 0.08 : -0.08), i * 0.32], [x - (i % 2 ? 0.08 : -0.08), y + (i % 2 ? 0.08 : -0.08), (i + 1) * 0.32]], 0.03, g.tone(beam));
        const a = Math.PI + Math.sin(t * 0.25 + n * 2) * 1.1;
        const [dx, dy] = [Math.cos(a), Math.sin(a)];
        g.stroke([[x - dx * 0.8, y - dy * 0.8, top], [x + dx * 2, y + dy * 2, top]], 0.08, g.tone(beam));
        g.stroke([[x - dx * 0.7, y - dy * 0.7, top], [x, y, top + 0.45], [x + dx * 1.8, y + dy * 1.8, top]], 0.025, g.tone(beam, 0.8));
        g.ball(x - dx * 0.72, y - dy * 0.72, top - 0.1, 0.14, '#56616e');
        const reach = 1.2 + Math.sin(t * 0.33) * 0.5;
        const hook = 1.7 + Math.sin(t * 0.5) * 0.35;
        g.stroke([[x + dx * reach, y + dy * reach, top], [x + dx * reach, y + dy * reach, hook]], 0.02, g.tone('#3a4552'));
        g.prism(x + dx * reach - 0.14, y + dy * reach - 0.14, x + dx * reach + 0.14, y + dy * reach + 0.14, hook - 0.16, hook, '#c8553f');
      },
    },
  ];
}

// --- Frachtschiff im Hafen

const BOXES = ['#c8553f', '#3f84dd', '#e0a02c', '#3c9d54', '#8a63c9'] as const;
export function drawQuay(g: Iso): void {
  const [x0, y0, x1, y1] = AREAS.ship;
  g.face([[x0, y1, -0.35], [x1, y1, -0.35], [x1, y1, 0], [x0, y1, 0]], '#8a8f96', 0.8);
  g.face([[x1, y0, -0.35], [x1, y1, -0.35], [x1, y1, 0], [x1, y0, 0]], '#8a8f96', 0.6);
  g.flat(x0, y0, x1, y1, '#b4b9be');
}
function containers(): Item {
  const [x0, , x1, y1] = AREAS.ship;
  return {
    depth: x1 + y1 - 4,
    draw: (g) => {
      for (let i = 0; i < 7; i++) {
        const x = x0 + 0.6 + i * 1.15;
        const high = 1 + Math.floor(hash(i + 4) * 3);
        for (let k = 0; k < high; k++) g.prism(x, y1 - 1.5, x + 0.95, y1 - 1.1, k * 0.36, k * 0.36 + 0.34, BOXES[(i * 2 + k) % BOXES.length]!);
      }
    },
  };
}
const SEA_WAY = 48;
const SHIP_Y = 25.2;
/** Gefahrene Strecke auf See und ihre Bojen. */
const VOYAGE = { from: -21, length: 28 };
const BUOYS = ['#e0463a', '#3c9d54', '#ffc63a'] as const;
const LEGS = BUOYS.length + 1;
function buoys(at: number): Item[] {
  return BUOYS.map((color, i) => {
    const x = VOYAGE.from + (VOYAGE.length * (i + 1)) / LEGS;
    const y = SHIP_Y + 1.5;
    return {
      depth: x + y,
      draw: (g: Iso, t: number) => {
        const z = -0.3 + Math.sin(t * 2 + i) * 0.04;
        g.round(x, y, 0.3, '#8fd0e0', -0.35);
        g.cylinder(x, y, 0.15, z, z + 0.2, color);
        g.cylinder(x, y, 0.07, z + 0.2, z + 0.62, color);
        g.lamp(x, y, z + 0.72, 0.09, at >= (i + 1) / LEGS ? '#6ff0c2' : '#fff3b8');
      },
    };
  });
}
function ship(x: number, n: number, t: number): Item {
  const way = SEA_WAY;
  const y = SHIP_Y;
  const sea = -0.35;
  return {
    depth: x + y + 3,
    draw: (g) => {
      g.ctx.globalAlpha = Math.min(1, Math.max(0, Math.min(x + 15, way - 15 - x) / 3));
      const bob = Math.sin(t * 1.1) * 0.03 + sea;
      const [a, b] = [x - 2.2, x + 1.7];
      const bow = x + 2.7;
      const top = bob + 0.55;
      for (const [z0, z1, color] of [[sea - 0.05, bob + 0.18, '#b5403a'], [bob + 0.18, top, '#2f6fc0']] as const) {
        g.face([[a, y + 0.5, z0], [b, y + 0.5, z0], [b, y + 0.5, z1], [a, y + 0.5, z1]], color, 0.95);
        g.face([[b, y + 0.5, z0], [bow, y, z0], [bow, y, z1], [b, y + 0.5, z1]], color, 0.78);
      }
      g.face([[a, y - 0.5, top], [b, y - 0.5, top], [bow, y, top], [b, y + 0.5, top], [a, y + 0.5, top]], '#c9d2d9');
      g.prism(a + 0.15, y - 0.36, a + 0.8, y + 0.36, top, top + 0.85, '#f4f5f7');
      g.windows(a + 0.15, y - 0.36, a + 0.8, y + 0.36, top + 0.4, top + 0.85, 3, 1, 7);
      for (let i = 0; i < 3; i++)
        for (let k = 0; k < 2; k++) g.prism(a + 1.05 + i * 0.95, y - 0.34, a + 1.9 + i * 0.95, y + 0.34, top + k * 0.34, top + k * 0.34 + 0.32, BOXES[(i + k * 2 + n) % BOXES.length]!);
      g.ctx.globalAlpha = 1;
    },
  };
}

// --- Flughafen

export function drawAirport(g: Iso): void {
  const [x0, y0, x1, y1] = AREAS.plane;
  g.flat(x0, y0, x1, y1, '#a9c98a');
  g.flat(x0 + 0.2, y0 + 0.5, x1 - 0.2, y0 + 1.9, '#4c545e');
  for (let x = x0 + 0.9; x < x1 - 1; x += 1.2) g.flat(x, y0 + 1.15, x + 0.6, y0 + 1.25, '#f4f5f7');
  for (let x = x0 + 0.4; x < x1; x += 1.5) for (const y of [y0 + 0.45, y0 + 1.95]) if (g.lightsOn) g.lamp(x, y, 0.02, 0.05, '#9fe3ff');
}
function terminal(): Item {
  const [, , , y1] = AREAS.plane;
  return {
    depth: 8 + y1 - 1,
    draw: (g) => {
      g.prism(6, y1 - 0.8, 9.5, y1 - 0.2, 0, 0.45, '#dfe6ea');
      g.windows(6, y1 - 0.8, 9.5, y1 - 0.2, 0, 0.42, 8, 1, 3);
      g.cylinder(10.2, y1 - 0.5, 0.13, 0, 1.1, '#dfe6ea');
      g.cylinder(10.2, y1 - 0.5, 0.2, 1.1, 1.32, '#5d8fae', '#e9edf2');
    },
  };
}
/** Flugbahn: landen, ausrollen, starten, große Runde. Immer nach rechts unten. */
export function planeAt(t: number, phase: number): { x: number; z: number } {
  const loop = 34;
  const s = (((t + phase * loop) % loop) + loop) % loop;
  // Am Boden langsam, in der Luft schnell.
  const x = s < 9 ? -38 + s * 4.4 : s < 17 ? 1.6 + (s - 9) * 0.9 : 8.8 + (s - 17) * 0.9 + (s - 17) ** 2 * 0.24;
  const z = x < 2 ? (2 - x) * 0.32 : x > 11 ? (x - 11) * 0.32 : 0;
  return { x, z };
}
export function drawPlane(g: Iso, t: number, n: number, count: number): void {
  const { x, z } = planeAt(t, n / count);
  const y = AREAS.plane[1] + 1.2;
  if (z > 0) {
    g.ctx.globalAlpha = Math.max(0, 0.25 - z * 0.02);
    g.round(x, y, 0.45, '#101820');
    g.ctx.globalAlpha = 1;
  }
  const h = z + 0.16;
  const paint = ['#e0574b', '#3f84dd', '#e0a02c', '#3c9d54'][n % 4]!;
  g.face([[x - 0.15, y, h + 0.1], [x + 0.3, y, h + 0.1], [x - 0.25, y - 1.25, h + 0.16], [x - 0.5, y - 1.25, h + 0.16]], '#c8d1db');
  g.prism(x - 1, y - 0.15, x + 0.9, y + 0.15, h, h + 0.3, '#f4f5f7');
  g.face([[x + 0.9, y - 0.15, h], [x + 0.9, y + 0.15, h], [x + 1.25, y, h + 0.1]], '#f4f5f7', 0.75);
  g.face([[x + 0.9, y + 0.15, h], [x + 0.9, y + 0.15, h + 0.3], [x + 1.25, y, h + 0.1]], '#f4f5f7', 0.95);
  g.face([[x + 0.9, y - 0.15, h + 0.3], [x + 0.9, y + 0.15, h + 0.3], [x + 1.25, y, h + 0.1]], '#8fd0e8');
  for (let i = 0; i < 5; i++) g.ball(x - 0.7 + i * 0.3, y + 0.15, h + 0.18, 0.035, '#4c6a86');
  g.face([[x - 0.15, y + 0.1, h + 0.08], [x + 0.3, y + 0.1, h + 0.08], [x - 0.25, y + 1.3, h + 0.14], [x - 0.5, y + 1.3, h + 0.14]], '#dfe6ec');
  g.face([[x - 1, y, h + 0.28], [x - 0.55, y, h + 0.28], [x - 0.95, y, h + 0.8], [x - 1.15, y, h + 0.8]], paint);
  if (g.dark && Math.sin(t * 6) > 0.2) g.lamp(x - 0.4, y + 1.3, h + 0.15, 0.06, '#ff5a4a');
}

// --- Raumhafen

export function drawPads(g: Iso): void {
  const [x0, y0, x1, y1] = AREAS.rocket;
  g.flat(x0, y0, x1, y1, '#a7adb3');
  g.flat(x0 + 0.1, y0 + 0.1, x1 - 0.1, y1 - 0.1, '#bcc2c8');
}
const PAD = { x: (AREAS.rocket[0] + AREAS.rocket[2]) / 2, y: [6, 10.6] } as const;
const ROCKET_LOOP_S = 36;
/** Höhe der Rakete: Sie startet nur an Tagen mit erreichtem Tagesziel. */
export const rocketHeight = (t: number, launches: boolean): number => {
  if (!launches) return 0;
  const s = t % ROCKET_LOOP_S;
  return s < 5 ? 0 : s < 20 ? (s - 5) ** 2 * 0.28 : 0;
};
function pad(n: number): Item {
  const y = PAD.y[n]!;
  return {
    depth: PAD.x + y - 1,
    draw: (g) => {
      g.round(PAD.x, y, 0.95, '#6d757e', 0.01);
      g.round(PAD.x, y, 0.75, '#e0a02c', 0.02);
      g.round(PAD.x, y, 0.62, '#6d757e', 0.03);
      for (let i = 0; i < 7; i++) g.stroke([[PAD.x - 0.62 + (i % 2) * 0.16, y - 0.5, i * 0.32], [PAD.x - 0.46 - (i % 2) * 0.16, y - 0.5, (i + 1) * 0.32]], 0.03, g.tone('#c8553f'));
      for (const o of [-0.62, -0.46]) g.stroke([[PAD.x + o, y - 0.5, 0], [PAD.x + o, y - 0.5, 2.3]], 0.05, g.tone('#c8553f'));
    },
  };
}
/** lift: feste Flughöhe einer selbst gestarteten Rakete. */
export function drawRocket(g: Iso, t: number, n: number, launches: boolean, lift: number | null = null): void {
  const time = t + n * 17;
  const s = time % ROCKET_LOOP_S;
  // Nach dem Flug steht kurz darauf die nächste Rakete bereit.
  if (launches && s >= 20 && s < 24) return;
  const z = (lift ?? rocketHeight(time, launches)) + 0.05;
  const [x, y] = [PAD.x, PAD.y[n]!];
  const firing = lift === null ? launches && s > 3.5 && s < 20 : lift > 0;
  if (firing) {
    for (let i = 0; i < 14; i++) {
      const p = (time * 0.9 + i / 14) % 1;
      const trail = z - p * Math.min(z + 0.3, 5);
      g.ctx.globalAlpha = 0.65 * (1 - p);
      const spread = z < 1 ? (hash(i) - 0.5) * 2.4 * p : (hash(i) - 0.5) * 0.3;
      g.ball(x + spread, y - spread, Math.max(0.05, trail), 0.16 + p * 0.3, '#f4f5f7');
    }
    g.ctx.globalAlpha = 1;
    g.lamp(x, y, z - 0.12, 0.2 + Math.sin(t * 40) * 0.03, '#ff9a3c');
    g.lamp(x, y, z - 0.02, 0.12, '#fff0a8');
  }
  for (const side of [-1, 1]) g.face([[x + side * 0.12, y - side * 0.12, z + 0.1], [x + side * 0.34, y - side * 0.34, z], [x + side * 0.12, y - side * 0.12, z + 0.6]], '#d9503f', side < 0 ? 1 : 0.75);
  g.cylinder(x, y, 0.17, z + 0.1, z + 1.55, '#f4f6f8');
  const r = 0.17 * Math.SQRT2 * g.scale;
  const [cx, cy] = [g.sx(x, y), g.sy(x, y, z + 1.55)];
  g.ctx.fillStyle = g.tone('#d9503f');
  g.ctx.beginPath();
  g.ctx.moveTo(cx - r, cy);
  g.ctx.quadraticCurveTo(cx - r * 0.9, cy - r * 1.6, cx, cy - r * 2.4);
  g.ctx.quadraticCurveTo(cx + r * 0.9, cy - r * 1.6, cx + r, cy);
  g.ctx.ellipse(cx, cy, r, r / 2, 0, 0, Math.PI);
  g.ctx.fill();
  g.ball(x + 0.1, y + 0.1, z + 1.25, 0.08, '#5d8fae');
}
/** Vier Tanks neben der Rakete füllen sich nacheinander, an der Düse dampft es immer stärker. */
function fuelTanks(at: number): Item[] {
  const [x, y0] = [PAD.x + 1.05, PAD.y[0] - 1.65];
  const tanks = Array.from({ length: 4 }, (_, i): Item => {
    const y = y0 + i * 0.62;
    const level = Math.min(1, Math.max(0, at * 4 - i));
    return {
      depth: x + y,
      draw: (g) => {
        g.stroke([[x, y, 0.06], [PAD.x + 0.15, PAD.y[0], 0.12]], 0.06, g.tone(level >= 1 ? '#ffb224' : '#56616e'));
        g.cylinder(x, y, 0.24, 0, 0.1, '#56616e');
        const top = 0.1 + level * 1.1;
        if (level > 0) g.cylinder(x, y, 0.2, 0.1, top, '#ffb224', '#ffd27a');
        g.ctx.globalAlpha = 0.4;
        g.cylinder(x, y, 0.21, top, 1.2, '#eef4f8');
        g.ctx.globalAlpha = 1;
        g.cylinder(x, y, 0.23, 1.2, 1.28, '#8d99a8');
        g.lamp(x, y, 1.36, 0.07, level >= 1 ? '#6ff0c2' : '#ff7a8a');
      },
    };
  });
  return [...tanks, {
    depth: PAD.x + PAD.y[0] + 0.1,
    draw: (g, t) => {
      for (let i = 0; i < 8; i++) {
        const p = (t * 0.6 + i / 8) % 1;
        const side = i % 2 ? 1 : -1;
        g.ctx.globalAlpha = at * 0.7 * (1 - p);
        g.ball(PAD.x + side * (0.2 + p * 0.7), PAD.y[0] - side * (0.2 + p * 0.7), 0.1 + p * 0.5, 0.12 + p * 0.2, '#f4f5f7');
      }
      g.ctx.globalAlpha = 1;
    },
  }];
}
export const MAX_PADS = PAD.y.length;

/** Wohin die Kamera bei einer Fahrt schaut. */
export function rideAt(id: RideId, at: number): { x: number; y: number } {
  if (id === 'tractor') return tractorAt(Math.min(at, 0.9999) * ROW * ROWS);
  if (id === 'train') return onRing(RIDE_START + at * SIDE * 4 - 1.5);
  if (id === 'ship') return { x: VOYAGE.from + at * VOYAGE.length, y: SHIP_Y };
  return { x: PAD.x - 0.8, y: PAD.y[0] - 0.8 };
}
/** Abgeerntete Strecke während der Traktorfahrt. */
export const harvestedBy = (drive: Drive | null): number => (drive?.id === 'tractor' ? drive.at * ROW * ROWS : 0);

/** Alle Fahrzeuge am Boden und im Wasser. Das selbst gefahrene ist dabei allein auf seiner Strecke. */
export function fleetItems(fleet: Record<ProjectId, number>, t: number, drive: Drive | null = null): Item[] {
  const some = (count: number, max: number) => Array.from({ length: Math.min(count, max) }, (_, i) => i);
  const trains = Math.min(fleet.locomotive, 3);
  const ships = Math.min(fleet.ship, 3);
  return [
    ...(drive?.id === 'tractor' ? [tractor(Math.min(drive.at, 0.9999) * ROW * ROWS, t)] : some(fleet.tractor, 3).map((n) => tractor(t * 0.7 + n * ROW * 1.3, t))),
    ...(drive?.id === 'train' ? train(RIDE_START + drive.at * SIDE * 4, 0, t) : some(trains, 3).flatMap((n) => train(t * 1.7 + (n * SIDE * 4) / trains, n, t))),
    ...(fleet.locomotive > 0 ? stations(drive?.id === 'train' ? Math.floor(drive.at * 4 + 0.02) : 0) : []),
    ...some(fleet.crane, 2).flatMap((n) => crane(n, t)),
    ...(drive?.id === 'rocket' ? fuelTanks(drive.at) : []),
    ...(drive?.id === 'ship' ? [ship(VOYAGE.from + drive.at * VOYAGE.length, 0, t), ...buoys(drive.at)]
      : some(ships, 3).map((n) => ship(((t * 0.9 + 21 + (n * SEA_WAY) / ships) % SEA_WAY) - 15, n, t))),
    ...some(fleet.submarine, 2).map((n) => submarine(n, t)),
    ...(fleet.ship > 0 ? [containers()] : []),
    ...(fleet.plane > 0 ? [terminal()] : []),
    ...some(fleet.rocket, MAX_PADS).map((n) => pad(n)),
  ];
}
