import { CONFIG } from '../config';
import { ACHIEVEMENTS } from '../game/achievements';
import type { Achievement } from '../game/achievements';
import type { GameState } from '../game/state';
import { formatNumber } from './format';

const ICONS: Record<Achievement['group'], string> = {
  legs: '<path d="M14 5v7l-4 5v6M14 12l5 4-1 7"/>',
  jump: '<path d="M14 6v10M14 10L7 4M14 10l7-6M14 16l-6 7M14 16l6 7"/>',
  arms: '<path d="M5 20h18M6 14l15 3M9 15v5"/>',
  core: '<path d="M4 18h20M6 12h16M8 12v6M20 12l2 6"/>',
  habit: '<path d="M6 7h16v15H6zM6 12h16M10 4v5M18 4v5"/>',
  factory: '<path d="M5 23V13l6-4v4l6-4v4l6-4v14z"/>',
  city: '<path d="M4 24h20M6 24V12h6v12M12 24V5h8v19M15 9h2M15 13h2M15 17h2"/>',
};

export function renderTrophies(root: HTMLElement, summary: HTMLElement, s: GameState): void {
  const percent = Math.round(s.achievements.length * CONFIG.game.achievementBonus * 100);
  summary.textContent = `${s.achievements.length} von ${ACHIEVEMENTS.length} geschafft. Zusammen bringen sie ${percent} % mehr aus jeder Wiederholung.`;
  root.replaceChildren(
    ...ACHIEVEMENTS.map((a) => {
      const earned = s.achievements.includes(a.id);
      const value = Math.min(a.target, a.value(s));
      const item = document.createElement('li');
      item.className = earned ? 'trophy earned' : 'trophy';
      item.innerHTML = `<svg viewBox="0 0 28 28" aria-hidden="true">${ICONS[a.group]}</svg><b></b><span class="what"></span><span class="state"></span>`;
      item.querySelector('b')!.textContent = a.name;
      item.querySelector('.what')!.textContent = a.text;
      item.querySelector('.state')!.textContent = earned ? 'Geschafft' : `${formatNumber(value)} / ${formatNumber(a.target)}`;
      return item;
    }),
  );
}
