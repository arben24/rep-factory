import type { BuildingId } from '../../game/state';
import { hash } from './iso';
import type { Iso } from './iso';

const pick = <T>(list: readonly T[], seed: number): T => list[Math.floor(hash(seed) * list.length)]!;

const PLASTER = ['#f2dfc0', '#f0c9a8', '#dfe6ea', '#f3e6a8', '#cfe0c8', '#f0b8a0'] as const;
const ROOFS = ['#c8513f', '#a8443a', '#8a5a44', '#4f6b86', '#b5632f'] as const;
const GLASS_TOWERS = ['#7fb2d6', '#8fc7c4', '#a5aede', '#d9b98c'] as const;
const LEAVES = ['#4f9d4a', '#3f8a4c', '#6aad45', '#2f7d55'] as const;
const GRASS = '#7fc060';

export function tree(g: Iso, x: number, y: number, size: number, seed: number): void {
  const leaf = pick(LEAVES, seed);
  g.stroke([[x, y, 0], [x, y, size * 0.5]], size * 0.13, g.tone('#7a5230'));
  if (hash(seed + 9) < 0.35) {
    // Tanne
    for (let i = 0; i < 3; i++) {
      const z = size * (0.25 + i * 0.3);
      const r = size * (0.34 - i * 0.08);
      g.ctx.fillStyle = g.tone('#2f7350', 0.9 + i * 0.12);
      g.ctx.beginPath();
      g.ctx.moveTo(g.sx(x, y) - r * g.scale, g.sy(x, y, z));
      g.ctx.lineTo(g.sx(x, y) + r * g.scale, g.sy(x, y, z));
      g.ctx.lineTo(g.sx(x, y), g.sy(x, y, z + size * 0.5));
      g.ctx.fill();
    }
    return;
  }
  g.ball(x, y, size * 0.72, size * 0.36, leaf, 0.85);
  g.ball(x - 0.04 * size, y + 0.1 * size, size * 0.86, size * 0.25, leaf, 1.12);
}

/** Kleine Figur. bob lässt sie in die Knie gehen. */
export function person(g: Iso, x: number, y: number, color: string, bob = 0): void {
  g.stroke([[x, y, 0.02], [x, y, 0.15 - bob]], 0.07, g.tone(color));
  g.ball(x, y, 0.22 - bob, 0.045, '#f0c49a');
}

const SHIRTS = ['#e0574b', '#5aa2f5', '#ffb224', '#f4f5f7', '#a78bf0'] as const;

type Draw = (g: Iso, level: number, x: number, y: number, seed: number, t: number) => void;

const house: Draw = (g, level, x, y, seed) => {
  const wall = pick(PLASTER, seed);
  const roof = pick(ROOFS, seed + 1);
  g.flat(x + 0.04, y + 0.04, x + 0.96, y + 0.96, GRASS);
  if (level === 1) {
    tree(g, x + 0.2, y + 0.2, 0.5, seed);
    g.prism(x + 0.28, y + 0.22, x + 0.82, y + 0.72, 0, 0.36, wall);
    g.windows(x + 0.28, y + 0.22, x + 0.82, y + 0.72, 0.04, 0.34, 2, 1, seed);
    g.gable(x + 0.26, y + 0.22, x + 0.82, y + 0.72, 0.36, 0.28, roof, wall);
    g.ball(x + 0.25, y + 0.86, 0.07, 0.09, '#4f9d4a');
    g.ball(x + 0.45, y + 0.88, 0.07, 0.08, '#e37aa0');
  } else if (level === 2) {
    g.prism(x + 0.12, y + 0.18, x + 0.86, y + 0.74, 0, 0.72, wall);
    g.windows(x + 0.12, y + 0.18, x + 0.86, y + 0.74, 0.04, 0.72, 3, 2, seed);
    g.gable(x + 0.1, y + 0.18, x + 0.86, y + 0.74, 0.72, 0.3, roof, wall);
    g.prism(x + 0.3, y + 0.5, x + 0.38, y + 0.58, 0.86, 1.1, '#9a5a48');
    tree(g, x + 0.3, y + 0.9, 0.36, seed + 3);
  } else {
    g.prism(x + 0.1, y + 0.1, x + 0.9, y + 0.82, 0, 1.42, wall, '#b9c2c9');
    g.windows(x + 0.1, y + 0.1, x + 0.9, y + 0.82, 0.06, 1.4, 4, 4, seed);
    for (const z of [0.36, 0.7, 1.04]) g.prism(x + 0.36, y + 0.82, x + 0.64, y + 0.89, z, z + 0.07, roof);
    // Dachgarten
    g.flat(x + 0.18, y + 0.18, x + 0.6, y + 0.74, '#6aad45', 1.43);
    g.ball(x + 0.3, y + 0.34, 1.52, 0.1, '#3f8a4c');
    g.ball(x + 0.46, y + 0.6, 1.5, 0.09, '#4f9d4a');
    g.prism(x + 0.68, y + 0.3, x + 0.84, y + 0.5, 1.42, 1.6, '#dfe6ea');
  }
};

const park: Draw = (g, level, x, y, seed, t) => {
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#74bb58');
  g.flat(x + 0.02, y + 0.46, x + 0.98, y + 0.58, '#dcc896');
  tree(g, x + 0.2, y + 0.22, 0.62, seed);
  tree(g, x + 0.72, y + 0.18, level > 1 ? 0.7 : 0.5, seed + 1);
  if (level > 1) {
    g.round(x + 0.62, y + 0.76, 0.17, '#e6dcc0');
    g.round(x + 0.62, y + 0.76, 0.14, '#58b4dc');
  } else tree(g, x + 0.78, y + 0.8, 0.46, seed + 2);
  if (level > 2) {
    const high = 0.34 + Math.sin(t * 3) * 0.04;
    for (const d of [-0.1, -0.05, 0.05, 0.1]) g.stroke([[x + 0.62, y + 0.76, 0], [x + 0.62 + d / 2, y + 0.76 - d / 2, high], [x + 0.62 + d, y + 0.76 - d, 0.02]], 0.025, g.tone('#d8f2ff'));
    for (let i = 0; i < 7; i++) g.ball(x + 0.1 + i * 0.13, y + 0.64, 0.04, 0.035, pick(['#ff7a8a', '#ffd24a', '#f4f5f7'], seed + i));
  }
  // Frühsport: Auch die Bewohner machen Kniebeugen.
  for (let i = 0; i < level; i++) {
    const bob = Math.max(0, Math.sin(t * 2.2 + seed + i * 0.25)) * 0.06;
    person(g, x + 0.16 + i * 0.16, y + 0.84 - i * 0.05, pick(SHIRTS, seed + i * 5), bob);
  }
  tree(g, x + 0.14, y + 0.72, 0.4, seed + 5);
};

const umbrella = (g: Iso, x: number, y: number, z: number, color: string): void => {
  g.stroke([[x, y, z], [x, y, z + 0.24]], 0.025, g.tone('#f4f5f7'));
  g.round(x, y, 0.1, color, z + 0.24);
  g.round(x, y, 0.045, '#f4f5f7', z + 0.265);
};

const cafe: Draw = (g, level, x, y, seed) => {
  const wall = pick(['#f4e2c8', '#e8cfe0', '#d2e6e2'], seed);
  const accent = pick(['#d9503f', '#2f8f83', '#d98a2b'], seed + 1);
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#d9cdb8');
  const top = 0.4 * level;
  g.prism(x + 0.1, y + 0.1, x + 0.84, y + 0.58, 0, top, wall, '#c9b79a');
  g.windows(x + 0.1, y + 0.1, x + 0.84, y + 0.58, 0.03, top, 3, level, seed);
  // Gestreifte Markise
  for (let i = 0; i < 6; i++) {
    const a = x + 0.1 + (i * 0.74) / 6;
    g.face([[a, y + 0.58, 0.38], [a + 0.74 / 6, y + 0.58, 0.38], [a + 0.74 / 6, y + 0.74, 0.27], [a, y + 0.74, 0.27]], i % 2 ? '#f8f4ea' : accent);
  }
  if (level > 2) {
    umbrella(g, x + 0.3, y + 0.3, top, accent);
    umbrella(g, x + 0.6, y + 0.36, top, '#f3c94a');
  } else g.prism(x + 0.5, y + 0.2, x + 0.62, y + 0.32, top, top + 0.12, '#9aa5ad');
  umbrella(g, x + 0.24, y + 0.88, 0, '#f3c94a');
  umbrella(g, x + 0.62, y + 0.9, 0, accent);
  person(g, x + 0.42, y + 0.9, pick(SHIRTS, seed + 2));
  if (level > 1) person(g, x + 0.8, y + 0.86, pick(SHIRTS, seed + 4));
};

const farm: Draw = (g, level, x, y, seed, t) => {
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#9a7444');
  for (let i = 0; i < 5; i++) g.flat(x + 0.06, y + 0.64 + i * 0.07, x + 0.94, y + 0.675 + i * 0.07, i % 2 ? '#e6c34a' : '#7cb342', 0.01);
  if (level > 2) {
    // Windrad
    g.stroke([[x + 0.16, y + 0.16, 0], [x + 0.16, y + 0.16, 1.25]], 0.05, g.tone('#eef2f5'));
    const [cx, cy] = [g.sx(x + 0.16, y + 0.16), g.sy(x + 0.16, y + 0.16, 1.25)];
    for (let i = 0; i < 3; i++) {
      const a = t * 1.6 + seed + (i * Math.PI * 2) / 3;
      g.ctx.strokeStyle = g.tone('#f8fafc');
      g.ctx.lineWidth = Math.max(0.7, g.scale * 0.05);
      g.ctx.beginPath();
      g.ctx.moveTo(cx, cy);
      g.ctx.lineTo(cx + Math.cos(a) * g.scale * 0.5, cy + Math.sin(a) * g.scale * 0.5);
      g.ctx.stroke();
    }
  }
  if (level > 1) {
    g.cylinder(x + 0.84, y + 0.2, 0.09, 0, 0.72, '#c9d2d9');
    g.ball(x + 0.84, y + 0.2, 0.73, 0.125, '#aab6c0');
  }
  g.prism(x + 0.24, y + 0.16, x + 0.72, y + 0.56, 0, 0.36, '#b8402f');
  g.face([[x + 0.4, y + 0.56, 0], [x + 0.56, y + 0.56, 0], [x + 0.56, y + 0.56, 0.24], [x + 0.4, y + 0.56, 0.24]], '#f4efe6');
  g.gable(x + 0.22, y + 0.16, x + 0.72, y + 0.56, 0.36, 0.28, '#6b4a3a', '#b8402f');
  g.ball(x + 0.84, y + 0.52, 0.07, 0.07, '#e9cf6a');
};

const market: Draw = (g, level, x, y, seed) => {
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#cfc5b4');
  const top = 0.3 + level * 0.12;
  if (level > 2) {
    // Uhrturm
    g.prism(x + 0.1, y + 0.1, x + 0.32, y + 0.32, 0, 1.5, '#c9764f');
    g.face([[x + 0.1, y + 0.32, 1.5], [x + 0.32, y + 0.32, 1.5], [x + 0.21, y + 0.21, 1.85]], '#4c8f84');
    g.face([[x + 0.32, y + 0.1, 1.5], [x + 0.32, y + 0.32, 1.5], [x + 0.21, y + 0.21, 1.85]], '#4c8f84', 0.75);
    g.lamp(x + 0.21, y + 0.32, 1.32, 0.07, g.lightsOn ? '#ffe9b0' : '#fbfaf2');
  }
  g.prism(x + 0.14, y + 0.3, x + 0.9, y + 0.76, 0, top, '#c9764f');
  g.windows(x + 0.14, y + 0.3, x + 0.9, y + 0.76, 0.02, top, 4, 1, seed);
  g.gable(x + 0.12, y + 0.3, x + 0.9, y + 0.76, top, 0.3, g.lightsOn ? '#e8c878' : '#a8dbe4', '#c9764f');
  for (let i = 1; i < 5; i++) {
    const a = x + 0.12 + i * 0.156;
    g.stroke([[a, y + 0.8, top], [a, y + 0.53, top + 0.3]], 0.018, g.tone('#f4f5f7'));
  }
  for (let i = 0; i < level; i++) {
    const a = x + 0.14 + i * 0.27;
    g.prism(a, y + 0.86, a + 0.18, y + 0.95, 0, 0.1, '#9a6a40', pick(['#e0574b', '#ffb224', '#6aad45'], seed + i));
  }
};

const tower: Draw = (g, level, x, y, seed, t) => {
  const glass = pick(GLASS_TOWERS, seed);
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#c4c9cf');
  const high = [1.9, 3, 4.1][level - 1]!;
  g.prism(x + 0.1, y + 0.1, x + 0.9, y + 0.9, 0, 0.3, '#e2e6ea');
  g.windows(x + 0.1, y + 0.1, x + 0.9, y + 0.9, 0, 0.28, 3, 1, seed + 50);
  const steps = level === 1 ? [high] : level === 2 ? [high * 0.72, high] : [high * 0.55, high * 0.82, high];
  let z = 0.3;
  steps.forEach((to, i) => {
    const inset = 0.16 + i * 0.08;
    g.prism(x + inset, y + inset, x + 1 - inset, y + 1 - inset, z, to, glass, '#dfe6ea');
    g.windows(x + inset, y + inset, x + 1 - inset, y + 1 - inset, z, to, 4, Math.round((to - z) * 4), seed + i);
    z = to;
  });
  if (level > 2) {
    g.stroke([[x + 0.5, y + 0.5, high], [x + 0.5, y + 0.5, high + 0.7]], 0.04, g.tone('#e9edf2'));
    if (Math.sin(t * 2.5 + seed) > 0) g.lamp(x + 0.5, y + 0.5, high + 0.72, 0.06, '#ff5a4a');
  } else if (level === 2) g.round(x + 0.5, y + 0.5, 0.16, '#4c8f84', high + 0.01);
  else g.prism(x + 0.36, y + 0.36, x + 0.6, y + 0.6, high, high + 0.14, '#b9c2c9');
};

const CABINS = ['#e0574b', '#ffb224', '#5aa2f5', '#6ad08f', '#a78bf0', '#ff8ab0'] as const;
const wheel: Draw = (g, level, x, y, seed, t) => {
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#e0cfae');
  const r = [0.62, 0.84, 1.08][level - 1]!;
  const hub = r + 0.24;
  const { ctx } = g;
  const [cx, cy] = [g.sx(x + 0.5, y + 0.5), g.sy(x + 0.5, y + 0.5, hub)];
  const size = r * g.scale * g.rise;
  for (const side of [-1, 1]) g.stroke([[x + 0.5 + side * 0.3, y + 0.5 - side * 0.3, 0], [x + 0.5, y + 0.5, hub]], 0.06, g.tone('#f4f5f7'));
  ctx.strokeStyle = g.lightsOn ? '#ffd98a' : g.tone('#e9edf2');
  ctx.lineWidth = Math.max(0.8, g.scale * 0.045);
  ctx.beginPath();
  ctx.arc(cx, cy, size, 0, Math.PI * 2);
  const count = 6 + level * 2;
  const spin = t * 0.35 + seed;
  for (let i = 0; i < count; i++) {
    const a = spin + (i * Math.PI * 2) / count;
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * size, cy + Math.sin(a) * size);
  }
  ctx.stroke();
  for (let i = 0; i < count; i++) {
    const a = spin + (i * Math.PI * 2) / count;
    ctx.fillStyle = g.lightsOn ? CABINS[i % CABINS.length]! : g.tone(CABINS[i % CABINS.length]!);
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * size, cy + Math.sin(a) * size + g.scale * 0.06, Math.max(1, g.scale * 0.1), 0, Math.PI * 2);
    ctx.fill();
  }
  g.prism(x + 0.1, y + 0.76, x + 0.34, y + 0.92, 0, 0.22, '#d9503f', '#f8f4ea');
  person(g, x + 0.6, y + 0.9, pick(SHIRTS, seed));
  person(g, x + 0.74, y + 0.88, pick(SHIRTS, seed + 1));
};

const stadium: Draw = (g, level, x, y, seed, t) => {
  const [cx, cy] = [x + 0.5, y + 0.5];
  const high = 0.24 + level * 0.12;
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#b9c0c6');
  const mast = (mx: number, my: number) => {
    g.stroke([[mx, my, 0], [mx, my, 1.05]], 0.03, g.tone('#dfe6ea'));
    g.lamp(mx, my, 1.08, 0.07, g.lightsOn ? '#fffbe0' : '#f4f5f7');
  };
  if (level > 1) {
    mast(x + 0.08, y + 0.08);
    mast(x + 0.92, y + 0.08);
  }
  g.cylinder(cx, cy, 0.45, 0, high, '#e9edf2', level > 2 ? '#f8fafc' : '#c8553f');
  g.round(cx, cy, 0.36, level > 2 ? '#c8553f' : '#d98a6a', high);
  g.round(cx, cy, 0.27, '#58b04f', high - 0.02, g.lightsOn ? 1.7 : 1);
  g.stroke([[cx - 0.19, cy + 0.19, high], [cx + 0.19, cy - 0.19, high]], 0.018, g.tone('#f4f5f7', 1.4));
  for (let i = 0; i < 3; i++) {
    const a = t * 0.7 + seed + i * 0.35;
    g.ball(cx + Math.cos(a) * 0.22, cy + Math.sin(a) * 0.22, high + 0.04, 0.03, pick(SHIRTS, i));
  }
  if (level > 1) mast(x + 0.08, y + 0.92);
};

const observatory: Draw = (g, level, x, y, seed, t) => {
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#6aad58');
  g.round(x + 0.5, y + 0.5, 0.42, '#b9a98c', 0.02);
  tree(g, x + 0.14, y + 0.14, 0.44, seed);
  const r = 0.2 + level * 0.045;
  const high = 0.25 + level * 0.16;
  g.cylinder(x + 0.5, y + 0.5, r, 0.03, high, '#eef1f4');
  // Kuppel mit Spalt
  const { ctx } = g;
  const [cx, cy, rx] = [g.sx(x + 0.5, y + 0.5), g.sy(x + 0.5, y + 0.5, high), r * Math.SQRT2 * g.scale];
  ctx.fillStyle = g.tone('#8fa6c4');
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, rx / 2, 0, 0, Math.PI);
  ctx.ellipse(cx, cy, rx, rx * g.rise, 0, Math.PI, 0);
  ctx.fill();
  const turn = Math.sin(t * 0.2 + seed) * 0.5;
  ctx.strokeStyle = g.lightsOn ? '#ffe9b0' : g.tone('#33445c');
  ctx.lineWidth = Math.max(1, g.scale * 0.1);
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(0.5, rx * Math.abs(turn)), rx * 0.92 * g.rise, 0, turn < 0 ? Math.PI * 1.08 : -Math.PI * 0.08, Math.PI * 1.5, turn >= 0);
  ctx.stroke();
  if (level > 1) {
    // Parabolantenne
    g.stroke([[x + 0.18, y + 0.84, 0], [x + 0.18, y + 0.84, 0.26]], 0.04, g.tone('#9aa5ad'));
    g.round(x + 0.18, y + 0.84, 0.11, '#f4f5f7', 0.3);
  }
  if (level > 2) tree(g, x + 0.84, y + 0.86, 0.4, seed + 2);
};

// --- Geschenke aus Aufträgen

const playground: Draw = (g, _level, x, y, seed, t) => {
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#74bb58');
  g.flat(x + 0.1, y + 0.1, x + 0.9, y + 0.9, '#ecd59a');
  // Rutsche
  g.prism(x + 0.14, y + 0.16, x + 0.34, y + 0.36, 0, 0.46, '#3f84dd');
  g.gable(x + 0.12, y + 0.16, x + 0.34, y + 0.36, 0.62, 0.16, '#e0574b', '#e0574b');
  for (const [px, py] of [[0.14, 0.36], [0.34, 0.36], [0.34, 0.16]] as const) g.stroke([[x + px, y + py, 0.46], [x + px, y + py, 0.62]], 0.025, g.tone('#f4f5f7'));
  g.face([[x + 0.34, y + 0.18, 0.44], [x + 0.34, y + 0.34, 0.44], [x + 0.74, y + 0.34, 0.03], [x + 0.74, y + 0.18, 0.03]], '#ffb224');
  const slide = (t * 0.45 + seed) % 1;
  person(g, x + 0.34 + slide * 0.4, y + 0.26, '#ff8ab0');
  // Schaukel
  const swing = Math.sin(t * 2.4 + seed) * 0.16;
  g.stroke([[x + 0.2, y + 0.84, 0], [x + 0.28, y + 0.76, 0.5], [x + 0.72, y + 0.76, 0.5], [x + 0.8, y + 0.84, 0]], 0.035, g.tone('#e0574b'));
  for (const sx of [0.4, 0.46]) g.stroke([[x + sx, y + 0.76, 0.5], [x + sx, y + 0.76 + swing, 0.14]], 0.014, g.tone('#56616e'));
  person(g, x + 0.43, y + 0.76 + swing, '#5aa2f5');
  person(g, x + 0.62, y + 0.58, '#6ad08f', Math.abs(Math.sin(t * 5)) * -0.06);
};

const fountain: Draw = (g, _level, x, y, _seed, t) => {
  const [cx, cy] = [x + 0.5, y + 0.5];
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#d9cdb8');
  g.round(cx, cy, 0.45, '#c4b598', 0.01);
  g.cylinder(cx, cy, 0.33, 0, 0.13, '#e9e4d8');
  g.round(cx, cy, 0.28, '#58b4dc', 0.13);
  g.cylinder(cx, cy, 0.05, 0.12, 0.42, '#e9e4d8');
  g.cylinder(cx, cy, 0.14, 0.42, 0.48, '#e9e4d8', '#58b4dc');
  const water = g.lightsOn ? '#9fe3ff' : g.tone('#d8f2ff');
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + 0.2;
    const [dx, dy] = [Math.cos(a), Math.sin(a)];
    const high = 0.62 + Math.sin(t * 4 + i) * 0.03;
    g.stroke([[cx, cy, 0.5], [cx + dx * 0.08, cy + dy * 0.08, high], [cx + dx * 0.17, cy + dy * 0.17, 0.46], [cx + dx * 0.22, cy + dy * 0.22, 0.14]], 0.022, water);
  }
  g.stroke([[cx, cy, 0.5], [cx, cy, 0.84 + Math.sin(t * 5) * 0.05]], 0.035, water);
  for (const [px, py] of [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]] as const) g.ball(x + px, y + py, 0.06, 0.07, '#e37aa0');
};

const stage: Draw = (g, _level, x, y, seed, t) => {
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#8cc46c');
  g.prism(x + 0.14, y + 0.1, x + 0.86, y + 0.46, 0, 0.14, '#7a5230', '#b98250');
  g.face([[x + 0.14, y + 0.1, 0.14], [x + 0.86, y + 0.1, 0.14], [x + 0.86, y + 0.1, 0.78], [x + 0.14, y + 0.1, 0.78]], '#4b3a78');
  for (let i = 0; i < 2; i++) person(g, x + 0.36 + i * 0.26, y + 0.28, pick(SHIRTS, seed + i), -0.14 - Math.abs(Math.sin(t * 4 + i)) * 0.03);
  for (const px of [0.14, 0.86]) g.stroke([[x + px, y + 0.46, 0.14], [x + px, y + 0.46, 0.78]], 0.035, g.tone('#dfe6ea'));
  g.face([[x + 0.1, y + 0.06, 0.92], [x + 0.9, y + 0.06, 0.92], [x + 0.9, y + 0.5, 0.78], [x + 0.1, y + 0.5, 0.78]], '#e0574b');
  for (let i = 0; i < 6; i++) g.lamp(x + 0.16 + i * 0.136, y + 0.5, 0.76, 0.035, !g.power ? g.tone('#7a5a5a') : Math.sin(t * 5 + i * 1.7) > 0 ? '#ffe27a' : '#ff8ab0');
  // Publikum
  for (let i = 0; i < 9; i++) person(g, x + 0.2 + (i % 5) * 0.15, y + 0.66 + Math.floor(i / 5) * 0.16, pick(SHIRTS, seed + i * 3), -Math.abs(Math.sin(t * 4 + i)) * 0.05);
};

const pool: Draw = (g, _level, x, y, seed, t) => {
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#8cc46c');
  g.flat(x + 0.08, y + 0.16, x + 0.92, y + 0.74, '#efe6d2');
  g.flat(x + 0.14, y + 0.22, x + 0.86, y + 0.68, '#49b6e6', 0.005, g.lightsOn ? 1.5 : 1);
  for (let i = 1; i < 4; i++) g.stroke([[x + 0.16, y + 0.22 + i * 0.115], [x + 0.84, y + 0.22 + i * 0.115]], 0.012, g.tone('#f4f5f7'));
  for (let i = 0; i < 3; i++) {
    const way = (t * 0.16 + hash(seed + i)) % 2;
    const px = x + 0.2 + (way < 1 ? way : 2 - way) * 0.6;
    const py = y + 0.28 + i * 0.13;
    g.ball(px, py, 0.02, 0.045, '#f0c49a');
    g.ball(px - 0.07, py, 0.01, 0.025, '#e8f8ff');
  }
  g.prism(x + 0.12, y + 0.4, x + 0.18, y + 0.48, 0, 0.34, '#f4f5f7');
  g.flat(x + 0.12, y + 0.41, x + 0.34, y + 0.47, '#5aa2f5', 0.35);
  umbrella(g, x + 0.26, y + 0.88, 0, '#e0574b');
  umbrella(g, x + 0.66, y + 0.88, 0, '#ffb224');
  person(g, x + 0.46, y + 0.86, pick(SHIRTS, seed));
};

const balloon: Draw = (g, _level, x, y, seed, t) => {
  const [cx, cy] = [x + 0.5, y + 0.5];
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#8cc46c');
  g.round(cx, cy, 0.34, '#efe6d2', 0.01);
  g.round(cx, cy, 0.26, '#e0574b', 0.02);
  g.round(cx, cy, 0.18, '#efe6d2', 0.03);
  const z = 0.1 + Math.max(0, Math.sin(t * 0.22 + seed)) * 1.5;
  g.stroke([[cx, cy, 0], [cx, cy, z]], 0.014, g.tone('#56616e'));
  g.prism(cx - 0.07, cy - 0.07, cx + 0.07, cy + 0.07, z, z + 0.12, '#8a5a34');
  const { ctx } = g;
  const [sx, sy] = [g.sx(cx, cy), g.sy(cx, cy, z + 0.66)];
  const r = g.scale * 0.34;
  for (const d of [-0.05, 0.05]) g.stroke([[cx + d, cy - d, z + 0.12], [cx + d * 2.6, cy - d * 2.6, z + 0.42]], 0.012, g.tone('#3a4552'));
  const flame = g.lightsOn ? 1.6 : 1;
  const shape = (width: number, color: string) => {
    ctx.fillStyle = g.tone(color, flame);
    ctx.beginPath();
    ctx.moveTo(sx - width * 0.35, sy + r * 1.05);
    ctx.bezierCurveTo(sx - width * 1.5, sy - r * 0.1, sx - width, sy - r * 1.05, sx, sy - r * 1.05);
    ctx.bezierCurveTo(sx + width, sy - r * 1.05, sx + width * 1.5, sy - r * 0.1, sx + width * 0.35, sy + r * 1.05);
    ctx.fill();
  };
  shape(r, '#e0574b');
  shape(r * 0.62, '#ffd24a');
  shape(r * 0.24, '#e0574b');
  person(g, x + 0.2, y + 0.82, pick(SHIRTS, seed));
};

const statue: Draw = (g, _level, x, y, seed, t) => {
  const [cx, cy] = [x + 0.5, y + 0.5];
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#74bb58');
  g.round(cx, cy, 0.38, '#dcc896', 0.01);
  g.prism(cx - 0.22, cy - 0.22, cx + 0.22, cy + 0.22, 0, 0.16, '#c4c9cf');
  g.prism(cx - 0.15, cy - 0.15, cx + 0.15, cy + 0.15, 0.16, 0.5, '#e2e6ea');
  // Goldene Figur in der Kniebeuge
  const gold = g.lightsOn ? '#ffd866' : g.tone('#f2b92e');
  const z = 0.5;
  g.stroke([[cx - 0.02, cy + 0.02, z], [cx + 0.12, cy - 0.12, z + 0.2], [cx - 0.06, cy + 0.06, z + 0.24]], 0.085, gold);
  g.stroke([[cx - 0.06, cy + 0.06, z + 0.24], [cx + 0.02, cy - 0.02, z + 0.52]], 0.11, gold);
  g.stroke([[cx + 0.02, cy - 0.02, z + 0.48], [cx + 0.19, cy - 0.19, z + 0.5]], 0.06, gold);
  g.lamp(cx + 0.045, cy - 0.045, z + 0.68, 0.085, gold);
  const shine = (t * 0.5 + seed) % 1;
  if (shine < 0.2) g.lamp(cx + 0.02, cy - 0.02, z + 0.74, 0.05 * Math.sin((shine / 0.2) * Math.PI), '#ffffff');
  for (const [px, py] of [[0.14, 0.14], [0.86, 0.14], [0.14, 0.86], [0.86, 0.86]] as const) g.ball(x + px, y + py, 0.07, 0.08, '#3f8a4c');
  person(g, x + 0.3, y + 0.9, pick(SHIRTS, seed + 2));
};

const DRAW: Record<BuildingId, Draw> = {
  house, park, cafe, farm, market, tower, wheel, stadium, observatory, playground, fountain, stage, pool, balloon, statue,
};

export const drawBuilding = (g: Iso, type: BuildingId, level: number, x: number, y: number, seed: number, t: number): void =>
  DRAW[type](g, level, x, y, seed, t);

/** Ungefähre Höhe in Feldern, damit ein Tippen auf die Fassade das richtige Haus trifft. */
const HEIGHT: Record<BuildingId, readonly number[]> = {
  house: [0.6, 1, 1.5], park: [0.5, 0.5, 0.5], cafe: [0.5, 0.9, 1.3], farm: [0.6, 0.7, 0.7], market: [0.7, 0.8, 1],
  tower: [1.9, 3, 4.1], wheel: [1.4, 1.9, 2.4], stadium: [0.4, 0.5, 0.6], observatory: [0.7, 0.9, 1.1],
  playground: [0.8], fountain: [0.9], stage: [0.9], pool: [0.4], balloon: [1.3], statue: [1.3],
};
export const buildingHeight = (type: BuildingId, level: number): number => HEIGHT[type][level - 1]!;
