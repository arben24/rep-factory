import { CITY_SIZE } from '../../game/city';
import type { ProjectId } from '../../game/state';
import type { Iso } from './iso';
import type { Item } from './fleet';

const MID = CITY_SIZE / 2;

/** Weicher Schatten eines fliegenden Körpers. */
function shadow(g: Iso, x: number, y: number, r: number, strength: number): void {
  g.ctx.globalAlpha = strength;
  g.round(x, y, r, '#101820');
  g.ctx.globalAlpha = 1;
}

/** Ellipse, die immer zum Betrachter zeigt. Maße in Feldern. */
function oval(g: Iso, sx: number, sy: number, rx: number, ry: number, angle: number, color: string): void {
  const { ctx } = g;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(sx, sy, rx * g.scale, ry * g.scale, angle, 0, Math.PI * 2);
  ctx.fill();
}

// --- U-Boot vor der Küste

export function submarine(n: number, t: number): Item {
  const y = ((t * 0.55 + n * 15) % 30) - 7;
  const x = CITY_SIZE + 9.4;
  // Auftauchen, eine Weile fahren, wieder abtauchen.
  const up = Math.min(1, Math.max(0, Math.sin(t * 0.28 + n * 2) * 2 + 0.9));
  return {
    depth: x + y,
    draw: (g) => {
      const edge = Math.min(1, Math.max(0, Math.min(y + 7, 23 - y) / 2));
      const sea = -0.35;
      g.ctx.globalAlpha = edge * 0.7;
      g.stroke([[x, y - 1.1, sea], [x, y + 1.1, sea]], 0.75, g.tone('#8fd0e0'));
      g.ctx.globalAlpha = edge * (0.25 + up * 0.75);
      const z = sea + up * 0.16;
      g.stroke([[x, y - 0.85, z], [x, y + 0.85, z]], 0.52, g.tone('#c9921f'));
      g.stroke([[x, y - 0.85, z + 0.07], [x, y + 0.85, z + 0.07]], 0.38, g.tone('#ffc63a'));
      if (up > 0.35) {
        g.prism(x - 0.13, y - 0.28, x + 0.13, y + 0.2, z + 0.1, z + 0.1 + up * 0.38, '#f2b92e', '#ffd24a');
        for (const d of [0.35, 0.6, 0.85]) g.ball(x + 0.1, y + d, z + 0.16, 0.055, '#4c86a8');
      }
      const mast = z + 0.1 + up * 0.38;
      g.stroke([[x, y, mast], [x, y, mast + 0.3], [x, y + 0.14, mast + 0.3]], 0.05, g.tone('#56616e'));
      g.ctx.globalAlpha = 1;
    },
  };
}

// --- Am Himmel, über allem anderen

function helicopter(g: Iso, t: number, n: number): void {
  const a = t * 0.32 + n * Math.PI;
  const r = 6.2 + Math.sin(t * 0.17 + n) * 1.6;
  const [x, y, z] = [MID + Math.cos(a) * r, MID + Math.sin(a) * r, 4.4 + Math.sin(t * 0.8 + n) * 0.25];
  shadow(g, x, y, 0.3, 0.2);
  // Flugrichtung auf dem Bildschirm
  const [dx, dy] = [-Math.sin(a), Math.cos(a)];
  const [hx, hy] = [dx - dy, (dx + dy) / 2];
  const long = Math.hypot(hx, hy);
  const [ux, uy] = [hx / long, hy / long];
  const [sx, sy, k] = [g.sx(x, y), g.sy(x, y, z), g.scale];
  const { ctx } = g;
  const paint = n ? '#e0463a' : '#46a7e0';
  ctx.strokeStyle = g.tone(paint, 0.8);
  ctx.lineCap = 'round';
  ctx.lineWidth = k * 0.1;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx - ux * k * 0.85, sy - uy * k * 0.85 - k * 0.05);
  ctx.lineTo(sx - ux * k * 0.95, sy - uy * k * 0.95 - k * 0.24);
  ctx.stroke();
  ctx.strokeStyle = g.tone('#3a4552');
  ctx.lineWidth = Math.max(0.7, k * 0.04);
  ctx.beginPath();
  ctx.moveTo(sx - ux * k * 0.3, sy - uy * k * 0.3 + k * 0.3);
  ctx.lineTo(sx + ux * k * 0.34, sy + uy * k * 0.34 + k * 0.3);
  ctx.stroke();
  oval(g, sx, sy, 0.36, 0.22, Math.atan2(uy, ux), g.tone(paint));
  oval(g, sx + ux * k * 0.18, sy + uy * k * 0.18 - k * 0.04, 0.17, 0.13, Math.atan2(uy, ux), g.tone('#bfeaf5'));
  ctx.strokeStyle = g.tone('#3a4552');
  ctx.beginPath();
  ctx.moveTo(sx, sy - k * 0.18);
  ctx.lineTo(sx, sy - k * 0.32);
  ctx.stroke();
  ctx.globalAlpha = 0.3;
  oval(g, sx, sy - k * 0.33, 0.78, 0.26, 0, g.tone('#e9edf2'));
  ctx.globalAlpha = 0.9;
  const spin = t * 21;
  ctx.beginPath();
  ctx.moveTo(sx - Math.cos(spin) * k * 0.76, sy - k * 0.33 - Math.sin(spin) * k * 0.25);
  ctx.lineTo(sx + Math.cos(spin) * k * 0.76, sy - k * 0.33 + Math.sin(spin) * k * 0.25);
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (g.dark && Math.sin(t * 7 + n) > 0) oval(g, sx - ux * k * 0.95, sy - uy * k * 0.95 - k * 0.26, 0.06, 0.06, 0, '#ff5a4a');
}

/** Fliegt auf dem Bildschirm waagerecht von links nach rechts: x - y wächst, x + y bleibt. */
function across(t: number, speed: number, phase: number, way: number): number {
  return ((((t * speed + phase * way) % way) + way) % way) - way / 2;
}

function airship(g: Iso, t: number, n: number): void {
  const far = across(t, 0.5, 0.45 + n * 0.5, 44);
  const lane = MID + 2 + n * 4;
  const [x, y] = [lane + far / 2, lane - far / 2];
  const z = 6.4 + Math.sin(t * 0.4 + n) * 0.2;
  shadow(g, x, y, 0.8, 0.14);
  const { ctx } = g;
  const [sx, sy, k] = [g.sx(x, y), g.sy(x, y, z), g.scale];
  const [body, accent] = n ? ['#f3e6a8', '#3c9d54'] : ['#f4f5f7', '#e0574b'];
  // Leitwerk
  ctx.fillStyle = g.tone(accent!);
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sx - k * 1.15, sy + s * k * 0.12);
    ctx.lineTo(sx - k * 1.75, sy + s * k * 0.62);
    ctx.lineTo(sx - k * 1.45, sy);
    ctx.fill();
  }
  oval(g, sx, sy, 1.6, 0.52, 0, g.tone(body!));
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(sx, sy, k * 1.6, k * 0.52, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = g.tone(accent!);
  ctx.fillRect(sx - k * 1.6, sy - k * 0.07, k * 3.2, k * 0.16);
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = '#101820';
  ctx.fillRect(sx - k * 1.6, sy + k * 0.22, k * 3.2, k * 0.4);
  ctx.restore();
  ctx.fillStyle = g.tone('#8a5a34');
  ctx.beginPath();
  ctx.roundRect(sx - k * 0.34, sy + k * 0.5, k * 0.68, k * 0.2, k * 0.07);
  ctx.fill();
  for (let i = 0; i < 4; i++) oval(g, sx - k * 0.22 + i * k * 0.15, sy + k * 0.58, 0.045, 0.045, 0, g.dark ? '#ffd98a' : g.tone('#bfeaf5'));
}

function station(g: Iso, t: number, n: number): void {
  const far = across(t, 1.3, 0.2 + n * 0.5, 70);
  const lane = MID - 3 - n * 3;
  const { ctx } = g;
  const [sx, sy, k] = [g.sx(lane + far / 2, lane - far / 2), g.sy(lane + far / 2, lane - far / 2, 9 - far * 0.05), g.scale * 0.8];
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-0.16);
  const rect = (x: number, y: number, w: number, h: number, color: string, r = 0) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x * k, y * k, w * k, h * k, r * k);
    ctx.fill();
  };
  rect(-1.9, -0.04, 3.8, 0.08, g.tone('#c9d2d9'));
  for (const side of [-1, 1])
    for (const at of [0.95, 1.5]) {
      rect(side * at - 0.22, -0.72, 0.44, 1.44, '#3f6fc0', 0.03);
      for (let i = 1; i < 4; i++) rect(side * at - 0.22, -0.72 + i * 0.36, 0.44, 0.025, '#9fc4f5');
    }
  rect(-0.55, -0.2, 1.1, 0.4, '#f4f6f8', 0.16);
  rect(-0.17, -0.62, 0.34, 1.24, '#dfe6ea', 0.14);
  rect(-0.55, -0.05, 1.1, 0.1, '#ffb224');
  for (const x of [-0.36, 0.36]) rect(x - 0.06, -0.14, 0.12, 0.09, '#8fe3ff', 0.03);
  ctx.restore();
  if (Math.sin(t * 3 + n) > 0.3) oval(g, sx, sy - k * 0.68, 0.06, 0.06, 0, '#6ff0c2');
}

/** Alles, was über den Dächern fliegt, von unten nach oben. */
export function drawSky(g: Iso, fleet: Record<ProjectId, number>, t: number): void {
  for (let n = 0; n < Math.min(fleet.helicopter, 2); n++) helicopter(g, t, n);
  for (let n = 0; n < Math.min(fleet.airship, 2); n++) airship(g, t, n);
  for (let n = 0; n < Math.min(fleet.station, 2); n++) station(g, t, n);
}
