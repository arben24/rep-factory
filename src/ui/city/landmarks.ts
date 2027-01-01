import { hash } from './iso';
import type { Iso } from './iso';
import { SHIRTS, person, pick, tree } from './kit';
import type { Draw } from './kit';

/** Spitzes Runddach. */
function cone(g: Iso, x: number, y: number, r: number, z: number, high: number, color: string, stripe?: string): void {
  const { ctx } = g;
  const [cx, cy, rx, top] = [g.sx(x, y), g.sy(x, y, z), r * Math.SQRT2 * g.scale, g.sy(x, y, z + high)];
  ctx.fillStyle = g.tone(color);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, rx / 2, 0, 0, Math.PI);
  ctx.lineTo(cx, top);
  ctx.fill();
  ctx.fillStyle = g.tone(stripe ?? color, stripe ? 1 : 0.75);
  for (const [from, to] of stripe ? [[0.1, 0.3], [0.5, 0.7]] : [[0, 0.4]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, rx / 2, 0, Math.PI * from!, Math.PI * to!);
    ctx.lineTo(cx, top);
    ctx.fill();
  }
}

/** Halbkugel aus Glas, durch die man hindurchsieht. */
function glassDome(g: Iso, x: number, y: number, r: number, z: number): void {
  const { ctx } = g;
  const [cx, cy, rx] = [g.sx(x, y), g.sy(x, y, z), r * Math.SQRT2 * g.scale];
  ctx.globalAlpha = 0.32;
  ctx.fillStyle = g.lightsOn ? '#ffe9b0' : g.tone('#bfeaf5');
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, rx / 2, 0, 0, Math.PI);
  ctx.ellipse(cx, cy, rx, rx * 0.95 * g.rise, 0, Math.PI, 0);
  ctx.fill();
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = g.tone('#f4fbfd');
  ctx.lineWidth = Math.max(0.6, g.scale * 0.025);
  for (const k of [1, 0.45]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * k, rx * 0.95 * g.rise, 0, Math.PI, 0);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(cx, cy - rx * 0.5 * g.rise, rx * 0.84, rx * 0.34, 0, 0, Math.PI);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export const firehouse: Draw = (g, level, x, y, seed, t) => {
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#b9c0c6');
  const top = [0.44, 0.72, 0.72][level - 1]!;
  const tower = [0.8, 1.2, 1.75][level - 1]!;
  g.prism(x + 0.08, y + 0.1, x + 0.28, y + 0.3, 0, tower, '#b8402f', '#e9edf2');
  g.windows(x + 0.08, y + 0.1, x + 0.28, y + 0.3, tower - 0.34, tower - 0.04, 1, 1, seed);
  g.prism(x + 0.16, y + 0.2, x + 0.9, y + 0.7, 0, top, '#c8473d', '#dfe3e8');
  if (level > 1) g.windows(x + 0.16, y + 0.2, x + 0.9, y + 0.7, 0.4, top, 4, 1, seed);
  for (let i = 0; i < 3; i++) {
    const a = x + 0.2 + i * 0.235;
    g.face([[a, y + 0.7, 0], [a + 0.19, y + 0.7, 0], [a + 0.19, y + 0.7, 0.3], [a, y + 0.7, 0.3]], i < level ? '#f4f5f7' : '#8a3a32');
    for (const z of [0.1, 0.2]) g.stroke([[a, y + 0.7, z], [a + 0.19, y + 0.7, z]], 0.012, g.tone('#aab6c3'));
  }
  // Ein Löschzug steht bereit.
  if (level > 2) {
    g.prism(x + 0.44, y + 0.76, x + 0.62, y + 0.96, 0.04, 0.2, '#e0463a', '#f4f5f7');
    g.stroke([[x + 0.53, y + 0.78, 0.23], [x + 0.53, y + 0.98, 0.25]], 0.05, g.tone('#c9d2d9'));
  }
  const on = Math.sin(t * 8 + seed) > 0;
  g.lamp(x + 0.18, y + 0.2, tower + 0.06, 0.05, g.power && on ? '#5ab4ff' : g.tone('#2f5f8f'));
  person(g, x + 0.8, y + 0.88, '#3a4552');
};

export const storage: Draw = (g, level, x, y, _seed, t) => {
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#9aa5ad');
  g.stroke([[x + 0.3, y + 0.52, 0.03], [x + 0.7, y + 0.52, 0.03]], 0.04, g.tone('#ffb224'));
  if (level > 2)
    for (const px of [0.16, 0.5, 0.84]) {
      g.stroke([[x + px, y + 0.1, 0], [x + px, y + 0.1, 1.1]], 0.03, g.tone('#56616e'));
      g.stroke([[x + px - 0.07, y + 0.1, 0.98], [x + px + 0.07, y + 0.1, 0.98]], 0.025, g.tone('#56616e'));
    }
  const places = [[0.3, 0.32], [0.7, 0.32], [0.3, 0.72], [0.7, 0.72]] as const;
  const high = 0.34 + level * 0.18;
  places.slice(0, level + 1).forEach(([px, py], i) => {
    g.cylinder(x + px, y + py, 0.15, 0, high, '#e9edf2');
    g.cylinder(x + px, y + py, 0.06, high, high + 0.08, '#aab6c3');
    // Leuchtbalken laufen nach oben, solange Strom da ist.
    for (let k = 0; k < 4; k++) {
      const lit = g.power && Math.floor(t * 3 + i) % 5 >= k;
      const z = 0.1 + (k * (high - 0.16)) / 4;
      g.stroke([[x + px + 0.05, y + py + 0.16, z], [x + px + 0.16, y + py + 0.05, z]], 0.055, lit ? '#6ff0c2' : g.tone('#56616e'));
    }
  });
};

export const school: Draw = (g, level, x, y, seed, t) => {
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#d9cdb8');
  const top = [0.42, 0.78, 1.05][level - 1]!;
  g.prism(x + 0.08, y + 0.1, x + 0.92, y + 0.46, 0, top, '#f0cf7a', '#c8513f');
  g.windows(x + 0.08, y + 0.1, x + 0.92, y + 0.46, 0.03, top, 5, level, seed);
  // Mittelbau mit Uhr
  g.prism(x + 0.4, y + 0.3, x + 0.62, y + 0.54, 0, top + 0.16, '#e9b85a');
  g.gable(x + 0.38, y + 0.3, x + 0.62, y + 0.54, top + 0.16, 0.16, '#c8513f', '#e9b85a');
  g.lamp(x + 0.51, y + 0.54, top + 0.04, 0.05, g.lightsOn ? '#ffe9b0' : g.tone('#fbfaf2'));
  g.face([[x + 0.46, y + 0.54, 0], [x + 0.56, y + 0.54, 0], [x + 0.56, y + 0.54, 0.2], [x + 0.46, y + 0.54, 0.2]], '#8a5a34');
  // Fahne
  g.stroke([[x + 0.12, y + 0.62, 0], [x + 0.12, y + 0.62, 0.72]], 0.025, g.tone('#f4f5f7'));
  const wind = Math.sin(t * 4 + seed) * 0.03;
  g.face([[x + 0.12, y + 0.62, 0.72], [x + 0.3, y + 0.6, 0.7 + wind], [x + 0.3, y + 0.6, 0.58 + wind], [x + 0.12, y + 0.62, 0.58]], '#5aa2f5');
  // Pause auf dem Hof: Die Kinder springen Hampelmänner.
  for (let i = 0; i < 2 + level * 2; i++) person(g, x + 0.24 + (i % 4) * 0.18, y + 0.72 + Math.floor(i / 4) * 0.15, pick(SHIRTS, seed + i * 3), -Math.abs(Math.sin(t * 4.5 + i * 0.6)) * 0.07);
  if (level > 1) tree(g, x + 0.9, y + 0.66, 0.42, seed);
};

export const hospital: Draw = (g, level, x, y, seed, t) => {
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#c4c9cf');
  const top = [0.5, 1.1, 1.7][level - 1]!;
  g.prism(x + 0.1, y + 0.1, x + 0.88, y + 0.6, 0, top, '#f4f6f8', '#dfe6ea');
  g.windows(x + 0.1, y + 0.1, x + 0.88, y + 0.6, 0.06, top - 0.06, 4, level + 1, seed);
  if (level > 1) {
    g.prism(x + 0.1, y + 0.5, x + 0.5, y + 0.8, 0, 0.5, '#e6edf2', '#dfe6ea');
    g.windows(x + 0.1, y + 0.5, x + 0.5, y + 0.8, 0.04, 0.48, 2, 1, seed + 4);
  }
  // Kreuz auf der rechten Wand
  const [cy, cz] = [y + 0.35, top - 0.17];
  for (const [dy, dz] of [[0.12, 0.04], [0.04, 0.12]] as const)
    g.face([[x + 0.885, cy - dy, cz - dz], [x + 0.885, cy + dy, cz - dz], [x + 0.885, cy + dy, cz + dz], [x + 0.885, cy - dy, cz + dz]], '#e0463a', g.lightsOn ? 1.5 : 1.1);
  if (level > 2) {
    // Landeplatz
    g.round(x + 0.49, y + 0.35, 0.19, '#56616e', top + 0.01);
    g.round(x + 0.49, y + 0.35, 0.15, '#f4f5f7', top + 0.015);
    g.round(x + 0.49, y + 0.35, 0.12, '#56616e', top + 0.02);
  } else g.prism(x + 0.3, y + 0.24, x + 0.46, y + 0.4, top, top + 0.1, '#aab6c3');
  // Krankenwagen
  g.prism(x + 0.58, y + 0.76, x + 0.86, y + 0.9, 0.03, 0.2, '#f8fafc');
  g.stroke([[x + 0.58, y + 0.905, 0.1], [x + 0.86, y + 0.905, 0.1]], 0.03, g.tone('#e0463a'));
  g.lamp(x + 0.8, y + 0.83, 0.23, 0.035, Math.sin(t * 7 + seed) > 0 ? '#5ab4ff' : '#2f5f8f');
  tree(g, x + 0.16, y + 0.9, 0.34, seed + 2);
};

export const castle: Draw = (g, level, x, y, seed, t) => {
  const stone = '#c9c2b4';
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#74bb58');
  if (level > 2) g.flat(x + 0.06, y + 0.06, x + 0.94, y + 0.94, '#58b4dc', 0.004);
  g.flat(x + 0.13, y + 0.13, x + 0.87, y + 0.87, '#a9a08f', 0.01);
  const keep = [1.15, 1.3, 1.5][level - 1]!;
  const spire = (px: number, py: number, r: number, high: number, roof: string) => {
    g.cylinder(x + px, y + py, r, 0, high, stone);
    cone(g, x + px, y + py, r * 1.25, high, r * 3, roof);
    g.lamp(x + px + r * 0.5, y + py + r * 0.5, high * 0.75, 0.035, g.lightsOn ? '#ffd98a' : g.tone('#4c5a6a'));
  };
  const blue = '#4f6fb0';
  if (level > 1) spire(0.22, 0.22, 0.09, 0.85, blue);
  g.cylinder(x + 0.48, y + 0.46, level === 1 ? 0.2 : 0.16, 0, keep, stone);
  for (let i = 0; i < 3; i++) {
    const [a, z] = [0.5 + (i % 2) * 0.55, keep - 0.2 - i * 0.24];
    const r = (level === 1 ? 0.2 : 0.16) * 0.95;
    g.stroke([[x + 0.48 + Math.cos(a) * r, y + 0.46 + Math.sin(a) * r, z], [x + 0.48 + Math.cos(a) * r, y + 0.46 + Math.sin(a) * r, z + 0.07]], 0.05, g.lightsOn ? '#ffd98a' : g.tone('#4c5a6a'));
  }
  cone(g, x + 0.48, y + 0.46, level === 1 ? 0.24 : 0.2, keep, 0.55, '#c8513f');
  const flag = keep + 0.55;
  g.stroke([[x + 0.48, y + 0.46, flag], [x + 0.48, y + 0.46, flag + 0.24]], 0.02, g.tone('#f4f5f7'));
  g.face([[x + 0.48, y + 0.46, flag + 0.24], [x + 0.64, y + 0.42, flag + 0.19 + Math.sin(t * 4 + seed) * 0.03], [x + 0.48, y + 0.46, flag + 0.12]], '#ffb224');
  if (level > 1) {
    spire(0.78, 0.22, 0.09, 0.75, blue);
    spire(0.22, 0.78, 0.09, 0.75, blue);
    g.prism(x + 0.22, y + 0.74, x + 0.78, y + 0.82, 0, 0.36, stone);
    g.prism(x + 0.74, y + 0.22, x + 0.82, y + 0.78, 0, 0.36, stone);
    for (let i = 0; i < 5; i++) {
      g.prism(x + 0.3 + i * 0.09, y + 0.74, x + 0.35 + i * 0.09, y + 0.82, 0.36, 0.43, stone);
      g.prism(x + 0.74, y + 0.3 + i * 0.09, x + 0.82, y + 0.35 + i * 0.09, 0.36, 0.43, stone);
    }
    g.face([[x + 0.43, y + 0.82, 0], [x + 0.57, y + 0.82, 0], [x + 0.57, y + 0.82, 0.2], [x + 0.5, y + 0.82, 0.26], [x + 0.43, y + 0.82, 0.2]], '#6b4a2c');
    spire(0.78, 0.78, 0.09, 0.85, blue);
    if (level > 2) g.flat(x + 0.44, y + 0.82, x + 0.56, y + 0.97, '#8a5a34', 0.02);
  } else {
    tree(g, x + 0.82, y + 0.26, 0.5, seed);
    person(g, x + 0.3, y + 0.84, pick(SHIRTS, seed));
  }
};

export const dome: Draw = (g, level, x, y, seed, t) => {
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#cfd3d6');
  const r = [0.3, 0.35, 0.4][level - 1]!;
  g.cylinder(x + 0.5, y + 0.5, r + 0.03, 0, 0.12, '#dfe6ea', '#7fc060');
  // Ein kleines Viertel unter Glas
  const plan = [[-0.1, -0.12, 0.34], [0.12, -0.06, 0.26], [-0.04, 0.12, 0.2], [0.14, 0.14, 0.16]] as const;
  plan.slice(0, level + 1).forEach(([dx, dy, high], i) => {
    const [a, b, z] = [x + 0.5 + dx, y + 0.5 + dy, 0.12 + high * (0.55 + level * 0.17)];
    g.prism(a - 0.07, b - 0.07, a + 0.07, b + 0.07, 0.12, z, pick(['#f2dfc0', '#a5aede', '#8fc7c4', '#f0b8a0'], seed + i));
    g.windows(a - 0.07, b - 0.07, a + 0.07, b + 0.07, 0.14, z, 2, 2 + level, seed + i);
  });
  tree(g, x + 0.38, y + 0.66, 0.24, seed);
  glassDome(g, x + 0.5, y + 0.5, r, 0.12);
  if (level > 1) for (const [px, py] of [[0.12, 0.86], [0.86, 0.12]] as const) {
    g.cylinder(x + px, y + py, 0.08, 0, 0.08, '#dfe6ea', '#7fc060');
    glassDome(g, x + px, y + py, 0.08, 0.08);
  }
  if (level > 2 && Math.sin(t * 2.5 + seed) > 0) g.lamp(x + 0.5, y + 0.5, 0.12 + r * 1.36, 0.045, '#6ff0c2');
};

// --- Weitere Geschenke

export const carousel: Draw = (g, _level, x, y, seed, t) => {
  const [cx, cy] = [x + 0.5, y + 0.46];
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#e0cfae');
  g.cylinder(cx, cy, 0.34, 0, 0.08, '#d9503f', '#f8f4ea');
  const horses = Array.from({ length: 7 }, (_, i) => {
    const a = t * 0.9 + seed + (i * Math.PI * 2) / 7;
    return { px: cx + Math.cos(a) * 0.25, py: cy + Math.sin(a) * 0.25, z: 0.2 + Math.sin(t * 3 + i * 2) * 0.05, i };
  }).sort((a, b) => a.px + a.py - b.px - b.py);
  const ride = ({ px, py, z, i }: (typeof horses)[number]) => {
    g.stroke([[px, py, 0.08], [px, py, 0.58]], 0.018, g.tone('#f2c14b'));
    g.ball(px, py, z, 0.06, ['#f4f5f7', '#8a5a34', '#3a4552', '#ff8ab0'][i % 4]!);
    g.ball(px, py, z + 0.1, 0.04, '#f0c49a');
  };
  horses.filter((h) => h.px + h.py < cx + cy).forEach(ride);
  g.cylinder(cx, cy, 0.07, 0.08, 0.6, '#ffe27a');
  horses.filter((h) => h.px + h.py >= cx + cy).forEach(ride);
  g.cylinder(cx, cy, 0.36, 0.56, 0.64, '#ffb224');
  cone(g, cx, cy, 0.38, 0.64, 0.36, '#e0574b', '#f8f4ea');
  for (let i = 0; i < 7; i++) {
    const a = 0.1 + (i * Math.PI) / 7 - Math.PI / 4;
    g.lamp(cx + Math.cos(a) * 0.37, cy + Math.sin(a) * 0.37, 0.6, 0.025, !g.power ? g.tone('#7a5a5a') : Math.sin(t * 6 + i * 1.5) > 0 ? '#fff3b8' : '#ff8ab0');
  }
  person(g, x + 0.24, y + 0.9, pick(SHIRTS, seed));
  person(g, x + 0.84, y + 0.86, pick(SHIRTS, seed + 2));
};

export const zoo: Draw = (g, _level, x, y, seed, t) => {
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#9cc46a');
  g.flat(x + 0.06, y + 0.06, x + 0.94, y + 0.7, '#d9c08a');
  g.round(x + 0.26, y + 0.54, 0.12, '#58b4dc', 0.01);
  tree(g, x + 0.86, y + 0.16, 0.6, seed);
  // Giraffe
  const nod = Math.sin(t * 1.2 + seed) * 0.04;
  for (const [dx, dy] of [[0, 0], [0.12, -0.02], [0.02, 0.08], [0.14, 0.06]] as const) g.stroke([[x + 0.3 + dx, y + 0.22 + dy, 0], [x + 0.3 + dx, y + 0.22 + dy, 0.26]], 0.025, g.tone('#c98b3a'));
  g.stroke([[x + 0.3, y + 0.25, 0.32], [x + 0.44, y + 0.23, 0.32]], 0.12, g.tone('#e6b450'));
  g.stroke([[x + 0.44, y + 0.23, 0.34], [x + 0.5, y + 0.2, 0.74 + nod]], 0.05, g.tone('#e6b450'));
  g.stroke([[x + 0.5, y + 0.2, 0.75 + nod], [x + 0.58, y + 0.19, 0.71 + nod]], 0.06, g.tone('#e6b450'));
  for (const [dx, z] of [[0.32, 0.34], [0.38, 0.31], [0.46, 0.5]] as const) g.ball(x + dx, y + 0.24, z, 0.022, '#9a5f24');
  // Elefant macht Kniebeugen.
  const dip = Math.max(0, Math.sin(t * 1.8 + seed)) * 0.07;
  const grey = '#98a3b0';
  for (const [dx, dy] of [[0.58, 0.42], [0.74, 0.42], [0.6, 0.54], [0.76, 0.54]] as const) g.stroke([[x + dx, y + dy, 0], [x + dx, y + dy, 0.16 - dip]], 0.07, g.tone(grey, 0.85));
  g.ball(x + 0.64, y + 0.48, 0.26 - dip, 0.14, grey);
  g.ball(x + 0.72, y + 0.48, 0.26 - dip, 0.13, grey);
  g.ball(x + 0.82, y + 0.48, 0.34 - dip, 0.1, grey, 1.08);
  g.ball(x + 0.79, y + 0.53, 0.35 - dip, 0.065, grey, 0.88);
  g.stroke([[x + 0.88, y + 0.48, 0.32 - dip], [x + 0.93, y + 0.48, 0.16], [x + 0.97, y + 0.47, 0.2 + Math.sin(t * 2.5) * 0.05]], 0.045, g.tone(grey));
  // Zaun und Besucher
  for (let i = 0; i < 8; i++) g.stroke([[x + 0.06 + i * 0.125, y + 0.71, 0], [x + 0.06 + i * 0.125, y + 0.71, 0.13]], 0.025, g.tone('#8a5a34'));
  g.stroke([[x + 0.06, y + 0.71, 0.1], [x + 0.94, y + 0.71, 0.1]], 0.022, g.tone('#8a5a34'));
  for (let i = 0; i < 4; i++) person(g, x + 0.2 + i * 0.19, y + 0.86, pick(SHIRTS, seed + i * 2));
};

export const icerink: Draw = (g, _level, x, y, seed, t) => {
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#dfe6ea');
  g.prism(x + 0.08, y + 0.1, x + 0.92, y + 0.78, 0, 0.07, '#5aa2f5', '#f4f5f7');
  g.flat(x + 0.12, y + 0.14, x + 0.88, y + 0.74, '#d4f1fb', 0.071, g.lightsOn ? 1.5 : 1);
  g.stroke([[x + 0.5, y + 0.14, 0.072], [x + 0.5, y + 0.74, 0.072]], 0.014, g.tone('#e0574b'));
  g.round(x + 0.5, y + 0.44, 0.1, '#b6e2f2', 0.073);
  for (let i = 0; i < 6; i++) {
    const a = t * (0.7 + hash(seed + i) * 0.5) + i * 1.05;
    const r = 0.5 + hash(i + 8) * 0.5;
    person(g, x + 0.5 + Math.cos(a) * 0.32 * r, y + 0.44 + Math.sin(a) * 0.25 * r, pick(SHIRTS, i + seed), -0.07);
  }
  // Verschneiter Baum mit Lichtern
  g.stroke([[x + 0.84, y + 0.88, 0], [x + 0.84, y + 0.88, 0.14]], 0.05, g.tone('#7a5230'));
  for (let i = 0; i < 3; i++) cone(g, x + 0.84, y + 0.88, 0.11 - i * 0.028, 0.12 + i * 0.13, 0.22, i % 2 ? '#e9f3f6' : '#2f7350');
  for (let i = 0; i < 4; i++) g.lamp(x + 0.8 + (i % 2) * 0.09, y + 0.94 - (i % 2) * 0.09, 0.18 + i * 0.09, 0.02, g.power ? pick(['#ffe27a', '#ff8ab0', '#8fe3ff'], i + Math.floor(t * 2)) : g.tone('#7a5a5a'));
  g.prism(x + 0.12, y + 0.84, x + 0.38, y + 0.95, 0, 0.2, '#8a5a34', '#f4f5f7');
  person(g, x + 0.54, y + 0.9, pick(SHIRTS, seed + 3));
};

export const lighthouse: Draw = (g, _level, x, y, seed, t) => {
  const [cx, cy] = [x + 0.46, y + 0.44];
  g.flat(x + 0.02, y + 0.02, x + 0.98, y + 0.98, '#74bb58');
  g.round(cx, cy, 0.36, '#a9a08f', 0.02);
  for (let i = 0; i < 6; i++) g.ball(cx + Math.cos(i * 1.05) * 0.33, cy + Math.sin(i * 1.05) * 0.33, 0.04, 0.06, '#8f8878');
  for (let i = 0; i < 6; i++) g.cylinder(cx, cy, 0.17 - i * 0.012, i * 0.26, (i + 1) * 0.26, i % 2 ? '#f4f5f7' : '#d9503f');
  g.cylinder(cx, cy, 0.15, 1.56, 1.62, '#3a4552');
  g.cylinder(cx, cy, 0.075, 1.62, 1.8, g.lightsOn ? '#fff3b8' : '#bfeaf5');
  cone(g, cx, cy, 0.11, 1.8, 0.18, '#d9503f');
  if (g.lightsOn) {
    // Der Lichtkegel dreht sich und wird zum Rand hin schwächer.
    const { ctx } = g;
    const a = t * 0.9 + seed;
    const [sx, sy] = [g.sx(cx, cy), g.sy(cx, cy, 1.71)];
    const far = g.scale * 3.4;
    for (const turn of [0, Math.PI]) {
      const [dx, dy] = [Math.cos(a + turn) * far, (Math.sin(a + turn) * far) / 2];
      const beam = ctx.createRadialGradient(sx, sy, 0, sx, sy, far);
      beam.addColorStop(0, 'rgba(255, 243, 184, 0.6)');
      beam.addColorStop(1, 'rgba(255, 243, 184, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + dx - dy * 0.3, sy + dy + dx * 0.08);
      ctx.lineTo(sx + dx + dy * 0.3, sy + dy - dx * 0.08);
      ctx.fill();
    }
  }
  g.prism(x + 0.64, y + 0.66, x + 0.86, y + 0.86, 0, 0.2, '#f4f5f7');
  g.gable(x + 0.62, y + 0.66, x + 0.86, y + 0.86, 0.2, 0.14, '#d9503f', '#f4f5f7');
  person(g, x + 0.3, y + 0.88, '#5aa2f5');
};
