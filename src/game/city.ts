import { CONFIG } from '../config';
import { pointsOfDay } from './points';
import { GIFT_IDS, isGift, noGifts } from './state';
import type { BuildingId, GameState, Gifts, Lot } from './state';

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
  s.city[lot] = { type: id, level: 1 };
  return true;
}

export function extend(s: GameState, lot: number): boolean {
  const current = s.city[lot];
  if (!current || current.level >= maxLevel(current.type) || bricks(s) < levelCost(current.level + 1)) return false;
  s.city[lot] = { ...current, level: current.level + 1 };
  return true;
}

/** Abreißen gibt alle Bausteine und Geschenke zurück. Umplanen kostet also nichts. */
export function demolish(s: GameState, lot: number): boolean {
  if (!s.city[lot]) return false;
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

/** Dauerhafter Faktor: Die Bewohner helfen mit. Wächst immer langsamer, damit dein Training das Wichtigste bleibt. */
export const cityBonus = (s: GameState): number => 1 + Math.sqrt(residents(s)) * C.bonusPerRoot;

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
  /** Bestimmt, welche Fahrzeuge unterwegs und welche Gebäude frei sind. */
  projectsDone: number;
}

export function citySnapshot(s: GameState): CitySnapshot {
  const count = residents(s);
  const rank = cityRank(count);
  return {
    lots: { ...s.city }, blocks: openBlocks(s.projectsDone), bricks: bricks(s), gifts: giftsLeft(s), residents: count, rank,
    nextRank: C.ranks[rank + 1] ?? null, bonus: cityBonus(s), projectsDone: s.projectsDone,
  };
}
