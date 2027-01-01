import { CONFIG } from '../config';
import type { ExerciseId } from '../counter/types';
import type { CitySnapshot, SupplyView } from '../game/city';
import { machineOf } from '../game/state';
import type { Damage, MachineId } from '../game/state';
import { MATERIAL_COLOR } from './scene/canvas';
import { BUILDING_TEXT, amountText, exerciseName } from './texts';

const K = CONFIG.game.care;

/** Jede Übung behebt eine andere Art von Schaden. */
const DAMAGE_TEXT: Record<MachineId, { name: string; fix: string }> = {
  squat: { name: 'Sturmschaden', fix: 'Presse neue Bleche für das Dach.' },
  jumpingJack: { name: 'Rohrbruch', fix: 'Gieße Stahl für neue Rohre.' },
  pushup: { name: 'Risse in der Wand', fix: 'Schmiede Träger, die alles abstützen.' },
  plank: { name: 'Kurzschluss', fix: 'Halte durch, bis die Leitungen wieder Strom haben.' },
};
export const damageName = (damage: Damage): string => DAMAGE_TEXT[damage.exercise].name;

/** Name des Gebäudes auf einem Grundstück. */
export function buildingName(lots: CitySnapshot['lots'], lot: number): string {
  const building = lots[lot];
  return building ? BUILDING_TEXT[building.type].levels[building.level - 1]! : '';
}

const lasting = (what: string, days: number): string =>
  days <= 1 ? `${what} nur noch heute` : days === 2 ? `${what} bis morgen` : days === 3 ? `${what} bis übermorgen` : `${what} für ${days} Tage`;
export const powerText = ({ on, days }: SupplyView): string => (on ? lasting('Strom', days) : 'Stromausfall');
export const foodText = ({ on, days }: SupplyView): string => (on ? lasting('Nahrung', days) : 'Der Speicher ist leer');

/** Füllstand: Strom als Batterie, Nahrung als Korb. */
export function gauge({ level, on }: SupplyView, kind: 'battery' | 'basket'): HTMLElement {
  const view = document.createElement('span');
  view.className = `gauge ${kind}${on ? (level > 0.4 ? '' : ' low') : ' empty'}`;
  view.setAttribute('aria-hidden', 'true');
  const fill = document.createElement('i');
  fill.style.width = `${level * 100}%`;
  view.append(fill);
  return view;
}

const squats = (points: number): string => amountText('squat', Math.ceil(points / CONFIG.game.exercises.squat.points));
const plankSeconds = (points: number): string => amountText('plank', Math.ceil(points / (CONFIG.game.exercises.plank.points * K.plankCharge)));

function powerCard(power: SupplyView): HTMLElement {
  const card = document.createElement('article');
  card.className = power.on ? 'care-power' : 'care-power out';
  const head = document.createElement('div');
  head.className = 'head';
  const title = document.createElement('b');
  title.textContent = powerText(power);
  head.append(gauge(power, 'battery'), title);
  const text = document.createElement('p');
  const missing = power.capacity * (1 - power.level);
  text.textContent = [
    power.on ? '' : 'Im Dunkeln helfen die Bewohner nur halb so viel mit. Schon deine erste Wiederholung macht das Licht wieder an.',
    `Die Stadt verbraucht am Tag so viel, wie ${squats(power.need)} liefern.`,
    missing < 1 ? 'Die Batterie ist voll.' : `Voll ist die Batterie nach ${squats(missing)} oder ${plankSeconds(missing)}.`,
  ].filter(Boolean).join(' ');
  card.append(head, text);
  return card;
}

function foodCard(food: SupplyView): HTMLElement {
  const card = document.createElement('article');
  card.className = food.on ? 'care-power' : 'care-power out';
  const head = document.createElement('div');
  head.className = 'head';
  const title = document.createElement('b');
  title.textContent = foodText(food);
  head.append(gauge(food, 'basket'), title);
  const text = document.createElement('p');
  text.textContent = [
    food.on ? '' : 'Hungrige Bewohner helfen nur halb so viel mit.',
    food.level > 0.99 ? 'Der Speicher ist voll.' : 'Nachschub holst du mit dem Traktor, später auch mit Zug und Schiff. Tippe dafür auf „Training starten“.',
  ].filter(Boolean).join(' ');
  card.append(head, text);
  return card;
}

/** Karte eines Schadens, auf der Startseite und in der Stadt gleich. */
export function repairCard(damage: Damage, name: string, onSwap: () => void): HTMLElement {
  const card = document.createElement('article');
  card.className = 'repair';
  card.innerHTML = `<div class="head"><b class="what"></b><button type="button" class="swap">Andere Übung</button></div>
    <p></p><strong></strong><span class="gate"><span class="bar"><i></i></span><span class="done"></span></span>`;
  card.querySelector('.what')!.textContent = `${name}: ${damageName(damage)}`;
  card.querySelector('p')!.textContent = DAMAGE_TEXT[damage.exercise].fix;
  card.querySelector('strong')!.textContent = amountText(damage.exercise, damage.goal) + (damage.exercise === 'pushup' ? ' (auch auf den Knien)' : '');
  card.querySelector('.done')!.textContent = `${damage.done} / ${damage.goal}`;
  const bar = card.querySelector<HTMLElement>('i')!;
  bar.style.width = `${(damage.done / damage.goal) * 100}%`;
  bar.style.background = MATERIAL_COLOR[damage.exercise];
  const swap = card.querySelector('button')!;
  swap.setAttribute('aria-label', `${name} mit einer anderen Übung als ${exerciseName(damage.exercise)} reparieren`);
  swap.addEventListener('click', () => {
    if (damage.done === 0 || confirm('Der Fortschritt dieser Reparatur geht dabei verloren. Trotzdem wechseln?')) onSwap();
  });
  return card;
}

/** Fortschritt der passenden Reparatur, für die Anzeige im Training. */
export function liveRepairText(damages: readonly Damage[], exercise: ExerciseId): string {
  const damage = damages.find((d) => d.exercise === machineOf(exercise));
  return damage ? `Reparatur ${damage.done} / ${damage.goal}` : '';
}

/** Kurzliste vor dem Training. */
export const openRepairsText = (damages: readonly Damage[]): string =>
  damages.length === 0 ? '' : `Reparaturen: ${damages.map((d) => amountText(d.exercise, d.goal - d.done)).join(', ')}`;

/** Überschrift, die sagt, wie es der Stadt geht. */
export const careTitle = ({ power, food, damages }: CitySnapshot): string =>
  !power.on ? 'Deine Stadt sitzt im Dunkeln' : !food.on ? 'Deine Bewohner haben Hunger' : damages.length > 0 ? 'Deine Stadt braucht dich' : 'In deiner Stadt läuft alles';

/** Zustand der Stadt auf der Startseite. Baut nur neu auf, wenn sich etwas geändert hat. */
export class CareBoard {
  private key = '';
  constructor(private readonly root: HTMLElement, private readonly onSwap: (lot: number) => void) {}

  render(city: CitySnapshot): void {
    const { power, food, damages, lots } = city;
    const key = JSON.stringify([power, food, damages, damages.map((d) => lots[d.lot])]);
    if (key === this.key) return;
    this.key = key;
    this.root.hidden = power.need === 0 && damages.length === 0;
    this.root.querySelector('h2')!.textContent = careTitle(city);
    this.root.querySelector('div')!.replaceChildren(
      ...(power.need > 0 ? [powerCard(power)] : []),
      ...(food.need > 0 ? [foodCard(food)] : []),
      ...damages.map((d) => repairCard(d, buildingName(lots, d.lot), () => this.onSwap(d.lot))),
    );
  }
}
