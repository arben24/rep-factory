import type { GameSnapshot } from '../game/game';
import { projectAt } from '../game/game';
import { MACHINE_IDS } from '../game/state';
import type { MachineId } from '../game/state';
import { formatNumber } from './format';
import { COLOR, MATERIAL_COLOR, box, disc, prepare } from './scene/canvas';
import { drawWall, projectProgress } from './scene/hall';
import { atRest, drawMachine } from './scene/machines';
import type { Motion } from './scene/machines';
import { complete, drawProject } from './scene/projects';
import { drawWorker, idleFigure } from './scene/worker';
import { MATERIAL_TEXT, exerciseName, machineName, projectJob, projectName, projectReward, tierText } from './texts';

type Machine = GameSnapshot['machines'][number];

interface Card {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  button: HTMLButtonElement;
  text: (name: string, value: string) => void;
  bar: HTMLElement;
  motion: Motion;
  /** Restzeit des Probelaufs nach einem Ausbau, in Sekunden. */
  demo: number;
  /** Zuletzt gezeichneter Zustand. Eine stehende Maschine muss nicht neu gezeichnet werden. */
  drawn: string;
}

const HEADER = `
  <div class="energy"><strong data-v="energy"></strong><span>Energie</span></div>
  <div class="goalbar" role="img" data-v="goalbar"><i></i></div>
  <div class="chips">
    <span>Tagesziel<b data-v="goal"></b></span><span>Woche<b data-v="week"></b></span>
    <span>Bonus<b data-v="bonus"></b></span><span>Sterne<b data-v="stars"></b></span>
  </div>`;
const PROJECT = `
  <canvas id="project-canvas" aria-hidden="true"></canvas>
  <div class="project-info"><h2 data-v="project"></h2><ul class="needs">${MACHINE_IDS.map(
    (id) => `<li data-need="${id}"><span class="what"></span><span class="bar"><i></i></span><span class="amount"></span></li>`,
  ).join('')}</ul><p class="reward" data-v="reward"></p></div>`;
const CARD = `
  <canvas aria-hidden="true"></canvas>
  <div class="info">
    <div><b data-v="name"></b> <span class="level" data-v="level"></span></div>
    <span class="effect" data-v="effect"></span>
    <span class="gate"><span data-v="next"></span><span class="bar"><i></i></span><span data-v="best"></span></span>
    <button class="buy">Ausbauen: <b data-v="cost"></b></button>
  </div>`;

const DEMO_S = 1.8;

/** Startseite: laufendes Bauprojekt, die vier Maschinen und alles, was schon fertig ist. Braucht nur einen GameSnapshot. */
export class FactoryView {
  private readonly parts = new Map<string, HTMLElement>();
  private readonly cards = new Map<MachineId, Card>();
  private readonly needs = new Map<MachineId, HTMLElement>();
  private readonly canvas: HTMLCanvasElement;
  private snapshot: GameSnapshot | null = null;
  private lastDraw = 0;
  private galleryCount = -1;

  constructor(
    header: HTMLElement,
    project: HTMLElement,
    machines: HTMLElement,
    private readonly gallery: HTMLElement,
    private readonly onBuy: (id: MachineId) => boolean,
  ) {
    header.innerHTML = HEADER;
    project.innerHTML = PROJECT;
    for (const root of [header, project])
      for (const part of root.querySelectorAll<HTMLElement>('[data-v]')) this.parts.set(part.dataset.v!, part);
    for (const id of MACHINE_IDS) {
      const row = project.querySelector<HTMLElement>(`[data-need="${id}"]`)!;
      row.querySelector<HTMLElement>('i')!.style.background = MATERIAL_COLOR[id];
      this.needs.set(id, row);
      machines.append(this.createCard(id));
    }
    this.canvas = project.querySelector('canvas')!;
  }

  render(s: GameSnapshot): void {
    this.snapshot = s;
    const text = (name: string, value: string) => setText(this.parts.get(name)!, value);
    text('energy', formatNumber(s.energy));
    text('goal', `${Math.floor(s.points)} / ${s.dailyGoal}`);
    text('week', `${s.weekGoals} / ${s.weeklyGoal}`);
    text('bonus', `× ${(Math.round(s.bonus * 100) / 100).toLocaleString('de-DE')}`);
    text('stars', String(s.stars));
    const bar = this.parts.get('goalbar')!;
    bar.setAttribute('aria-label', `Tagesziel: ${Math.floor(s.points)} von ${s.dailyGoal} Punkten`);
    (bar.firstElementChild as HTMLElement).style.width = `${Math.min(100, (s.points / s.dailyGoal) * 100)}%`;

    text('project', `Im Bau: ${projectName(s.project.index)}`);
    const reward = projectReward(s.project.index);
    text('reward', `Danach für deine Stadt: ${projectName(s.project.index)}${reward && `, ${reward}`}`);
    for (const id of MACHINE_IDS) {
      const row = this.needs.get(id)!;
      const { built, needs } = s.project;
      setText(row.querySelector('.what')!, `${MATERIAL_TEXT[id].name} (${exerciseName(id === 'plank' ? 'plank' : id).replace('Sekunden ', '')})`);
      setText(row.querySelector('.amount')!, built[id] >= needs[id] ? 'fertig'
        : needs[id] < 10_000 ? `${formatNumber(Math.floor(built[id]))} / ${formatNumber(needs[id])}`
        : `${Math.floor((built[id] / needs[id]) * 100)} %`);
      row.querySelector<HTMLElement>('i')!.style.width = `${Math.min(100, (built[id] / needs[id]) * 100)}%`;
    }
    for (const machine of s.machines) this.renderCard(machine);
    this.renderGallery(s.project.index);
  }

  /** Höchstens 30-mal pro Sekunde. Die Maschinen stehen still: Antrieb gibt es nur im Training. */
  draw(now: number): void {
    const s = this.snapshot;
    if (!s || now - this.lastDraw < 30) return;
    const dt = Math.min(0.1, (now - this.lastDraw) / 1000);
    this.lastDraw = now;
    this.drawProjectScene(s, now / 1000);
    for (const machine of s.machines) this.drawCard(machine, this.cards.get(machine.id)!, dt);
  }

  private drawProjectScene(s: GameSnapshot, t: number): void {
    const view = prepare(this.canvas);
    if (!view) return;
    const { ctx, w, h } = view;
    drawWall(ctx, w, h, new Date().getHours());
    const floor = h - 12;
    box(ctx, 0, floor, w, 12, COLOR.slab);
    const width = Math.min(w * 0.68, ((h - 26) / 0.6) * 0.98);
    drawProject(ctx, projectAt(s.project.index).id, w - width - 10, floor, width, projectProgress(s));
    const resting = s.restDay && s.points === 0;
    const x = (w - width) / 2;
    drawWorker(ctx, idleFigure(t, resting), x, floor + 2, h * 0.62, strengthOf(s));
    if (resting) {
      ctx.fillStyle = '#f4f5f7';
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.35 + i / 3) % 1;
        ctx.globalAlpha = Math.sin(k * Math.PI);
        ctx.font = `700 ${12 + k * 12}px system-ui, sans-serif`;
        ctx.fillText('Z', x - 14 - k * 14, floor - h * 0.4 - k * 34);
      }
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < Math.min(7, s.stars); i++) disc(ctx, w - 16 - i * 15, 14, 5, COLOR.amber);
  }

  private drawCard(u: Machine, card: Card, dt: number): void {
    const m = card.motion;
    if (card.demo > 0) {
      card.demo = Math.max(0, card.demo - dt);
      const k = 1 - card.demo / DEMO_S;
      m.drive = u.id === 'plank' ? (k < 1 ? 1 : 0) : Math.sin(k * Math.PI * 2) ** 2;
      m.momentum = m.charge = Math.sin(k * Math.PI);
      m.wheel += dt * 6;
      m.time += dt;
    }
    const key = `${card.demo} ${u.tier} ${u.level} ${card.canvas.clientWidth}`;
    if (key === card.drawn) return;
    const view = prepare(card.canvas);
    if (!view) return;
    card.drawn = key;
    const { ctx, w, h } = view;
    box(ctx, 0, 0, w, h, COLOR.wall);
    box(ctx, 0, h - 8, w, 8, COLOR.slab);
    drawMachine(ctx, u.id, w / 2, h - 8, Math.min(h * 0.78, w * 0.84), u.tier, u.level, m);
  }

  private createCard(id: MachineId): HTMLElement {
    const root = document.createElement('div');
    root.className = 'machine';
    root.dataset.id = id;
    root.innerHTML = CARD;
    const views = new Map([...root.querySelectorAll<HTMLElement>('[data-v]')].map((e) => [e.dataset.v!, e]));
    const card: Card = {
      root, canvas: root.querySelector('canvas')!, button: root.querySelector('button')!,
      text: (name, value) => setText(views.get(name)!, value),
      bar: root.querySelector<HTMLElement>('.bar i')!, motion: atRest(), demo: 0, drawn: '',
    };
    card.bar.style.background = MATERIAL_COLOR[id];
    card.button.addEventListener('click', () => {
      if (this.onBuy(id)) card.demo = DEMO_S;
    });
    this.cards.set(id, card);
    return root;
  }

  private renderCard(u: Machine): void {
    const card = this.cards.get(u.id)!;
    const name = machineName(u.id, u.tier);
    card.text('name', name);
    card.text('level', `Stufe ${u.level + 1}`);
    card.text('effect', `${formatNumber(u.parts)} ${MATERIAL_TEXT[u.id].name} pro ${MATERIAL_TEXT[u.id].per}`);
    card.text('next', u.next ? `Umbau: ${tierText(u.id, u.next)}` : 'Vollständig umgebaut');
    card.text('best', u.next ? `${u.next.best} / ${u.next.set}` : '');
    card.bar.parentElement!.hidden = u.next === null;
    card.bar.style.width = u.next ? `${(u.next.best / u.next.set) * 100}%` : '0';
    card.text('cost', formatNumber(u.cost));
    card.button.disabled = !u.affordable;
    const label = `${name} ausbauen für ${formatNumber(u.cost)} Energie`;
    if (card.button.getAttribute('aria-label') !== label) card.button.setAttribute('aria-label', label);
  }

  private renderGallery(count: number): void {
    if (count === this.galleryCount) return;
    this.galleryCount = count;
    this.gallery.parentElement!.hidden = count === 0;
    const first = Math.max(0, count - 12);
    this.gallery.replaceChildren(
      ...Array.from({ length: count - first }, (_, i) => {
        const index = count - 1 - i;
        const item = document.createElement('li');
        const canvas = document.createElement('canvas');
        const label = document.createElement('b');
        const job = document.createElement('span');
        label.textContent = projectName(index);
        job.textContent = projectJob(index);
        item.append(canvas, label, job);
        requestAnimationFrame(() => {
          const view = prepare(canvas);
          if (view) drawProject(view.ctx, projectAt(index).id, view.w * 0.04, view.h - 2, view.w * 0.92, complete);
        });
        return item;
      }),
    );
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
