import { CONFIG } from '../config';
import type { GameSnapshot } from '../game/game';
import type { UpgradeId } from '../game/state';
import { formatNumber } from './format';
import { UPGRADE_TEXT } from './texts';

const setText = (view: Element, text: string) => {
  if (view.textContent !== text) view.textContent = text;
};

const TEMPLATE = `
  <div class="machine">
    <svg class="wheel" viewBox="0 0 200 200" aria-hidden="true">
      <circle class="track" cx="100" cy="100" r="90" />
      <circle class="progress" cx="100" cy="100" r="90" pathLength="100" />
      <g class="gear"><circle cx="100" cy="100" r="62" /><path d="M100 22v22M100 156v22M22 100h22M156 100h22M44.8 44.8l15.6 15.6M139.6 139.6l15.6 15.6M44.8 155.2l15.6-15.6M139.6 60.4l15.6-15.6" /></g>
    </svg>
    <div class="amount"><strong data-v="energy"></strong><span>Energie</span></div>
  </div>
  <p class="rate"><span data-v="rate"></span> <span class="tag" data-v="boost" hidden></span></p>
  <div class="goals">
    <div><span class="label">Tagesziel</span><strong data-v="goal"></strong></div>
    <div><span class="label">Woche</span><strong data-v="week"></strong></div>
    <div><span class="label">Bonus</span><strong data-v="bonus"></strong></div>
    <div><span class="label">Sterne</span><strong data-v="stars"></strong></div>
  </div>
  <p class="note" data-v="note"></p>`;

/** Zeigt den Spielstand an. Braucht nur einen GameSnapshot und läuft deshalb auf Handy und Fernseher. */
export class GameView {
  private readonly parts = new Map<string, HTMLElement>();
  private readonly rows = new Map<UpgradeId, { row: HTMLButtonElement; level: Element; effect: Element; cost: Element }>();
  private readonly progress: SVGElement;

  constructor(status: HTMLElement, private readonly shop: HTMLElement, private readonly onBuy: (id: UpgradeId) => void) {
    status.innerHTML = TEMPLATE;
    for (const part of status.querySelectorAll<HTMLElement>('[data-v]')) this.parts.set(part.dataset.v!, part);
    this.progress = status.querySelector<SVGElement>('.progress')!;
  }

  render(s: GameSnapshot): void {
    const part = (name: string) => this.parts.get(name)!;
    setText(part('energy'), formatNumber(s.energy));
    setText(part('rate'), `${formatNumber(s.perSecond)} pro Sekunde`);
    part('boost').hidden = !s.boosted;
    setText(part('boost'), `Maschinen × ${CONFIG.game.restBoost.toLocaleString('de-DE')}`);
    setText(part('goal'), `${s.points} / ${s.dailyGoal}`);
    setText(part('week'), `${s.weekGoals} / ${s.weeklyGoal}`);
    setText(part('bonus'), `× ${(Math.round(s.bonus * 100) / 100).toLocaleString('de-DE')}`);
    setText(part('stars'), String(s.stars));
    setText(part('note'), this.note(s));
    this.progress.style.strokeDashoffset = String(100 - Math.min(100, (s.points / s.dailyGoal) * 100));
    for (const upgrade of s.upgrades) this.renderUpgrade(upgrade);
  }

  private note(s: GameSnapshot): string {
    if (s.points >= s.dailyGoal) return 'Tagesziel geschafft. Morgen ist Ruhetag, deine Maschinen laufen schneller.';
    if (s.restDay) return 'Heute ist Ruhetag. Erhol dich, deine Maschinen laufen schneller.';
    return `Eine Kniebeuge bringt ${formatNumber(s.repGain.squat)}, ein Hampelmann ${formatNumber(s.repGain.jumpingJack)} Energie.`;
  }

  private renderUpgrade(u: GameSnapshot['upgrades'][number]): void {
    const view = this.rows.get(u.id) ?? this.createRow(u.id);
    const next = CONFIG.game.milestone - (u.level % CONFIG.game.milestone);
    setText(view.level, `Stufe ${u.level}`);
    setText(view.effect, u.output ? `liefert ${formatNumber(u.output)} pro Sekunde, in ${next} Stufen doppelt` : UPGRADE_TEXT[u.id].effect);
    setText(view.cost, u.maxed ? 'Maximum' : formatNumber(u.cost));
    view.row.disabled = !u.affordable;
  }

  private createRow(id: UpgradeId) {
    const row = document.createElement('button');
    row.className = 'upgrade';
    row.dataset.id = id;
    row.innerHTML = '<span class="name"></span><span class="level"></span><span class="effect"></span><span class="cost"></span>';
    setText(row.querySelector('.name')!, UPGRADE_TEXT[id].name);
    row.addEventListener('click', () => this.onBuy(id));
    this.shop.append(row);
    const view = {
      row,
      level: row.querySelector('.level')!,
      effect: row.querySelector('.effect')!,
      cost: row.querySelector('.cost')!,
    };
    this.rows.set(id, view);
    return view;
  }
}
