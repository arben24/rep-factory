import { CONFIG } from '../config';
import { pointsOfDay } from './points';
import { GIFT_IDS, isGift, noGifts } from './state';
import type { BuildingId, Damage, GameState, Gifts, Lot } from './state';

const C = CONFIG.game.city;

/** Die Stadt besteht aus 5 x 5 Blöcken mit je 2 x 2 Grundstücken. Dazwischen liegen Straßen. */
export const BLOCKS = 5;
export const LOT_COUNT = BLOCKS * BLOCKS * 4;
const BLOCK_PITCH = 3;
/** Kantenlänge der Stadt in Feldern, mit den Straßen außen herum. */
export const CITY_SIZE = BLOCKS * BLOCK_PITCH + 1;

export const blockOf = (lot: number): number => Math.floor(lot / 4);
/** Linke obere Ecke eines Blocks samt Straße. */
export const blockCell = (block: number): { x: number; y: number } => ({
  x: (block % BLOCKS) * BLOCK_PITCH,
  y: Math.floor(block / BLOCKS) * BLOCK_PITCH,
});
export function lotCell(lot: number): { x: number; y: number } {
  const corner = blockCell(blockOf(lot));
  return { x: corner.x + 1 + (lot % 2), y: corner.y + 1 + Math.floor((lot % 4) / 2) };
}
/** Grundstück an einer Stelle der Karte, null bei Straße oder außerhalb. */
export function lotAt(x: number, y: number): number | null {
  const [cx, cy] = [Math.floor(x), Math.floor(y)];
  if (cx < 0 || cy < 0 || cx >= CITY_SIZE || cy >= CITY_SIZE) return null;
  const [sx, sy] = [(cx % BLOCK_PITCH) - 1, (cy % BLOCK_PITCH) - 1];
  if (sx < 0 || sy < 0) return null;
  return (Math.floor(cy / BLOCK_PITCH) * BLOCKS + Math.floor(cx / BLOCK_PITCH)) * 4 + sy * 2 + sx;
}

/** Reihenfolge, in der die Blöcke erschlossen werden: von der Mitte nach außen. */
const BLOCK_ORDER = Array.from({ length: BLOCKS * BLOCKS }, (_, block) => block)
  .map((block) => ({ block, far: Math.hypot((block % BLOCKS) - 1.6, Math.floor(block / BLOCKS) - 1.6) }))
  .sort((a, b) => a.far - b.far || a.block - b.block)
  .map(({ block }) => block);

/** Jedes fertige Fahrzeug erschließt neues Land. */
export const openBlocks = (projectsDone: number): number[] =>
  BLOCK_ORDER.slice(0, C.startBlocks + projectsDone * C.blocksPerProject);

// --- Bausteine

/** Baupunkte aus dem gesamten Training. Über dem Tagesziel zählt jeder Punkt weniger, damit niemand überzieht. */
const buildPoints = (s: GameState): number =>
  Object.values(s.days).reduce((sum, day) => {
    const points = pointsOfDay(day);
    const goal = CONFIG.game.dailyGoal;
    return sum + Math.min(points, goal) + Math.max(0, points - goal) * C.overGoalShare;
  }, 0);

export const bricksEarned = (s: GameState): number => Math.floor(buildPoints(s) / C.pointsPerBrick);

/** Kosten, um eine Stufe zu erreichen. */
export const levelCost = (level: number): number => level;
/** In einem Gebäude verbaute Bausteine. Geschenke kosten nichts. */
export const lotValue = (lot: Lot): number => (isGift(lot.type) ? 0 : (lot.level * (lot.level + 1)) / 2);
export const maxLevel = (id: BuildingId): number => (isGift(id) ? 1 : C.maxLevel);

/** Noch nicht verbaute Bausteine. */
export const bricks = (s: GameState): number =>
  Math.max(0, bricksEarned(s) + s.questBricks - Object.values(s.city).reduce((sum, lot) => sum + lotValue(lot), 0));

/** Geschenke, die noch keinen Platz in der Stadt haben. */
export function giftsLeft(s: GameState): Gifts {
  const left = noGifts();
  for (const id of GIFT_IDS) left[id] = Math.max(0, s.gifts[id] - Object.values(s.city).filter((lot) => lot.type === id).length);
  return left;
}

// --- Bauen

export const isUnlocked = (s: Pick<GameState, 'projectsDone'>, id: BuildingId): boolean =>
  s.projectsDone >= C.buildings[id].projects;

export function build(s: GameState, lot: number, id: BuildingId): boolean {
  if (s.city[lot] || !openBlocks(s.projectsDone).includes(blockOf(lot))) return false;
  if (isGift(id) ? giftsLeft(s)[id] === 0 : !isUnlocked(s, id) || bricks(s) < levelCost(1)) return false;
  grow(s, () => { s.city[lot] = { type: id, level: 1 }; });
  return true;
}

export function extend(s: GameState, lot: number): boolean {
  const current = s.city[lot];
  if (!current || isDamaged(s, lot) || current.level >= maxLevel(current.type) || bricks(s) < levelCost(current.level + 1)) return false;
  s.city[lot] = { ...current, level: current.level + 1 };
  return true;
}

/** Abreißen gibt alle Bausteine und Geschenke zurück. Umplanen kostet also nichts. */
export function demolish(s: GameState, lot: number): boolean {
  // Sonst ließe sich jede Reparatur durch Neubau umgehen.
  if (!s.city[lot] || isDamaged(s, lot)) return false;
  delete s.city[lot];
  return true;
}

// --- Bewohner

type Lots = GameState['city'];

/** Zuschlag für die Wohnhäuser eines Blocks durch Parks, Cafés und Ähnliches. */
export const blockBoost = (city: Lots, block: number): number =>
  [0, 1, 2, 3].reduce((sum, i) => {
    const lot = city[block * 4 + i];
    return sum + (lot ? C.buildings[lot.type].boost * lot.level : 0);
  }, 0);

export function lotResidents(city: Lots, lot: number): number {
  const current = city[lot];
  if (!current) return 0;
  const base = C.buildings[current.type].residents[current.level - 1] ?? 0;
  return Math.round(base * (1 + blockBoost(city, blockOf(lot))));
}

export const cityResidents = (city: Lots): number =>
  Object.keys(city).reduce((sum, lot) => sum + lotResidents(city, Number(lot)), 0);
export const residents = (s: GameState): number => cityResidents(s.city);

/** Faktor: Die Bewohner helfen mit. Wächst immer langsamer, damit dein Training das Wichtigste bleibt. */
export function cityBonus(s: GameState): number {
  // Beschädigte Gebäude zählen nicht, und im Dunkeln oder mit leerem Magen hilft es sich schlecht.
  const working = Object.fromEntries(Object.entries(s.city).filter(([lot]) => !isDamaged(s, Number(lot))));
  return 1 + Math.sqrt(cityResidents(working)) * C.bonusPerRoot
    * (powered(s) ? 1 : CONFIG.game.care.darkBonus) * (fed(s) ? 1 : CONFIG.game.food.hungryBonus);
}

// --- Erhalt

export const isDamaged = (s: GameState, lot: number): boolean => s.care.damages.some((d) => d.lot === lot);
/** Größe der Stadt: Summe aller Gebäudestufen. */
export const citySize = (s: GameState): number => Object.values(s.city).reduce((sum, b) => sum + b.level, 0);
export const buildingCount = (s: GameState): number => Object.keys(s.city).length;

/** Stromverbrauch pro Tag in Trainingspunkten. Wächst mit der Stadt bis zu einer Obergrenze. */
export function dailyNeed(s: GameState): number {
  const K = CONFIG.game.care;
  if (buildingCount(s) < K.powerFrom) return 0;
  return Math.min(K.needMax, Math.round(K.needBase + Math.sqrt(residents(s)) * K.needPerRoot));
}
/** Stufen aller unbeschädigten Gebäude einer Art. */
const levelsOf = (s: GameState, id: BuildingId): number =>
  Object.entries(s.city).reduce((sum, [lot, b]) => sum + (b.type === id && !isDamaged(s, Number(lot)) ? b.level : 0), 0);
/** So viele Tage reicht die volle Batterie. Stromspeicher verlängern das. */
export const batteryDays = (s: GameState): number => {
  const K = CONFIG.game.care;
  return K.batteryDays + Math.min(K.extraDaysMax, levelsOf(s, 'storage') * K.extraDaysPerLevel);
};
/** Anteil des Verschleißes, den Feuerwachen verhindern. */
export const wearCut = (s: GameState): number =>
  Math.min(CONFIG.game.care.wearCutMax, levelsOf(s, 'firehouse') * CONFIG.game.care.wearCutPerLevel);
export const powerCapacity = (s: GameState): number => dailyNeed(s) * batteryDays(s);
export const powered = (s: GameState): boolean => s.care.day === null || dailyNeed(s) === 0 || s.care.power > 0;

/** Nahrungsbedarf pro Tag. Er beginnt erst mit dem Traktor, vorher könnte ja niemand ernten. */
export function foodNeed(s: GameState): number {
  const count = residents(s);
  if (s.projectsDone < 1 || count === 0 || buildingCount(s) < CONFIG.game.care.powerFrom) return 0;
  const F = CONFIG.game.food;
  return Math.min(F.needMax, Math.round(F.needBase + Math.sqrt(count) * F.needPerRoot));
}
/** So viele Tage reicht der volle Speicher. */
export const foodDays = (s: GameState): number => {
  const F = CONFIG.game.food;
  return F.storeDays + Math.min(F.extraDaysMax, levelsOf(s, 'farm') * F.extraDaysPerLevel);
};
export const foodCapacity = (s: GameState): number => foodNeed(s) * foodDays(s);
export const foodStart = (s: GameState): number => foodNeed(s) * CONFIG.game.food.startDays;
export const fed = (s: GameState): boolean => s.care.day === null || foodNeed(s) === 0 || s.care.food > 0;

/** Ändert die Stadt. Was sie dadurch zum ersten Mal braucht, ist anfangs da: eine volle Batterie und etwas Nahrung. */
export function grow(s: GameState, change: () => void): void {
  const [power, food] = [dailyNeed(s), foodNeed(s)];
  change();
  if (power === 0 && dailyNeed(s) > 0) s.care.power = powerCapacity(s);
  if (food === 0 && foodNeed(s) > 0) s.care.food = foodStart(s);
}

/** Zustand eines Vorrats: Strom in der Batterie oder Nahrung im Speicher. */
export interface SupplyView {
  on: boolean;
  /** Füllung, 0 bis 1. */
  level: number;
  /** So viele Tage reicht er noch, aufgerundet. */
  days: number;
  /** Verbrauch pro Tag in Trainingspunkten, 0 solange die Stadt nichts davon braucht. */
  need: number;
  /** Voller Vorrat in Trainingspunkten. */
  capacity: number;
}

function supply(on: boolean, stock: number, need: number, capacity: number): SupplyView {
  return { on, level: need === 0 ? 1 : Math.min(1, stock / capacity), days: need === 0 || stock <= 0 ? 0 : Math.ceil(stock / need - 1e-9), need, capacity };
}

/** Nummer des Ortstyps, von der Siedlung bis zur Metropole. */
export const cityRank = (count: number): number => C.ranks.filter((from) => count >= from).length - 1;

export interface CitySnapshot {
  lots: Lots;
  blocks: number[];
  bricks: number;
  /** Geschenke, die noch aufgestellt werden können. */
  gifts: Gifts;
  residents: number;
  rank: number;
  /** Bewohner für den nächsten Ortstyp, null am Ende. */
  nextRank: number | null;
  bonus: number;
  power: SupplyView;
  food: SupplyView;
  damages: Damage[];
  /** Bestimmt, welche Fahrzeuge unterwegs und welche Gebäude frei sind. */
  projectsDone: number;
}

export function citySnapshot(s: GameState): CitySnapshot {
  const count = residents(s);
  const rank = cityRank(count);
  return {
    lots: { ...s.city }, blocks: openBlocks(s.projectsDone), bricks: bricks(s), gifts: giftsLeft(s), residents: count, rank,
    nextRank: C.ranks[rank + 1] ?? null, bonus: cityBonus(s),
    power: supply(powered(s), s.care.power, dailyNeed(s), powerCapacity(s)),
    food: supply(fed(s), s.care.food, foodNeed(s), foodCapacity(s)),
    damages: s.care.damages.map((d) => ({ ...d })), projectsDone: s.projectsDone,
  };
}
