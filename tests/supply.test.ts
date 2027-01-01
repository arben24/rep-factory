import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { passDays } from '../src/game/care';
import { build, cityBonus, fed, foodCapacity, foodDays, foodNeed, openBlocks } from '../src/game/city';
import { addRep, projectNeeds, snapshot } from '../src/game/game';
import { rideFoodDays, rideGoal } from '../src/game/ride';
import { parseSave, serialize } from '../src/game/save';
import { newGame, noMaterials } from '../src/game/state';
import type { GameState } from '../src/game/state';
import { logCity, statsBuckets } from '../src/game/stats';
import { scaleFor } from '../src/ui/charts';

const DAY = 24 * 3_600_000;
const MONDAY = new Date(2027, 0, 4, 18).getTime();
const F = CONFIG.game.food;
const lots = openBlocks(11).flatMap((b) => [0, 1, 2, 3].map((i) => b * 4 + i));
const town = (houses: number, projectsDone = 6): GameState => {
  const s = { ...newGame(), projectsDone };
  for (const lot of lots.slice(0, houses)) s.city[lot] = { type: 'house', level: 1 };
  passDays(s, MONDAY);
  return s;
};

describe('Fahrten bringen Ladung statt Bauteile', () => {
  it('auf dem Traktor entstehen Nahrung und keine Bleche', () => {
    const s = town(8);
    s.care.food = 1;
    s.care.power = 1;
    const r = addRep(s, 'squat', MONDAY, 1, 1, 0, 'tractor');
    expect(r.parts).toBe(0);
    expect(s.built).toEqual(noMaterials());
    expect(r.cargo).toMatchObject({ ride: 'tractor', amount: 6, full: false });
    expect(s.care.food).toBe(7);
    expect(s.care.power).toBe(1); // der Generator steht still
    expect(r.energy).toBeGreaterThan(0);
    expect(s.days['2027-01-04']!.squat).toBe(1);
  });
  it('eine Fahrt repariert nichts, zählt aber für die Übung', () => {
    const s = town(8);
    s.care.damages = [{ lot: lots[0]!, exercise: 'squat', goal: 5, done: 0 }];
    addRep(s, 'squat', MONDAY, 1, 1, 0, 'tractor');
    expect(s.care.damages[0]!.done).toBe(0);
    expect(s.records.squat).toBe(1);
  });
  it('ohne Fahrt oder mit anderer Übung läuft die Maschine wie immer', () => {
    for (const [exercise, ride] of [['squat', null], ['plank', 'tractor']] as const) {
      const r = addRep(town(8), exercise, MONDAY, 1, 1, 0, ride);
      expect(r.cargo).toBeNull();
      expect(r.parts).toBeGreaterThan(0);
    }
  });
  it('die Rakete bringt mehr Energie statt Nahrung', () => {
    const [a, b] = [town(8), town(8)];
    const food = b.care.food;
    const r = addRep(b, 'kneePushup', MONDAY, 1, 1, 0, 'rocket');
    expect(r.energy).toBeCloseTo(addRep(a, 'kneePushup', MONDAY).energy * CONFIG.game.rides.rocketEnergy);
    expect(r.parts).toBe(0);
    expect(b.care.food).toBe(food);
  });
  it('Schwung bringt so viel mehr Nahrung, wie er Wiederholungen spart', () => {
    const r = addRep(town(8), 'squat', MONDAY, 1, 2, 1, 'tractor');
    expect(r.cargo!.amount).toBeCloseTo(6 * (1 + CONFIG.game.rides.tempoBoost));
  });
});

describe('Nahrung', () => {
  it('braucht die Stadt erst mit dem Traktor, dann beginnt sie mit dem Anfangsvorrat', () => {
    const s = town(8, 0);
    expect(foodNeed(s)).toBe(0);
    s.built = { ...projectNeeds(0), squat: projectNeeds(0).squat - 0.01 };
    expect(addRep(s, 'squat', MONDAY).projectDone).toBe(0);
    expect(foodNeed(s)).toBeGreaterThan(0);
    expect(s.care.food).toBe(foodNeed(s) * F.startDays);
  });
  it('auch der Anschluss durch ein neues Haus beginnt mit dem Anfangsvorrat', () => {
    const s = town(CONFIG.game.care.powerFrom - 1);
    s.questBricks = 9;
    expect(foodNeed(s)).toBe(0);
    build(s, lots[20]!, 'house');
    expect(s.care.food).toBe(foodNeed(s) * F.startDays);
  });
  it('reicht genau so viele Tage wie angegeben, danach helfen die Bewohner weniger', () => {
    const s = town(8);
    s.care.power = 1e6;
    const bonus = cityBonus(s);
    for (let d = 1; d <= F.storeDays; d++) {
      expect(fed(s)).toBe(true);
      passDays(s, MONDAY + d * DAY);
    }
    expect(fed(s)).toBe(false);
    expect(snapshot(s, MONDAY + 7 * DAY).city.food).toMatchObject({ on: false, days: 0, level: 0 });
    s.care.damages = [];
    s.care.power = 1e6;
    expect(cityBonus(s) - 1).toBeCloseTo((bonus - 1) * F.hungryBonus);
    expect(addRep(s, 'squat', MONDAY + 7 * DAY, 1, 1, 0, 'tractor').cargo!.relief).toBe(true);
    expect(fed(s)).toBe(true);
  });
  it('der Speicher läuft nie über', () => {
    const s = town(8);
    for (let i = 0; i < 50; i++) addRep(s, 'squat', MONDAY, 1, 1, 0, 'tractor');
    expect(s.care.food).toBe(foodCapacity(s));
    expect(addRep(s, 'squat', MONDAY, 1, 1, 0, 'tractor').cargo!.full).toBe(true);
  });
  it('Bauernhöfe verlängern den Vorrat bis zur Obergrenze', () => {
    const s = town(8);
    s.city[lots[30]!] = { type: 'farm', level: 3 };
    expect(foodDays(s)).toBe(F.storeDays + 1.5);
    for (const lot of lots.slice(31, 36)) s.city[lot] = { type: 'farm', level: 3 };
    expect(foodDays(s)).toBe(F.storeDays + F.extraDaysMax);
  });
  it('zwei kurze Traktorfahrten pro Woche ernähren auch eine Metropole', () => {
    const s = town(8);
    for (const lot of lots) s.city[lot] = { type: 'tower', level: 3 };
    expect(rideGoal(s, 'tractor')).toBe(CONFIG.game.rides.goal.squat[0]);
    expect(rideFoodDays(s, 'tractor')! * 2).toBeGreaterThanOrEqual(7);
    expect(rideFoodDays(s, 'rocket')).toBeNull();
  });
  it('alte Spielstände beginnen mit dem Anfangsvorrat, kaputte werden abgelehnt', () => {
    const raw = JSON.parse(serialize(town(8))) as { care: Record<string, unknown>; log?: unknown };
    delete raw.care.food;
    delete raw.log;
    const s = parseSave(JSON.stringify(raw));
    expect(s.care.food).toBe(foodNeed(s) * F.startDays);
    expect(() => parseSave(JSON.stringify({ ...raw, care: { ...raw.care, food: -1 } }))).toThrow();
    for (const log of [1, { gestern: {} }, { '2027-01-04': { best: {}, residents: -1 } }]) expect(() => parseSave(JSON.stringify({ ...raw, log }))).toThrow();
  });
});

describe('Statistik', () => {
  const trained = () => {
    const s = town(8);
    for (let i = 1; i <= 60; i++) addRep(s, 'squat', MONDAY - 7 * DAY, 1, i);
    for (let i = 1; i <= 10; i++) addRep(s, 'jumpingJack', MONDAY, 1, i);
    return s;
  };
  it('teilt 4 Wochen in Tage auf, der letzte ist heute', () => {
    const b = statsBuckets(trained(), 'weeks', MONDAY);
    expect(b).toHaveLength(28);
    expect(b.at(-1)).toMatchObject({ from: '2027-01-04', points: 10, trained: 1, goals: 0, best: { jumpingJack: 10 } });
    expect(b.at(-8)).toMatchObject({ from: '2026-12-28', points: 120, goals: 1, best: { squat: 60 } });
    expect(b[0]!.residents).toBeNull();
    expect(b.at(-5)!.residents).toBe(b.at(-8)!.residents); // letzter bekannter Stand
  });
  it('Wochen beginnen montags, Monate am Ersten, und kein Punkt geht verloren', () => {
    const s = trained();
    for (const range of ['weeks', 'halfYear', 'all'] as const) expect(statsBuckets(s, range, MONDAY).reduce((n, b) => n + b.points, 0), range).toBe(130);
    expect(statsBuckets(s, 'halfYear', MONDAY + 2 * DAY).at(-1)).toMatchObject({ from: '2027-01-04', to: '2027-01-10' });
    const months = statsBuckets(s, 'all', MONDAY);
    expect(months.slice(-2).map((b) => [b.from, b.to])).toEqual([['2026-12-01', '2026-12-31'], ['2027-01-01', '2027-01-31']]);
  });
  it('Abschnitte schließen auch über Zeitumstellung und Schaltjahr lückenlos an', () => {
    for (const now of [new Date(2027, 3, 10, 1).getTime(), new Date(2028, 2, 31, 23).getTime()])
      for (const range of ['weeks', 'halfYear', 'all'] as const) {
        const b = statsBuckets(newGame(), range, now);
        for (let i = 1; i < b.length; i++) expect(new Date(`${b[i]!.from}T12:00`).getTime() - new Date(`${b[i - 1]!.to}T12:00`).getTime(), b[i]!.from).toBeLessThan(DAY + 2 * 3_600_000);
      }
  });
  it('merkt sich die Bewohner nach dem Bauen und übersteht Speichern', () => {
    const s = trained();
    s.city[lots[20]!] = { type: 'house', level: 3 };
    logCity(s, MONDAY);
    expect(parseSave(serialize(s)).log).toEqual(s.log);
    expect(s.log['2027-01-04']!.residents).toBe(130);
  });
  it('die Achse hat runde Schritte und reicht immer aus', () => {
    for (const max of [0, 1, 3, 7, 25, 100, 133, 980, 12_345]) {
      const { top, step } = scaleFor(max);
      expect(top).toBeGreaterThanOrEqual(max);
      expect(Number.isInteger(step) && top / step <= 4, String(max)).toBe(true);
    }
  });
});
