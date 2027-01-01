import { CONFIG } from '../../config';
import type { ExerciseId } from '../../counter/types';
import type { GameSnapshot } from '../../game/game';
import type { RideRun } from '../../game/ride';
import { machineOf } from '../../game/state';
import { CityScene } from '../city/cityScene';
import { rideAt } from '../city/fleet';
import { hash } from '../city/iso';
import { RIDE_TEXT } from '../texts';
import { COLOR, MATERIAL_COLOR, box, disc } from './canvas';
import type { Ctx } from './canvas';
import { Effects, FONT, drawFlywheel, label } from './effects';
import type { Live, Stage } from './hall';
import { drawWorker, fitWorker } from './worker';

/** Ab dieser Höhe wird der Himmel über der Rakete dunkel, bis man die Sterne sieht. */
const SPACE = { from: 5, to: 16 };

/** Fahrt durch die eigene Stadt: Jede Wiederholung schiebt das Fahrzeug an, die Kamera fährt mit. */
export class RideScene implements Stage {
  private readonly city = new CityScene();
  private readonly effects = new Effects();
  private run: RideRun | null = null;
  /** Gezeigte Stelle. Sie folgt dem Fortschritt weich, so rollt das Fahrzeug aus. */
  private at = 0;
  private camera: { x: number; y: number } | null = null;
  private momentum = 0;
  private wheel = 0;
  private sinceDone = 0;
  private changed = true;
  private size = { w: 0, h: 0 };

  start(run: RideRun): void {
    this.run = run;
    this.at = this.momentum = this.wheel = this.sinceDone = 0;
    this.camera = null;
    this.changed = true;
    this.effects.reset();
  }

  rep(exercise: ExerciseId, text: string, strong: boolean): void {
    this.changed = true;
    this.effects.float(text, strong);
    if (exercise !== 'plank') this.effects.burst(strong ? 22 : 10, this.size.w / 2, this.size.h * 0.5, [MATERIAL_COLOR[machineOf(exercise)], '#ffffff'], 200, 0.6);
  }
  note(text: string): void {
    this.effects.float(text, true, 0.75);
  }
  projectDone(): void {
    this.confetti();
  }
  confetti(): void {
    this.effects.confetti(this.size.w, this.size.h);
  }
  reset(): void {
    this.effects.reset();
  }

  draw(ctx: Ctx, w: number, h: number, dt: number, s: GameSnapshot, live: Live): void {
    const { run } = this;
    if (!run) return;
    this.size = { w, h };
    // Die Stadt ändert sich nur mit einer Wiederholung.
    if (this.changed) this.city.update(s.city, false, []);
    this.changed = false;
    this.at += (run.progress - this.at) * (1 - Math.exp(-dt / 0.8));
    this.momentum += (live.momentum - this.momentum) * (1 - Math.exp(-dt / 0.25));
    this.wheel += dt * this.momentum * 7;
    if (run.finished && this.at > 0.985) this.sinceDone += dt;
    // Die Rakete hebt erst ab, wenn alle Tanks voll sind, und schwebt am Ende zwischen den Sternen.
    const lift = run.id === 'rocket' ? Math.min(34, Math.max(0, this.sinceDone - 1) ** 2 * 0.9) : 0;
    this.city.drive = { id: run.id, at: this.at, lift };

    const spot = rideAt(run.id, this.at);
    const aim = { x: spot.x - lift, y: spot.y - lift };
    const follow = 1 - Math.exp(-dt / (run.id === 'rocket' ? 0.12 : 0.45));
    this.camera ??= aim;
    this.camera = { x: this.camera.x + (aim.x - this.camera.x) * follow, y: this.camera.y + (aim.y - this.camera.y) * follow };
    const scale = Math.min(w / 8.5, h / 11.5);
    // Etwas über der Mitte, denn unten stehen Figur und Strecke.
    const shift = (h * 0.03) / scale;
    const camera = { x: this.camera.x + shift, y: this.camera.y + shift, scale };
    this.city.draw(ctx, w, h, dt, camera, live.hour);
    const dark = Math.min(1, Math.max(0, (lift - SPACE.from) / (SPACE.to - SPACE.from)));
    if (dark > 0) this.drawSpace(ctx, w, h, dark);
    this.drawPanel(ctx, w, h, run, live);
    this.effects.draw(ctx, dt, w * 0.5, h * 0.42, h * 0.12, Math.min(w * 0.08, h * 0.05));
  }

  private drawSpace(ctx: Ctx, w: number, h: number, dark: number): void {
    ctx.globalAlpha = dark;
    ctx.fillStyle = '#0b1026';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const y = (hash(i + 90) * h + this.sinceDone * (14 + hash(i) * 30)) % h;
      disc(ctx, hash(i + 30) * w, y, 0.8 + hash(i + 7) * 1.4, '#f4f5f7');
    }
    disc(ctx, w * 0.2, h * 0.36, Math.min(w, h) * 0.07, '#d9d4c4');
    disc(ctx, w * 0.22, h * 0.345, Math.min(w, h) * 0.014, '#bdb7a5');
    disc(ctx, w * 0.18, h * 0.375, Math.min(w, h) * 0.02, '#bdb7a5');
    ctx.globalAlpha = 1;
    this.city.drawDriven(this.sinceDone);
  }

  /** Unten links die Figur, daneben die Strecke mit den Haltepunkten. */
  private drawPanel(ctx: Ctx, w: number, h: number, run: RideRun, live: Live): void {
    const r = Math.min(w * 0.19, h * 0.19);
    const [x, y] = [r + w * 0.025, h - r - h * 0.02];
    disc(ctx, x, y, r, COLOR.amber);
    disc(ctx, x, y, r * 0.95, COLOR.wallDark);
    if (live.figure) {
      const fit = fitWorker(live.figure, r * 1.5, x - r * 0.9, x + r * 0.9);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r * 0.95, 0, Math.PI * 2);
      ctx.clip();
      drawWorker(ctx, live.figure, fit.x, y + (machineOf(live.exercise) === 'squat' || live.exercise === 'jumpingJack' ? r * 0.76 : r * 0.35), fit.size, live.strength);
      ctx.restore();
    }

    const stops = CONFIG.game.rides.stops;
    const left = x + r + w * 0.05;
    const right = w * 0.95;
    const line = h - h * 0.045;
    const size = Math.min(w * 0.042, h * 0.03);
    const text = RIDE_TEXT[run.id];
    box(ctx, left - w * 0.025, line - size * 2.9, right - left + w * 0.05, size * 4.1, 'rgba(20, 23, 28, 0.82)', size * 0.7);
    const wide = right - left;
    box(ctx, left, line - size * 0.2, wide, size * 0.4, '#56616e', size * 0.2);
    const color = MATERIAL_COLOR[machineOf(run.exercise)];
    if (this.at > 0.01) box(ctx, left, line - size * 0.2, wide * this.at, size * 0.4, color, size * 0.2);
    for (let i = 1; i <= stops; i++) disc(ctx, left + (wide * i) / stops - size * 0.3, line, size * 0.42, run.stops >= i ? color : '#8d99a8');
    disc(ctx, left + wide * this.at, line, size * 0.62, '#ffffff');
    const title = run.finished ? text.done : `${text.next} ${text.stops[run.stops]!}`;
    ctx.font = `800 ${Math.round(size)}px ${FONT}`;
    // Lange Namen werden auf schmalen Handys etwas kleiner geschrieben.
    label(ctx, title, left, line - size * 1.35, size * Math.min(1, wide / ctx.measureText(title).width), '#f4f5f7', 'left');

    const gauge = Math.min(w * 0.07, h * 0.05);
    const full = live.momentum >= CONFIG.tempo.fullSteam;
    drawFlywheel(ctx, right - gauge * 1.1, line - size * 2.9 - gauge * 1.5, gauge, gauge * 0.9, this.momentum, this.wheel, full, COLOR.metal);
  }
}
