import type { MachineId } from '../../game/state';
import { COLOR, box, disc, gear, line, tierColor, unitCount } from './canvas';
import type { Ctx } from './canvas';

/**
 * Zeichnet ein Gerät. Ursprung ist die Mitte am Boden, die Höhe beträgt etwa 1 Einheit (u Pixel).
 * phase läuft mit der Geschwindigkeit der Fabrik weiter.
 */
type Draw = (ctx: Ctx, u: number, phase: number, tier: string) => void;

const crank: Draw = (ctx, u, phase, tier) => {
  const a = phase * 2.4;
  box(ctx, -u * 0.34, -u * 0.42, u * 0.68, u * 0.42, COLOR.metalDeep, u * 0.05);
  box(ctx, -u * 0.26, -u * 0.13, u * 0.52, u * 0.05, tier, u * 0.02);
  gear(ctx, 0, -u * 0.52, u * 0.27, 10, a, tier, COLOR.wallDark);
  const hx = Math.cos(a) * u * 0.2;
  const hy = -u * 0.52 + Math.sin(a) * u * 0.2;
  line(ctx, [[0, -u * 0.52], [hx, hy]], u * 0.06, COLOR.metal);
  disc(ctx, hx, hy, u * 0.055, COLOR.amber);
  disc(ctx, u * 0.24, -u * 0.34, u * 0.035, Math.sin(phase * 5) > 0 ? COLOR.energy : COLOR.metalDark);
};

const press: Draw = (ctx, u, phase, tier) => {
  const cycle = (phase * 0.45) % 1;
  const down = cycle < 0.15 ? cycle / 0.15 : cycle < 0.3 ? 1 : Math.max(0, 1 - (cycle - 0.3) / 0.4);
  box(ctx, -u * 0.38, -u * 0.92, u * 0.1, u * 0.92, COLOR.metalDark, u * 0.02);
  box(ctx, u * 0.28, -u * 0.92, u * 0.1, u * 0.92, COLOR.metalDark, u * 0.02);
  box(ctx, -u * 0.42, -u * 0.95, u * 0.84, u * 0.16, tier, u * 0.04);
  box(ctx, -u * 0.36, -u * 0.16, u * 0.72, u * 0.16, COLOR.metalDeep, u * 0.03);
  const y = -u * 0.68 + down * u * 0.34;
  box(ctx, -u * 0.05, -u * 0.8, u * 0.1, y + u * 0.8, COLOR.metal);
  box(ctx, -u * 0.24, y, u * 0.48, u * 0.14, tier, u * 0.02);
  box(ctx, -u * 0.14, -u * 0.2, u * 0.28, u * 0.05, COLOR.amber, u * 0.01);
  if (cycle > 0.14 && cycle < 0.26) {
    for (const side of [-1, 1]) for (const k of [0.1, 0.2]) {
      const d = (cycle - 0.14) * 3;
      disc(ctx, side * u * (0.16 + d * (0.5 + k)), -u * (0.2 + d * k * 2), u * 0.02, COLOR.amber);
    }
  }
};

const hammer: Draw = (ctx, u, phase, tier) => {
  const cycle = (phase * 0.6) % 1;
  const lift = cycle < 0.65 ? cycle / 0.65 : Math.max(0, 1 - (cycle - 0.65) / 0.12);
  // Amboss mit glühendem Werkstück
  box(ctx, -u * 0.3, -u * 0.3, u * 0.42, u * 0.11, COLOR.metal, u * 0.03);
  box(ctx, -u * 0.18, -u * 0.22, u * 0.18, u * 0.22, COLOR.metalDark);
  box(ctx, -u * 0.26, -u * 0.06, u * 0.34, u * 0.06, COLOR.metalDark, u * 0.02);
  box(ctx, -u * 0.22, -u * 0.35, u * 0.24, u * 0.05, COLOR.glow, u * 0.01);
  box(ctx, u * 0.3, -u * 0.72, u * 0.1, u * 0.72, COLOR.metalDeep, u * 0.02);
  ctx.save();
  ctx.translate(u * 0.35, -u * 0.55);
  ctx.rotate(lift * 0.75 - 0.24);
  box(ctx, -u * 0.5, -u * 0.035, u * 0.52, u * 0.07, COLOR.crateDark, u * 0.02);
  box(ctx, -u * 0.58, -u * 0.16, u * 0.18, u * 0.3, tier, u * 0.03);
  ctx.restore();
  if (cycle > 0.76 && cycle < 0.92) {
    const d = (cycle - 0.76) * 4;
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.15 + i * 0.175);
      disc(ctx, -u * 0.1 - Math.cos(a) * d * u * 0.5, -u * 0.36 - Math.sin(a) * d * u * 0.45, u * 0.02, COLOR.amber);
    }
  }
};

const furnace: Draw = (ctx, u, phase, tier) => {
  ctx.fillStyle = COLOR.metalDeep;
  ctx.beginPath();
  ctx.moveTo(-u * 0.38, 0);
  ctx.lineTo(-u * 0.3, -u * 0.6);
  ctx.lineTo(-u * 0.14, -u * 0.95);
  ctx.lineTo(u * 0.14, -u * 0.95);
  ctx.lineTo(u * 0.3, -u * 0.6);
  ctx.lineTo(u * 0.38, 0);
  ctx.fill();
  box(ctx, -u * 0.33, -u * 0.62, u * 0.66, u * 0.06, tier);
  box(ctx, -u * 0.18, -u * 0.97, u * 0.36, u * 0.06, tier);
  const flicker = 0.75 + 0.25 * Math.sin(phase * 7) * Math.sin(phase * 4.3);
  const light = ctx.createRadialGradient(0, -u * 0.2, 0, 0, -u * 0.2, u * 0.5);
  light.addColorStop(0, `rgba(255,140,60,${0.55 * flicker})`);
  light.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = light;
  ctx.fillRect(-u * 0.5, -u * 0.7, u, u * 0.7);
  ctx.fillStyle = COLOR.glow;
  ctx.beginPath();
  ctx.arc(0, -u * 0.2, u * 0.16, Math.PI, 0);
  ctx.lineTo(u * 0.16, -u * 0.05);
  ctx.lineTo(-u * 0.16, -u * 0.05);
  ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(-u * 0.1, -u * 0.05);
  ctx.quadraticCurveTo(-u * 0.08, -u * 0.2 * flicker, 0, -u * 0.3 * flicker);
  ctx.quadraticCurveTo(u * 0.08, -u * 0.16 * flicker, u * 0.1, -u * 0.05);
  ctx.fill();
};

const turbine: Draw = (ctx, u, phase, tier) => {
  box(ctx, -u * 0.4, -u * 0.14, u * 0.8, u * 0.14, COLOR.metalDeep, u * 0.03);
  disc(ctx, 0, -u * 0.52, u * 0.4, tier);
  disc(ctx, 0, -u * 0.52, u * 0.33, COLOR.wallDark);
  ctx.save();
  ctx.translate(0, -u * 0.52);
  ctx.rotate(phase * 5);
  ctx.fillStyle = COLOR.metal;
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(u * 0.16, -u * 0.12, u * 0.05, -u * 0.3);
    ctx.quadraticCurveTo(-u * 0.02, -u * 0.16, 0, 0);
    ctx.fill();
  }
  ctx.restore();
  disc(ctx, 0, -u * 0.52, u * 0.08, COLOR.energy);
  if (Math.sin(phase * 3.1) > 0.3) {
    const j = (k: number) => Math.sin(phase * 17 + k * 9) * u * 0.05;
    line(ctx, [[-u * 0.3, -u * 0.92 + j(1)], [-u * 0.1, -u * 0.98 + j(2)], [u * 0.08, -u * 0.92 + j(3)], [u * 0.3, -u * 0.97 + j(4)]], u * 0.025, COLOR.energy);
  }
};

const UNITS: Record<Exclude<MachineId, 'conveyor'>, Draw> = { crank, press, hammer, furnace, turbine };

function conveyor(ctx: Ctx, w: number, u: number, phase: number, level: number): void {
  const tier = tierColor(level);
  const left = w * 0.04;
  const length = Math.min(w * 0.92, Math.max(u * 1.7, w * (0.32 + 0.12 * unitCount(level))));
  const y = -u * 0.36;
  for (let x = left + u * 0.15; x < left + length; x += u * 0.7) box(ctx, x, y, u * 0.08, u * 0.36, COLOR.metalDeep);
  box(ctx, left, y, length, u * 0.13, tier, u * 0.065);
  box(ctx, left + u * 0.03, y + u * 0.03, length - u * 0.06, u * 0.07, COLOR.wallDark, u * 0.035);
  for (let x = left + u * 0.08; x < left + length - u * 0.04; x += u * 0.2) {
    line(ctx, [[x, y + u * 0.065], [x + Math.cos(phase * 4) * u * 0.025, y + u * 0.065 + Math.sin(phase * 4) * u * 0.025]], u * 0.02, COLOR.metal);
  }
  const gap = u * 0.75;
  for (let x = ((phase * u * 0.5) % gap) + left; x < left + length - u * 0.34; x += gap) {
    box(ctx, x, y - u * 0.32, u * 0.34, u * 0.32, COLOR.crate, u * 0.02);
    box(ctx, x, y - u * 0.19, u * 0.34, u * 0.06, COLOR.crateDark);
    box(ctx, x + u * 0.12, y - u * 0.27, u * 0.1, u * 0.06, COLOR.amber);
  }
}

/** Zeichnet alle Geräte einer Maschinenart nebeneinander. y ist der Boden. */
export function drawMachines(ctx: Ctx, id: MachineId, level: number, x: number, y: number, w: number, h: number, phase: number): void {
  const count = unitCount(level);
  if (count === 0) return;
  ctx.save();
  ctx.translate(x, y);
  if (id === 'conveyor') conveyor(ctx, w, h, phase, level);
  else {
    const spacing = Math.min(w / count, h * 1.02);
    const scale = Math.min(h, spacing / 0.92);
    for (let i = 0; i < count; i++) {
      ctx.save();
      ctx.translate(spacing * (i + 0.5), 0);
      UNITS[id](ctx, scale, phase + i * 0.37, tierColor(level));
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Blaupause für eine noch gesperrte Maschine. */
export function drawBlueprint(ctx: Ctx, id: MachineId, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.filter = 'grayscale(1)';
  drawMachines(ctx, id, 1, x, y, w, h, 0.3);
  ctx.restore();
}
