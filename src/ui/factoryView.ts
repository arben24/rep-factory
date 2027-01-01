import { CONFIG } from '../config';
import type { GameSnapshot } from '../game/game';
import { MACHINE_IDS } from '../game/state';
import type { MachineId, UpgradeId } from '../game/state';
import { formatNumber } from './format';
import { COLOR, box, disc, gear, prepare } from './scene/canvas';
import { drawWall } from './scene/hall';
import { drawBlueprint, drawMachines } from './scene/machines';
import { drawWorker, idleFigure } from './scene/worker';
import { UPGRADE_TEXT, gateText } from './texts';

type Upgrade = GameSnapshot['upgrades'][number];
const isMachine = (id: UpgradeId): id is MachineId => (MACHINE_IDS as readonly UpgradeId[]).includes(id);

interface Row {
  root: HTMLElement;
  button: HTMLButtonElement;
  name: HTMLElement;
  level: HTMLElement;
  effect: HTMLElement;
  cost: HTMLElement;
  canvas: HTMLCanvasElement | null;
  gate: HTMLElement | null;
  bar: HTMLElement | null;
  /** Kurzer Schub nach dem Kauf. */
  boost: number;
  phase: number;
  visible: boolean;
}

const HEADER = `
  <div class="energy"><strong data-v="energy"></strong><span>Energie</span></div>
  <div class="rate"><span data-v="rate"></span><span class="tag" data-v="boost"></span></div>
  <div class="goalbar" role="img" data-v="goalbar"><i></i></div>
  <div class="chips">
    <span>Tagesziel<b data-v="goal"></b></span><span>Woche<b data-v="week"></b></span>
    <span>Bonus<b data-v="bonus"></b></span><span>Sterne<b data-v="stars"></b></span>
  </div>`;

/** Zeichnet die Fabrik als Gebäude: ein Stockwerk je Maschine. Braucht nur einen GameSnapshot. */
export class FactoryView {
  private readonly parts = new Map<string, HTMLElement>();
  private readonly rows = new Map<UpgradeId, Row>();
  private readonly ground: HTMLCanvasElement;
  private groundVisible = true;
  private snapshot: GameSnapshot | null = null;
  private lastDraw = 0;
  private wheel = 0;
  private readonly observer: IntersectionObserver;

  constructor(
    header: HTMLElement,
    tower: HTMLElement,
    workshop: HTMLElement,
    private readonly onBuy: (id: UpgradeId) => boolean,
  ) {
    header.innerHTML = HEADER;
    for (const part of header.querySelectorAll<HTMLElement>('[data-v]')) this.parts.set(part.dataset.v!, part);
    this.observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const row = [...this.rows.values()].find((r) => r.canvas === entry.target);
        if (row) row.visible = entry.isIntersecting;
        else this.groundVisible = entry.isIntersecting;
      }
    });
    // Das oberste Stockwerk ist die stärkste Maschine, unten liegt die Trainingshalle.
    for (const id of [...MACHINE_IDS].reverse()) this.createRow(id, tower);
    for (const id of ['gears', 'storage'] as const) this.createRow(id, workshop);
    this.ground = document.createElement('canvas');
    this.ground.className = 'ground';
    tower.append(this.ground);
    this.observer.observe(this.ground);
  }

  render(s: GameSnapshot): void {
    this.snapshot = s;
    const text = (name: string, value: string) => setText(this.parts.get(name)!, value);
    text('energy', formatNumber(s.energy));
    text('rate', `${formatNumber(s.perSecond)} pro Sekunde`);
    text('boost', s.boosted ? `Maschinen × ${CONFIG.game.restBoost.toLocaleString('de-DE')}` : '');
    text('goal', `${Math.floor(s.points)} / ${s.dailyGoal}`);
    text('week', `${s.weekGoals} / ${s.weeklyGoal}`);
    text('bonus', `× ${(Math.round(s.bonus * 100) / 100).toLocaleString('de-DE')}`);
    text('stars', String(s.stars));
    const bar = this.parts.get('goalbar')!;
    bar.setAttribute('aria-label', `Tagesziel: ${Math.floor(s.points)} von ${s.dailyGoal} Punkten`);
    (bar.firstElementChild as HTMLElement).style.width = `${Math.min(100, (s.points / s.dailyGoal) * 100)}%`;
    for (const upgrade of s.upgrades) this.renderRow(upgrade);
  }

  /** Zeichnet die sichtbaren Stockwerke, höchstens 30-mal pro Sekunde. */
  draw(now: number): void {
    const s = this.snapshot;
    if (!s || now - this.lastDraw < 30) return;
    const dt = Math.min(0.1, (now - this.lastDraw) / 1000);
    this.lastDraw = now;
    for (const u of s.upgrades) {
      const row = this.rows.get(u.id)!;
      row.boost *= Math.exp(-dt / 0.6);
      row.phase += dt * (s.boosted ? 1.5 : 1) * (1 + row.boost * 5);
      if (row.canvas && row.visible && isMachine(u.id)) this.drawFloor(row.canvas, u.id, u, row);
    }
    if (this.groundVisible) this.drawGround(s, now / 1000, dt);
  }

  private drawFloor(canvas: HTMLCanvasElement, id: MachineId, u: Upgrade, row: Row): void {
    const view = prepare(canvas);
    if (!view) return;
    const { ctx, w, h } = view;
    if (u.level === 0) {
      drawBlueprint(ctx, id, w - h * 1.15 - (u.gate ? 0 : 110), h - 6, h * 1.1, h * 0.8);
      return;
    }
    box(ctx, 0, 0, w, h, MACHINE_IDS.indexOf(id) % 2 === 0 ? COLOR.wall : '#2b3542');
    box(ctx, 0, h - 8, w, 8, COLOR.slab);
    if (id === 'furnace') {
      const glow = ctx.createLinearGradient(0, h, 0, 0);
      glow.addColorStop(0, 'rgba(255,122,60,0.22)');
      glow.addColorStop(1, 'rgba(255,122,60,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h - 8);
    }
    drawMachines(ctx, id, u.level, 10, h - 8, w - 20, h * 0.56, row.phase);
  }

  private drawGround(s: GameSnapshot, t: number, dt: number): void {
    const view = prepare(this.ground);
    if (!view) return;
    const { ctx, w, h } = view;
    this.wheel += dt * (s.boosted ? 0.6 : 0.3);
    drawWall(ctx, w, h, new Date().getHours());
    const floor = h - 14;
    gear(ctx, w * 0.5, floor - h * 0.34, h * 0.31, 14, this.wheel, '#35404d', COLOR.wallDark);
    box(ctx, 0, floor, w, 14, COLOR.slab);
    const resting = s.restDay && s.points === 0;
    drawWorker(ctx, idleFigure(t, resting), w * 0.5, floor + 2, h * 0.78, strengthOf(s));
    if (resting) {
      ctx.fillStyle = '#f4f5f7';
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.35 + i / 3) % 1;
        ctx.globalAlpha = Math.sin(k * Math.PI);
        ctx.font = `700 ${12 + k * 12}px system-ui, sans-serif`;
        ctx.fillText('Z', w * 0.43 - k * 26, floor - h * 0.5 - k * 34);
      }
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < Math.min(7, s.stars); i++) disc(ctx, w - 20 - i * 16, 18, 5, COLOR.amber);
  }

  private createRow(id: UpgradeId, parent: HTMLElement): void {
    const root = document.createElement('div');
    root.className = isMachine(id) ? 'floor' : 'card';
    root.dataset.id = id;
    root.innerHTML = `${isMachine(id) ? '<canvas aria-hidden="true"></canvas>' : ''}
      <div class="info"><b class="name"></b> <span class="level"></span><span class="effect"></span>${isMachine(id) ? '<span class="gate"><span class="bar"><i></i></span><span class="best"></span></span>' : ''}</div>
      <button class="buy"><span class="cost"></span></button>`;
    const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
    const row: Row = {
      root, button: find('button'), name: find('.name'), level: find('.level'), effect: find('.effect'), cost: find('.cost'),
      canvas: root.querySelector('canvas'), gate: root.querySelector<HTMLElement>('.gate'), bar: root.querySelector<HTMLElement>('.bar i'), boost: 0, phase: Math.random() * 10, visible: true,
    };
    setText(row.name, UPGRADE_TEXT[id].name);
    row.button.addEventListener('click', () => {
      if (this.onBuy(id)) row.boost = 1;
    });
    if (row.canvas) this.observer.observe(row.canvas);
    parent.append(root);
    this.rows.set(id, row);
  }

  private renderRow(u: Upgrade): void {
    const row = this.rows.get(u.id)!;
    const next = CONFIG.game.milestone - (u.level % CONFIG.game.milestone);
    row.root.classList.toggle('locked', u.gate !== null);
    row.root.classList.toggle('empty', u.level === 0);
    setText(row.level, u.level === 0 ? '' : `Stufe ${u.level}`);
    setText(row.effect, u.gate ? gateText(u.gate)
      : u.output ? `${formatNumber(u.output)}/s, × 2 in ${next} Stufen`
      : UPGRADE_TEXT[u.id].effect);
    if (row.bar) {
      row.gate!.hidden = u.gate === null;
      if (u.gate) {
        row.bar.style.width = `${(u.gate.best / u.gate.set) * 100}%`;
        setText(row.gate!.lastElementChild!, `${u.gate.best} / ${u.gate.set}`);
      }
    }
    setText(row.cost, u.maxed ? 'Maximum' : formatNumber(u.cost));
    row.button.hidden = u.gate !== null;
    row.button.disabled = !u.affordable;
    const label = u.level === 0 ? `${UPGRADE_TEXT[u.id].name} bauen` : `${UPGRADE_TEXT[u.id].name} ausbauen`;
    if (row.button.getAttribute('aria-label') !== label) row.button.setAttribute('aria-label', label);
  }
}

function setText(view: Element, text: string): void {
  if (view.textContent !== text) view.textContent = text;
}

/** Wie kräftig die Figur aussieht: wächst mit den eigenen Rekorden, 0 bis 1. */
export const strengthOf = (s: GameSnapshot): number => {
  const r = s.records;
  const parts = [r.squat / 40, r.jumpingJack / 100, Math.max(r.pushup, r.kneePushup / 3) / 20, r.plank / 120];
  return parts.reduce((sum, v) => sum + Math.min(1, v), 0) / parts.length;
};
