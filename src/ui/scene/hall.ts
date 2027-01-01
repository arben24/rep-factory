import type { GameSnapshot } from '../../game/game';
import type { MachineId } from '../../game/state';
import { COLOR, box, disc, gear, line } from './canvas';
import type { Ctx } from './canvas';
import { drawMachines } from './machines';

/** Rückwand mit Fenstern. Der Himmel folgt der echten Tageszeit. */
export function drawWall(ctx: Ctx, w: number, h: number, hour: number, windowArea = h): void {
  box(ctx, 0, 0, w, h, COLOR.wall);
  const day = hour >= 7 && hour < 18;
  const dusk = (hour >= 5 && hour < 7) || (hour >= 18 && hour < 21);
  const sky = day ? '#7fb8dc' : dusk ? '#c9785a' : '#16213a';
  const size = Math.min(w * 0.17, windowArea * 0.34);
  for (let i = 0; i < 4; i++) {
    const x = w * (0.14 + i * 0.24) - size / 2;
    const y = windowArea * 0.12;
    box(ctx, x - 4, y - 4, size + 8, size + 8, COLOR.wallDark, 4);
    ctx.globalAlpha = 0.55;
    box(ctx, x, y, size, size, sky, 2);
    ctx.globalAlpha = 1;
    box(ctx, x + size / 2 - 1.5, y, 3, size, COLOR.wallDark);
    box(ctx, x, y + size / 2 - 1.5, size, 3, COLOR.wallDark);
  }
}

/** Die höchsten gebauten Maschinen, höchstens `max`. */
export const topMachines = (s: GameSnapshot, max: number): Array<{ id: MachineId; level: number }> =>
  s.upgrades
    .filter((u): u is typeof u & { id: MachineId } => u.output !== null && u.level > 0)
    .slice(-max)
    .map(({ id, level }) => ({ id, level }));

interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; color: string; gravity: number }
interface Float { text: string; age: number; big: boolean }

const CONFETTI = ['#ffb224', '#6ff0c2', '#5aa2f5', '#ff7a8a', '#f4f5f7'];

/** Bewegte Trainingshalle: Schwungrad, Energieleitung, Maschinen und Effekte. Die Figur kommt von außen dazu. */
export class Hall {
  private phase = 0;
  private wheel = 0;
  /** Zusätzlicher Schwung nach Wiederholungen. */
  private power = 0;
  private pulses: number[] = [];
  private sparks: Spark[] = [];
  private floats: Float[] = [];
  private flash = 0;
  private size = { w: 0, h: 0 };
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  rep(text: string, strong: boolean): void {
    this.power = Math.min(6, this.power + (strong ? 3 : 1.6));
    this.pulses.push(0);
    this.flash = 1;
    this.floats.push({ text, age: 0, big: strong });
    this.burst(strong ? 26 : 12, this.size.w / 2, this.size.h * 0.66, [COLOR.energy, COLOR.amber], 260, 0.7);
  }

  confetti(): void {
    for (const side of [0.15, 0.85]) this.burst(45, this.size.w * side, this.size.h * 0.35, CONFETTI, 380, 2.2);
  }

  reset(): void {
    this.power = this.flash = 0;
    this.pulses = [];
    this.sparks = [];
    this.floats = [];
  }

  draw(
    ctx: Ctx, w: number, h: number, dt: number, s: GameSnapshot,
    options: { progress: number | null; figure: (floorY: number, size: number) => void; hour: number },
  ): void {
    this.size = { w, h };
    this.power *= Math.exp(-dt / 1.6);
    this.phase += dt * (s.boosted ? 1.5 : 1) * (1 + this.power * 0.5);
    this.wheel += dt * (0.25 + this.power * 1.5);
    this.flash *= Math.exp(-dt / 0.16);

    const shelf = h * 0.45;
    const floor = h * 0.9;
    drawWall(ctx, w, h, options.hour, h * 0.75);

    // Maschinengalerie
    const machines = topMachines(s, 3);
    machines.forEach((m, i) => {
      const width = w / machines.length;
      drawMachines(ctx, m.id, m.level, width * i + width * 0.06, shelf, width * 0.88, h * 0.15, this.phase);
    });
    box(ctx, 0, shelf, w, h * 0.014, COLOR.slab);

    // Schwungrad und Leitung nach oben
    const radius = Math.min(h * 0.19, w * 0.36);
    const wy = floor - radius * 1.12;
    box(ctx, w / 2 - radius * 0.07, shelf, radius * 0.14, wy - shelf, COLOR.metalDeep);
    gear(ctx, w / 2, wy, radius, 16, this.wheel, '#35404d', COLOR.wallDark);
    this.pulses = this.pulses.map((p) => p + dt / 0.45).filter((p) => p < 1);
    for (const p of this.pulses) {
      const y = wy - radius - (wy - radius - shelf) * p;
      const x = w / 2;
      line(ctx, [[x, y], [x, y + 16]], radius * 0.09, COLOR.energy);
    }

    box(ctx, 0, floor, w, h - floor, COLOR.slab);
    box(ctx, 0, floor, w, h * 0.008, COLOR.metalDark);
    if (this.flash > 0.02) {
      const light = ctx.createRadialGradient(w / 2, wy, 0, w / 2, wy, radius * 1.8);
      light.addColorStop(0, `rgba(111,240,194,${0.45 * this.flash})`);
      light.addColorStop(1, 'rgba(111,240,194,0)');
      ctx.fillStyle = light;
      ctx.fillRect(0, shelf, w, floor - shelf);
    }

    options.figure(floor + h * 0.02, h * 0.38);
    if (options.progress !== null) this.drawPiston(ctx, w - w * 0.1, floor, h * 0.34, options.progress);
    this.drawEffects(ctx, w, h, dt);
  }

  /** Füllt sich mit der Bewegung. Voll heißt: tief oder hoch genug. */
  private drawPiston(ctx: Ctx, x: number, floor: number, height: number, progress: number): void {
    const width = Math.max(18, height * 0.1);
    const top = floor - height;
    const full = progress >= 1;
    box(ctx, x - width / 2 - 4, top - 4, width + 8, height + 4, COLOR.metalDeep, 6);
    box(ctx, x - width / 2, top, width, height, COLOR.wallDark, 4);
    const fill = height * progress;
    box(ctx, x - width / 2, floor - fill, width, fill, full ? COLOR.energy : COLOR.amber, 4);
    disc(ctx, x, top - width * 0.75, width * 0.42, full ? COLOR.energy : COLOR.metalDark);
  }

  private burst(count: number, x: number, y: number, colors: readonly string[], speed: number, life: number): void {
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

  private drawEffects(ctx: Ctx, w: number, h: number, dt: number): void {
    this.sparks = this.sparks.filter((p) => (p.age += dt) < p.life);
    for (const p of this.sparks) {
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = Math.min(1, (1 - p.age / p.life) * 2);
      box(ctx, p.x, p.y, p.size, p.size, p.color, 1);
    }
    this.floats = this.floats.filter((f) => (f.age += dt) < 1.1);
    ctx.textAlign = 'center';
    for (const f of this.floats) {
      const k = f.age / 1.1;
      ctx.globalAlpha = 1 - k * k;
      ctx.font = `800 ${Math.round(Math.min(w * 0.09, h * 0.06) * (f.big ? 1.25 : 1))}px system-ui, Roboto, sans-serif`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = COLOR.wallDark;
      ctx.fillStyle = f.big ? COLOR.amber : COLOR.energy;
      const y = h * (0.56 - 0.1 * k);
      ctx.strokeText(f.text, w / 2, y);
      ctx.fillText(f.text, w / 2, y);
    }
    ctx.globalAlpha = 1;
  }
}
