import { CONFIG } from '../../config';
import { tempoFactor } from '../../game/game';
import { COLOR, box, gear } from './canvas';
import type { Ctx } from './canvas';

interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; color: string; gravity: number }
interface Float { text: string; age: number; big: boolean }

const CONFETTI = ['#ffb224', '#6ff0c2', '#5aa2f5', '#ff7a8a', '#f4f5f7'];
export const FONT = 'system-ui, Roboto, sans-serif';

/** Schrift mit dunklem Rand, auf jedem Hintergrund lesbar. */
export function label(ctx: Ctx, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center'): void {
  ctx.font = `800 ${Math.round(size)}px ${FONT}`;
  ctx.textAlign = align;
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, size * 0.16);
  ctx.strokeStyle = COLOR.wallDark;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Das Schwungrad zeigt den Rhythmus: je schneller, desto mehr bringt jede Wiederholung. k ist der geglättete Schwung. */
export function drawFlywheel(ctx: Ctx, x: number, y: number, r: number, size: number, k: number, turn: number, full: boolean, color: string): void {
  gear(ctx, x, y, r, 12, turn, k > 0.05 ? color : COLOR.metalDeep, COLOR.wallDark);
  ctx.lineCap = 'round';
  for (const [share, tone] of [[1, COLOR.wallDark], [k, k >= CONFIG.tempo.fullSteam ? COLOR.energy : COLOR.amber]] as const) {
    if (share < 0.02) continue;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.38, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * share));
    ctx.lineWidth = r * 0.2;
    ctx.strokeStyle = tone;
    ctx.stroke();
  }
  const factor = `× ${tempoFactor(k).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
  label(ctx, factor, x, y - r * 1.85, size, full ? COLOR.energy : '#f4f5f7');
  label(ctx, full ? 'Volldampf!' : 'Schwung', x, y - r * 1.85 - size, size * 0.53, full ? COLOR.energy : '#c6cfda');
}

/** Funken, Konfetti und aufsteigende Texte. */
export class Effects {
  private sparks: Spark[] = [];
  private floats: Float[] = [];
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  reset(): void {
    this.sparks = [];
    this.floats = [];
  }

  float(text: string, big: boolean, delay = 0): void {
    this.floats.push({ text, age: -delay, big });
  }

  burst(count: number, x: number, y: number, colors: readonly string[], speed: number, life: number): void {
    if (this.calm) return;
    for (let i = 0; i < count && this.sparks.length < 160; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.65);
      this.sparks.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.5, age: 0,
        life: life * (0.6 + Math.random() * 0.4), size: 3 + Math.random() * 4, gravity: 520,
        color: colors[Math.floor(Math.random() * colors.length)]!,
      });
    }
  }

  confetti(w: number, h: number): void {
    for (const side of [0.15, 0.85]) this.burst(45, w * side, h * 0.35, CONFETTI, 380, 2.2);
  }

  /** Die Texte steigen von (x, y) um rise Pixel auf. */
  draw(ctx: Ctx, dt: number, x: number, y: number, rise: number, size: number): void {
    this.sparks = this.sparks.filter((p) => (p.age += dt) < p.life);
    for (const p of this.sparks) {
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = Math.min(1, (1 - p.age / p.life) * 2);
      box(ctx, p.x, p.y, p.size, p.size, p.color, 1);
    }
    this.floats = this.floats.filter((f) => (f.age += dt) < 1.1);
    for (const f of this.floats) {
      if (f.age < 0) continue;
      const k = f.age / 1.1;
      ctx.globalAlpha = 1 - k * k;
      label(ctx, f.text, x, y - rise * k, size * (f.big ? 1.2 : 1), f.big ? COLOR.amber : '#f4f5f7');
    }
    ctx.globalAlpha = 1;
  }
}
