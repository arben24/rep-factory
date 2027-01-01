import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { LOT_COUNT, blockOf, bricks, build, cityBonus, cityRank, demolish, extend, lotAt, lotCell, openBlocks, residents } from '../src/game/city';
import { addRep, permanentBonus, snapshot } from '../src/game/game';
import { parseSave, serialize } from '../src/game/save';
import { newGame, noCounts } from '../src/game/state';
import type { GameState } from '../src/game/state';

const MONDAY = new Date(2027, 0, 4, 18).getTime();
const C = CONFIG.game.city;
/** Spielstand mit so vielen Tageszielen an verschiedenen Tagen. */
const trained = (days: number, projectsDone = 0): GameState => {
  const s = { ...newGame(), projectsDone };
  for (let i = 0; i < days; i++) s.days[`20${String(26 + Math.floor(i / 28)).padStart(2, '0')}-01-${String((i % 28) + 1).padStart(2, '0')}`] = { ...noCounts(), squat: 50 };
  return s;
};
const FREE = openBlocks(0)[0]! * 4;

describe('Karte', () => {
  it('jedes Grundstück ist über seine Stelle auffindbar', () => {
    for (let lot = 0; lot < LOT_COUNT; lot++) {
      const { x, y } = lotCell(lot);
      expect(lotAt(x + 0.5, y + 0.5)).toBe(lot);
    }
  });
  it('Straßen und Umland sind kein Grundstück', () => {
    for (const [x, y] of [[0.5, 1.5], [3.5, 4.5], [1.5, 15.5], [-1, 4], [4, 17]] as const) expect(lotAt(x, y)).toBeNull();
  });
  it('jedes Fahrzeug erschließt neues, angrenzendes Land, bis alles offen ist', () => {
    expect(openBlocks(0)).toHaveLength(C.startBlocks);
    expect(openBlocks(1)).toHaveLength(C.startBlocks + C.blocksPerProject);
    expect(new Set(openBlocks(99)).size).toBe(25);
    const all = openBlocks(99);
    all.forEach((block, i) => {
      if (i === 0) return;
      const near = all.slice(0, i).some((b) => Math.abs((b % 5) - (block % 5)) + Math.abs(Math.floor(b / 5) - Math.floor(block / 5)) === 1);
      expect(near).toBe(true);
    });
  });
});

describe('Bausteine', () => {
  it('10 Kniebeugen ergeben einen Baustein', () => {
    const s = newGame();
    const earned = Array.from({ length: 10 }, () => addRep(s, 'squat', MONDAY).bricks);
    expect(earned).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
    expect(bricks(s)).toBe(1);
  });
  it('über dem Tagesziel kommen sie langsamer', () => {
    const s = newGame();
    s.days['2027-01-04'] = { ...noCounts(), squat: 100 };
    expect(bricks(s)).toBe(5 + 1);
  });
  it('bisheriges Training zählt mit', () => expect(bricks(trained(4))).toBe(20));
  it('Zeit allein bringt nichts', () => {
    const s = trained(2);
    build(s, FREE, 'house');
    const before = snapshot(s, MONDAY).city;
    expect(snapshot(s, MONDAY + 90 * 24 * 3_600_000).city).toEqual(before);
  });
});

describe('Bauen', () => {
  it('kostet Bausteine und lehnt Unmögliches ab', () => {
    const s = trained(1);
    expect(build(s, FREE, 'house')).toBe(true);
    expect(build(s, FREE, 'park')).toBe(false); // schon bebaut
    expect(build(s, FREE + 1, 'tower')).toBe(false); // erst mit dem Kran
    const closed = Array.from({ length: 25 }, (_, b) => b).find((b) => !openBlocks(0).includes(b))!;
    expect(build(s, closed * 4, 'house')).toBe(false);
    expect(bricks(s)).toBe(4);
    expect(extend(s, FREE)).toBe(true);
    expect(bricks(s)).toBe(2);
    expect(extend(s, FREE)).toBe(false); // Stufe 3 kostet 3
    expect(s.city[FREE]!.level).toBe(2);
  });
  it('Abreißen gibt alles zurück', () => {
    const s = trained(2);
    build(s, FREE, 'house');
    extend(s, FREE);
    extend(s, FREE);
    expect(extend(s, FREE)).toBe(false); // höchste Stufe
    expect(bricks(s)).toBe(4);
    expect(demolish(s, FREE)).toBe(true);
    expect(demolish(s, FREE)).toBe(false);
    expect(bricks(s)).toBe(10);
  });
});

describe('Bewohner', () => {
  it('ein Park hilft nur den Häusern im selben Block', () => {
    const s = trained(3);
    build(s, FREE, 'house');
    const other = openBlocks(0)[1]! * 4;
    build(s, other, 'house');
    expect(residents(s)).toBe(20);
    build(s, FREE + 3, 'park');
    expect(blockOf(FREE + 3)).toBe(blockOf(FREE));
    expect(residents(s)).toBe(24);
  });
  it('machen jede Wiederholung dauerhaft wertvoller', () => {
    const s = trained(3);
    const before = permanentBonus(s);
    for (let i = 0; i < 4; i++) build(s, FREE + i, 'house');
    expect(residents(s)).toBe(40);
    expect(permanentBonus(s)).toBeCloseTo(before * cityBonus(s));
    expect(cityBonus(s)).toBeCloseTo(1.063, 3);
  });
  it('Ortstypen steigen mit den Bewohnern', () => expect([0, 49, 50, 300, 1e6].map(cityRank)).toEqual([0, 0, 1, 2, 5]));
});

describe('Spielstand mit Stadt', () => {
  it('bleibt beim Speichern erhalten', () => {
    const s = trained(3);
    build(s, FREE, 'house');
    build(s, FREE + 1, 'cafe');
    expect(parseSave(serialize(s))).toEqual(s);
  });
  it('ein Stand ohne Stadt beginnt mit leerem Land und allen Bausteinen', () => {
    const { city: _, ...old } = trained(3, 1);
    const s = parseSave(JSON.stringify({ app: 'RepFactory', ...old }));
    expect(s.city).toEqual({});
    expect(bricks(s)).toBe(15);
  });
  it.each([
    ['Grundstück', { 100: { type: 'house', level: 1 } }],
    ['Art', { 1: { type: 'burg', level: 1 } }],
    ['Stufe', { 1: { type: 'house', level: 4 } }],
  ])('lehnt falsche Werte ab: %s', (_name, city) =>
    expect(() => parseSave(serialize({ ...newGame(), city: city as unknown as GameState['city'] }))).toThrow('Ungültiger Spielstand'));
});
