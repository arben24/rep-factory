import type { Damage } from '../../game/state';
import type { Ctx } from '../scene/canvas';
import type { Iso } from './iso';
import { hash } from './iso';

/** Zeichnet, was an einem Gebäude kaputt ist. high ist die Höhe des Gebäudes. */
export function drawDamage(g: Iso, { exercise, lot }: Damage, x: number, y: number, high: number, t: number): void {
  const { ctx } = g;
  // Absperrung am Gehweg, bei jedem Schaden gleich.
  for (const [x0, y0, x1, y1] of [[0.12, 1, 0.48, 1], [1, 0.12, 1, 0.48]] as const) {
    for (const [px, py] of [[x0, y0], [x1, y1]] as const) g.stroke([[x + px, y + py], [x + px, y + py, 0.17]], 0.035, g.tone('#dfe3e8'));
    for (let i = 0; i < 4; i++) {
      const at = (k: number) => [x + x0 + ((x1 - x0) * k) / 4, y + y0 + ((y1 - y0) * k) / 4, 0.14] as const;
      g.stroke([at(i), at(i + 1)], 0.07, g.tone(i % 2 ? '#f4f5f7' : '#e0574b'));
    }
  }
  if (exercise === 'squat') {
    // Lose Bleche liegen herum, eins klappert auf dem Dach.
    for (let i = 0; i < 3; i++) {
      const [px, py] = [x + 0.55 + hash(lot + i) * 0.3, y + 0.86 + i * 0.05];
      g.face([[px, py, 0.02], [px + 0.2, py - 0.06, 0.04], [px + 0.24, py + 0.08, 0.02], [px + 0.04, py + 0.13, 0.05]], '#a9b6c4', 1 - i * 0.12);
    }
    const flap = Math.abs(Math.sin(t * 6)) * 0.16;
    g.face([[x + 0.4, y + 0.62, high], [x + 0.66, y + 0.62, high], [x + 0.66, y + 0.4, high + 0.05 + flap], [x + 0.4, y + 0.4, high + 0.05 + flap]], '#c3cedb');
  } else if (exercise === 'jumpingJack') {
    g.round(x + 0.78, y + 0.94, 0.24, '#6db9e2', 0.01);
    ctx.fillStyle = g.tone('#bfe6fb', 1.1);
    for (let i = 0; i < 16; i++) {
      const k = (t * 0.9 + i / 16) % 1;
      const side = ((i % 4) - 1.5) * 0.14 * k;
      const z = 0.05 + 2.6 * k * (1 - k);
      ctx.beginPath();
      ctx.arc(g.sx(x + 0.78 + side, y + 0.94 - side), g.sy(x + 0.78, y + 0.94, z), Math.max(1, g.scale * 0.05), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (exercise === 'pushup') {
    // Gerüst aus Stützen und herabgefallene Steine.
    const top = Math.min(high, 1.1);
    for (const px of [0.3, 0.6, 0.9]) g.stroke([[x + px, y + 0.96], [x + px, y + 0.96, top]], 0.04, g.tone('#d6a04a'));
    for (const z of [0.35, 0.75]) if (z < top) g.stroke([[x + 0.3, y + 0.96, z], [x + 0.9, y + 0.96, z]], 0.04, g.tone('#d6a04a'));
    g.stroke([[x + 0.3, y + 0.96, 0.05], [x + 0.9, y + 0.96, top]], 0.03, g.tone('#b98036'));
    for (let i = 0; i < 4; i++) {
      const px = x + 0.5 + hash(lot * 3 + i) * 0.4;
      g.prism(px, y + 0.99, px + 0.09, y + 1.07, 0, 0.06 + hash(i) * 0.04, '#b3aaa0');
    }
    puffs(g, x + 0.6, y + 0.9, 0.2, t, '#d8d0c4', 0.35);
  } else {
    puffs(g, x + 0.5, y + 0.5, high, t, '#6a727c', 0.5);
    for (let i = 0; i < 6; i++) {
      const s = t * 1.7 + i / 6;
      const [round, k] = [Math.floor(s), s % 1];
      if (hash(round + i * 9) < 0.35) continue;
      const a = hash(round * 7 + i) * Math.PI * 2;
      g.lamp(x + 0.5 + Math.cos(a) * k * 0.45, y + 0.5 + Math.sin(a) * k * 0.45, high + 0.1 + 0.5 * k - 0.8 * k * k, 0.05 * (1 - k * 0.6), i % 2 ? '#fff3b8' : '#ffb224');
    }
  }
}

function puffs(g: Iso, x: number, y: number, z: number, t: number, color: string, strength: number): void {
  for (let i = 0; i < 4; i++) {
    const k = (t * 0.35 + i / 4) % 1;
    g.ctx.globalAlpha = (1 - k) * strength;
    g.ball(x + Math.sin(i * 2 + t) * 0.06, y, z + k * 0.9, 0.08 + k * 0.16, color);
  }
  g.ctx.globalAlpha = 1;
}

/** Runde Marke mit Schraubenschlüssel. */
export function drawWrench(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.fillStyle = '#ff8a3c';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.moveTo(x - r * 0.35, y + r * 0.85);
  ctx.lineTo(x, y + r * 1.45);
  ctx.lineTo(x + r * 0.35, y + r * 0.85);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = '#2b1400';
  ctx.lineCap = 'round';
  ctx.lineWidth = r * 0.3;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.62);
  ctx.lineTo(0, -r * 0.12);
  ctx.stroke();
  // Offenes Maul nach oben
  ctx.lineWidth = r * 0.24;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(0, -r * 0.4, r * 0.29, -Math.PI * 0.25, Math.PI * 1.25);
  ctx.stroke();
  ctx.restore();
}
