import { CONFIG } from '../../config';
import { CITY_SIZE, cityResidents, isUnlocked, levelCost, lotCell, lotResidents, lotValue, maxLevel } from '../../game/city';
import type { CitySnapshot } from '../../game/city';
import type { GameSnapshot } from '../../game/game';
import { BUILDING_IDS, GIFT_IDS, isGift } from '../../game/state';
import type { BuildingId, Quest } from '../../game/state';
import { formatNumber } from '../format';
import { prepare } from '../scene/canvas';
import { foodText, gauge, buildingName, powerText, repairCard } from '../care';
import { questCard } from '../quests';
import { BUILDING_TEXT, brickText, projectName, rankName } from '../texts';
import { buildingHeight, drawBuilding } from './buildings';
import type { Camera, CityScene } from './cityScene';
import { Iso } from './iso';

/** Was die Stadtansicht am Spielstand ändern darf. Liefert false, wenn es nicht geht. */
export interface CityActions {
  build(lot: number, id: BuildingId): boolean;
  extend(lot: number): boolean;
  demolish(lot: number): boolean;
  swapQuest(slot: number): boolean;
  swapRepair(lot: number): boolean;
}

/** Geschenke, die noch aufgestellt werden können. */
const waiting = (city: CitySnapshot) => GIFT_IDS.filter((id) => city.gifts[id] > 0);
const canBuild = (city: CitySnapshot): boolean => city.bricks > 0 || waiting(city).length > 0;

const C = CONFIG.game.city;
const TAP_PX = 9;
const MIN_SCALE = 6;
const MAX_SCALE = 75;
const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

const percent = (factor: number): string => `${Math.round(factor * 100)} %`;
const effectText = (id: BuildingId, level: number): string => {
  const { residents, boost } = C.buildings[id];
  const { extraDaysPerLevel, wearCutPerLevel } = CONFIG.game.care;
  const days = extraDaysPerLevel * level;
  const farmDays = CONFIG.game.food.extraDaysPerLevel * level;
  const extra = id === 'storage' ? `, Stadtbatterie hält ${days.toLocaleString('de-DE')} ${days === 1 ? 'Tag' : 'Tage'} länger`
    : id === 'farm' ? `, Nahrung hält ${farmDays.toLocaleString('de-DE')} ${farmDays === 1 ? 'Tag' : 'Tage'} länger`
    : id === 'firehouse' ? `, ${percent(wearCutPerLevel * level)} weniger Schäden` : '';
  return (boost > 0 ? `${percent(boost * level)} mehr Bewohner im Block` : `${residents[level - 1]} Bewohner`) + extra;
};
export const bonusText = (city: CitySnapshot): string => `${(Math.round((city.bonus - 1) * 1000) / 10).toLocaleString('de-DE')} %`;

/** Aktuelle Uhrzeit mit Bruchteilen, für das Licht. */
export const hourNow = (): number => {
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
};

/** Ganze Stadt im Vollbild: ansehen, verschieben, zoomen und bauen. */
export class CityView {
  private readonly canvas: HTMLCanvasElement;
  private readonly panel: HTMLElement;
  private city: CitySnapshot | null = null;
  private camera: Camera | null = null;
  private selected: number | null = null;
  private quests: Quest[] = [];
  /** Platz des gerade gelesenen Auftrags. */
  private reading: number | null = null;
  private news = '';
  private panelKey = '';
  private lastDraw = 0;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private moved = 0;

  constructor(private readonly root: HTMLElement, private readonly scene: CityScene, private readonly actions: CityActions) {
    this.canvas = root.querySelector('canvas')!;
    this.panel = root.querySelector('#city-panel')!;
    this.listen();
  }

  open(): void {
    this.camera = null;
    this.selected = null;
    this.reading = null;
    this.news = '';
    this.panelKey = '';
    this.pointers.clear();
  }

  render(s: GameSnapshot): void {
    const { city } = s;
    this.city = city;
    this.quests = s.quests;
    this.root.querySelector('#city-rank')!.textContent = rankName(city.rank);
    this.root.querySelector('#city-residents')!.textContent = `${formatNumber(city.residents)} Bewohner`;
    const power = this.root.querySelector<HTMLElement>('#city-power')!;
    power.hidden = city.power.need === 0;
    power.setAttribute('aria-label', powerText(city.power));
    power.replaceChildren(gauge(city.power, 'battery'));
    const food = this.root.querySelector<HTMLElement>('#city-food')!;
    food.hidden = city.food.need === 0;
    food.setAttribute('aria-label', foodText(city.food));
    food.replaceChildren(gauge(city.food, 'basket'));
    const [count, unit] = brickText(city.bricks).split(' ');
    this.root.querySelector('#city-bricks strong')!.textContent = count!;
    this.root.querySelector('#city-bricks span')!.textContent = unit!;
    this.renderPanel(city);
  }

  draw(now: number): void {
    if (now - this.lastDraw < 30) return;
    const dt = Math.min(0.1, (now - this.lastDraw) / 1000);
    this.lastDraw = now;
    const view = prepare(this.canvas);
    if (!view || !this.city) return;
    this.camera ??= this.scene.fit(view.w, view.h);
    const free = this.selected !== null && !this.city.lots[this.selected];
    const marks = canBuild(this.city) && (this.selected === null || free);
    this.scene.draw(view.ctx, view.w, view.h, dt, this.camera, hourNow(), this.selected, marks);
  }

  // --- Karte bedienen

  private listen(): void {
    const { canvas } = this;
    const spot = (e: PointerEvent | WheelEvent) => {
      const box = canvas.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, spot(e));
      this.moved = this.pointers.size > 1 ? Infinity : 0;
    });
    canvas.addEventListener('pointermove', (e) => {
      const old = this.pointers.get(e.pointerId);
      if (!old) return;
      const now = spot(e);
      const other = [...this.pointers].find(([id]) => id !== e.pointerId)?.[1];
      this.pointers.set(e.pointerId, now);
      this.moved += Math.hypot(now.x - old.x, now.y - old.y);
      if (other) {
        const before = { x: (old.x + other.x) / 2, y: (old.y + other.y) / 2 };
        const after = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 };
        const grow = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(old.x - other.x, old.y - other.y));
        this.pan(after.x - before.x, after.y - before.y);
        this.zoom(grow, after.x, after.y);
      } else if (this.moved > TAP_PX) this.pan(now.x - old.x, now.y - old.y);
    });
    canvas.addEventListener('pointerup', (e) => {
      const at = this.pointers.get(e.pointerId);
      this.pointers.delete(e.pointerId);
      if (at && this.pointers.size === 0 && this.moved <= TAP_PX) this.tap(at.x, at.y);
    });
    canvas.addEventListener('pointercancel', (e) => this.pointers.delete(e.pointerId));
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const { x, y } = spot(e);
      this.zoom(Math.exp(-e.deltaY * 0.0015), x, y);
    }, { passive: false });
  }

  private pan(dx: number, dy: number): void {
    const c = this.camera;
    if (!c) return;
    const [across, down] = [dx / c.scale, (2 * dy) / c.scale];
    c.x = clamp(c.x - (down + across) / 2, -6, CITY_SIZE + 6);
    c.y = clamp(c.y - (down - across) / 2, -6, CITY_SIZE + 6);
  }

  /** Vergrößert so, dass der Punkt unter den Fingern stehen bleibt. */
  private zoom(factor: number, px: number, py: number): void {
    const c = this.camera;
    if (!c) return;
    const scale = clamp(c.scale * factor, MIN_SCALE, MAX_SCALE);
    const real = scale / c.scale;
    const [ox, oy] = [px - this.canvas.clientWidth / 2, py - this.canvas.clientHeight / 2];
    c.scale = scale;
    this.pan(ox - ox * real, oy - oy * real);
  }

  private tap(x: number, y: number): void {
    const caller = this.scene.callerUnder(x, y);
    if (caller !== null) {
      this.select(null);
      this.reading = caller;
      this.renderPanel(this.city!);
      return;
    }
    const lot = this.scene.lotUnder(x, y);
    this.select(lot === this.selected ? null : lot);
  }

  private select(lot: number | null): void {
    this.selected = lot;
    this.reading = null;
    this.news = '';
    if (this.city) this.renderPanel(this.city);
  }

  /** Wählt ein freies Grundstück und holt es ins Bild, am liebsten neben schon Gebautem. */
  private selectFree(): void {
    const { city, camera } = this;
    if (!city) return;
    const free = city.blocks.flatMap((b) => [0, 1, 2, 3].map((i) => b * 4 + i)).filter((lot) => !city.lots[lot]);
    const lot = free[0];
    if (lot === undefined) return;
    if (camera) {
      const cell = lotCell(lot);
      [camera.x, camera.y] = [cell.x + 0.5, cell.y + 0.5];
      camera.scale = Math.max(camera.scale, 26);
    }
    this.select(lot);
  }

  // --- Bedienfeld

  private renderPanel(city: CitySnapshot): void {
    const key = JSON.stringify([city, this.selected, this.news, this.reading, this.quests]);
    if (key === this.panelKey) return;
    this.panelKey = key;
    const lot = this.selected;
    const quest = this.reading === null ? undefined : this.quests[this.reading];
    if (quest) this.request(quest, this.reading!);
    else if (lot === null) this.overview(city);
    else if (city.lots[lot]) this.details(city, lot);
    else this.choices(city, lot);
  }

  private request(quest: Quest, slot: number): void {
    this.panel.replaceChildren(this.titleRow('Ein Auftrag für dich'), questCard(quest, () => this.actions.swapQuest(slot)));
  }

  private overview(city: CitySnapshot): void {
    const free = city.blocks.some((b) => [0, 1, 2, 3].some((i) => !city.lots[b * 4 + i]));
    const gift = waiting(city)[0];
    const count = city.damages.length;
    const title = this.news || (!city.power.on ? 'Stromausfall' : !city.food.on ? 'Deine Bewohner haben Hunger' : gift ? `Geschenk zum Aufstellen: ${BUILDING_TEXT[gift].levels[0]}` : city.bricks === 0 ? 'Der nächste Baustein kommt beim Training'
      : free ? 'Wo möchtest du bauen?' : 'Tippe auf ein Gebäude, um es auszubauen');
    const calm = city.power.on && city.food.on && count === 0;
    const lines = [
      city.power.on ? '' : 'Ohne Strom helfen die Bewohner nur halb so viel mit. Trainiere, und das Licht geht wieder an.',
      city.food.on ? '' : 'Hungrig helfen die Bewohner nur halb so viel mit. Fahr den Traktor und bring die Ernte ein.',
      count > 0 ? `${count === 1 ? 'Ein Gebäude ist beschädigt und hilft' : `${count} Gebäude sind beschädigt und helfen`} gerade nicht mit. Tippe auf den Schraubenschlüssel.` : '',
      calm && city.power.need > 0 ? `${powerText(city.power)}${city.food.need > 0 ? `, ${foodText(city.food)}` : ''}.` : '',
      city.bricks === 0 ? `${CONFIG.game.city.pointsPerBrick / CONFIG.game.exercises.squat.points} Kniebeugen ergeben einen Baustein.` : '',
      !calm ? '' : city.residents > 0 ? `Deine Bewohner helfen mit: ${bonusText(city)} mehr aus jeder Wiederholung.` : 'Bewohner helfen mit und machen jede Wiederholung wertvoller.',
      calm && city.nextRank !== null ? `Ab ${formatNumber(city.nextRank)} Bewohnern: ${rankName(city.rank + 1)}.` : '',
    ].filter(Boolean);
    this.panel.replaceChildren(heading(title), paragraph(lines.join(' ')));
    if (canBuild(city) && free) this.panel.append(button('Freies Grundstück wählen', () => this.selectFree(), 'primary'));
  }

  private choices(city: CitySnapshot, lot: number): void {
    const list = document.createElement('ul');
    list.className = 'choices';
    for (const id of [...waiting(city), ...BUILDING_IDS]) {
      const gift = isGift(id);
      const unlocked = isUnlocked(city, id);
      const item = document.createElement('li');
      const choice = document.createElement('button');
      if (gift) choice.className = 'gift';
      choice.disabled = !gift && (!unlocked || city.bricks < levelCost(1));
      choice.append(
        picture(id, 1, !unlocked), text('b', BUILDING_TEXT[id].levels[0]!),
        text('span', gift ? `Geschenk, ${effectText(id, 1)}` : unlocked ? effectText(id, 1) : `Kommt mit: ${projectName(C.buildings[id].projects - 1)}`),
        text('span', unlocked ? this.gain(city, lot, id, 1) : '', 'gain'),
      );
      choice.addEventListener('click', () => this.act(city, lot, () => this.actions.build(lot, id), `${BUILDING_TEXT[id].levels[0]} gebaut`));
      item.append(choice);
      list.append(item);
    }
    this.panel.replaceChildren(
      this.titleRow(canBuild(city) ? 'Was soll hier stehen?' : 'Dafür brauchst du einen Baustein'),
      list,
    );
  }

  private details(city: CitySnapshot, lot: number): void {
    const damage = city.damages.find((d) => d.lot === lot);
    if (damage) {
      this.panel.replaceChildren(
        this.titleRow('Hier muss repariert werden'),
        repairCard(damage, buildingName(city.lots, lot), () => this.actions.swapRepair(lot)),
        paragraph('Mach die Übung im Training. Danach hilft das Gebäude wieder mit, und du kannst es auch wieder ausbauen.'),
      );
      return;
    }
    const { type, level } = city.lots[lot]!;
    const names = BUILDING_TEXT[type].levels;
    const now = C.buildings[type].boost > 0 ? effectText(type, level) : `${formatNumber(lotResidents(city.lots, lot))} Bewohner`;
    const row = document.createElement('div');
    row.className = 'row';
    const top = maxLevel(type);
    if (level < top) {
      const cost = levelCost(level + 1);
      const up = button(`Ausbauen: ${brickText(cost)}`, () => this.act(city, lot, () => this.actions.extend(lot), `${names[level]} fertig`, true), 'primary');
      up.disabled = city.bricks < cost;
      row.append(up);
    }
    row.append(button(isGift(type) ? 'Woanders aufstellen' : 'Abreißen', () => this.act(city, lot, () => this.actions.demolish(lot), isGift(type) ? 'Abgebaut, das Geschenk kannst du neu aufstellen' : `Abgerissen, ${brickText(lotValue(city.lots[lot]!))} zurück`)));
    const next = isGift(type) ? 'Ein Geschenk deiner Bewohner.' : level < top ? `Danach: ${names[level]}, ${effectText(type, level + 1)} (${this.gain(city, lot, type, level + 1)}).` : 'Vollständig ausgebaut.';
    this.panel.replaceChildren(this.titleRow(`${names[level - 1]}: ${now}`), paragraph(next), row);
  }

  /** Was die Änderung der ganzen Stadt bringt. */
  private gain(city: CitySnapshot, lot: number, type: BuildingId, level: number): string {
    const more = cityResidents({ ...city.lots, [lot]: { type, level } }) - city.residents;
    return more > 0 ? `hier +${formatNumber(more)}` : 'hier noch ohne Häuser';
  }

  private act(before: CitySnapshot, lot: number, change: () => boolean, done: string, keep = false): void {
    if (!change()) return;
    this.scene.grow(lot);
    const after = this.city!;
    const more = after.residents - before.residents;
    // Nach dem Ausbau bleibt das Haus gewählt, nach dem Bau geht es mit dem nächsten Grundstück weiter.
    this.selected = keep && after.bricks > 0 ? lot : null;
    this.news = this.selected === null ? done + (more !== 0 ? `: ${more > 0 ? '+' : '−'}${formatNumber(Math.abs(more))} Bewohner` : '') : '';
    this.renderPanel(after);
  }

  private titleRow(title: string): HTMLElement {
    const row = document.createElement('div');
    row.className = 'title-row';
    row.append(heading(title), button('Schließen', () => this.select(null)));
    return row;
  }
}

function text(tag: string, content: string, className = ''): HTMLElement {
  const view = document.createElement(tag);
  view.textContent = content;
  view.className = className;
  return view;
}
const heading = (content: string): HTMLElement => text('h2', content);
const paragraph = (content: string): HTMLElement => text('p', content);
function button(content: string, onClick: () => void, className = ''): HTMLButtonElement {
  const view = text('button', content, className) as HTMLButtonElement;
  view.type = 'button';
  view.addEventListener('click', onClick);
  return view;
}

/** Kleines Bild eines Gebäudes. */
function picture(id: BuildingId, level: number, locked: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  if (locked) canvas.className = 'locked';
  requestAnimationFrame(() => {
    const view = prepare(canvas);
    if (!view) return;
    const g = new Iso(view.ctx);
    g.scale = Math.min(view.w / 2.1, view.h / (1.1 + buildingHeight(id, level)));
    g.ox = view.w / 2;
    g.oy = view.h - g.scale * 1.05;
    drawBuilding(g, id, level, 0, 0, 5, 1);
  });
  return canvas;
}
