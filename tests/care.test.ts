import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { maxDamages, passDays, swapRepair, wearPerDay } from '../src/game/care';
import { batteryDays, build, cityBonus, citySize, dailyNeed, demolish, extend, isDamaged, openBlocks, powerCapacity, powered, residents, wearCut } from '../src/game/city';
import { addRep, snapshot } from '../src/game/game';
import { parseSave, serialize } from '../src/game/save';
import { newGame } from '../src/game/state';
import type { GameState } from '../src/game/state';
import { WorkoutRun, rescueWorkout } from '../src/game/workout';

const DAY = 24 * 3_600_000;
const MONDAY = new Date(2027, 0, 4, 18).getTime();
const K = CONFIG.game.care;
/** Stadt mit so vielen Häusern, heute frisch versorgt. */
const town = (houses: number, level = 1): GameState => {
  const s = { ...newGame(), projectsDone: 11 };
  const lots = openBlocks(11).flatMap((b) => [0, 1, 2, 3].map((i) => b * 4 + i));
  for (const lot of lots.slice(0, houses)) s.city[lot] = { type: 'house', level };
  passDays(s, MONDAY);
  return s;
};

describe('Strom', () => {
  it('eine winzige Siedlung braucht noch keinen', () => {
    const s = town(K.powerFrom - 1);
    passDays(s, MONDAY + 20 * DAY);
    expect(dailyNeed(s)).toBe(0);
    expect(powered(s)).toBe(true);
  });
  it('der Anschluss beginnt mit voller Batterie', () => {
    const s = town(K.powerFrom - 1);
    s.questBricks = 99;
    const free = openBlocks(11).flatMap((b) => [0, 1, 2, 3].map((i) => b * 4 + i)).find((lot) => !s.city[lot])!;
    build(s, free, 'house');
    expect(s.care.power).toBe(powerCapacity(s));
    expect(powered(s)).toBe(true);
  });
  it('die volle Batterie überbrückt Ruhetage, am dritten Tag wird es dunkel', () => {
    const s = town(5);
    const days = [1, 2, 3].map((d) => {
      passDays(s, MONDAY + d * DAY);
      return [snapshot(s, MONDAY + d * DAY).city.power.days, powered(s)];
    });
    expect(days).toEqual([[2, true], [1, true], [0, false]]);
  });
  it('mehrmals am selben Tag oder mit zurückgestellter Uhr passiert nichts', () => {
    const s = town(5);
    const before = structuredClone(s);
    expect(passDays(s, MONDAY + 3_600_000)).toBe(false);
    expect(passDays(s, MONDAY - 5 * DAY)).toBe(false);
    expect(s).toEqual(before);
  });
  it('die erste Wiederholung macht das Licht wieder an, Plank lädt am schnellsten', () => {
    const s = town(5);
    passDays(s, MONDAY + 9 * DAY);
    const dark = cityBonus(s);
    const r = addRep(s, 'plank', MONDAY + 9 * DAY);
    expect(r.care.lightsOn).toBe(true);
    expect(s.care.power).toBe(CONFIG.game.exercises.plank.points * K.plankCharge);
    expect(cityBonus(s)).toBeGreaterThan(dark);
    expect(addRep(s, 'squat', MONDAY + 9 * DAY).care.lightsOn).toBe(false);
  });
  it('lädt nie über die Kapazität', () => {
    const s = town(5);
    for (let i = 0; i < 50; i++) addRep(s, 'squat', MONDAY);
    expect(s.care.power).toBe(powerCapacity(s));
  });
  it('eine größere Stadt braucht mehr, aber drei Einheiten pro Woche reichen immer', () => {
    const needs = [5, 20, 60, 100].map((n) => dailyNeed(town(n, 3)));
    expect(needs).toEqual([...needs].sort((a, b) => a - b));
    expect(needs[3]).toBeGreaterThan(needs[0]!);
    expect(K.needMax * 7).toBeLessThan(CONFIG.game.dailyGoal * CONFIG.game.weeklyGoal);
    expect(K.needMax * K.batteryDays).toBeLessThanOrEqual(CONFIG.game.dailyGoal);
  });
});

describe('Schäden', () => {
  it('kommen in großen Städten öfter, aber nie als Berg', () => {
    expect(wearPerDay(3)).toBe(0);
    expect(wearPerDay(60)).toBeGreaterThan(wearPerDay(10));
    const s = town(80, 3);
    passDays(s, MONDAY + 300 * DAY);
    expect(s.care.damages).toHaveLength(K.maxOpen);
    expect(maxDamages(1000)).toBe(K.maxOpen);
    expect(new Set(s.care.damages.map((d) => d.lot)).size).toBe(K.maxOpen);
    expect(new Set(s.care.damages.map((d) => d.exercise)).size).toBe(K.maxOpen);
    expect(Object.keys(s.city)).toHaveLength(80); // nichts zerstört
  });
  it('der Aufwand bleibt auch mit hohen Rekorden begrenzt', () => {
    const s = town(80, 3);
    for (const id of ['squat', 'jumpingJack', 'kneePushup', 'plank'] as const) s.records[id] = 9999;
    passDays(s, MONDAY + 30 * DAY);
    for (const d of s.care.damages) expect(d.goal).toBeLessThanOrEqual(Math.ceil(K.repair[d.exercise][1] * (1 + 2 * K.levelExtra)));
  });
  it('ein beschädigtes Haus hilft nicht mit, bis es repariert ist', () => {
    const s = town(10);
    const healthy = cityBonus(s);
    const lot = Number(Object.keys(s.city)[0]);
    s.care.damages = [{ lot, exercise: 'squat', goal: 3, done: 0 }];
    expect(cityBonus(s)).toBeLessThan(healthy);
    expect(residents(s)).toBe(100); // niemand zieht aus
    s.questBricks = 99;
    expect(extend(s, lot)).toBe(false);
    expect(demolish(s, lot)).toBe(false);
    addRep(s, 'jumpingJack', MONDAY); // falsche Übung
    addRep(s, 'squat', MONDAY);
    addRep(s, 'squat', MONDAY);
    expect(s.care.damages[0]!.done).toBe(2);
    const r = addRep(s, 'squat', MONDAY);
    expect(r.care.repaired).toMatchObject([{ lot, goal: 3 }]);
    expect(r.achievements.map((a) => a.id)).toContain('repair-1');
    expect(isDamaged(s, lot)).toBe(false);
    expect(cityBonus(s)).toBeCloseTo(healthy);
  });
  it('lassen sich mit einer anderen Übung reparieren', () => {
    const s = town(10);
    const lot = Number(Object.keys(s.city)[0]);
    s.care.damages = [{ lot, exercise: 'pushup', goal: 4, done: 2 }];
    expect(swapRepair(s, lot)).toBe(true);
    expect(s.care.damages[0]).toMatchObject({ exercise: 'plank', done: 0 });
    expect(swapRepair(s, 99)).toBe(false);
  });
});

describe('Spielstand mit Erhalt', () => {
  it('bleibt beim Speichern erhalten', () => {
    const s = town(40);
    passDays(s, MONDAY + 4 * DAY);
    expect(s.care.damages.length).toBeGreaterThan(0);
    expect(parseSave(serialize(s))).toEqual(s);
  });
  it('eine bestehende Stadt startet mit vollem Strom und ohne Schäden', () => {
    const { care: _, ...old } = town(20);
    const s = parseSave(JSON.stringify({ app: 'RepFactory', ...old }));
    expect(passDays(s, MONDAY + 50 * DAY)).toBe(true);
    expect(s.care.damages).toEqual([]);
    expect(s.care.power).toBe(powerCapacity(s));
  });
  it('lehnt einen Schaden ohne Gebäude ab', () => {
    const s = town(5);
    s.care.damages = [{ lot: 99, exercise: 'squat', goal: 5, done: 0 }];
    expect(() => parseSave(serialize(s))).toThrow('Ungültiger Spielstand');
  });
});

describe('Gebäude, die beim Erhalt helfen', () => {
  const withBuilding = (type: 'storage' | 'firehouse', count: number): GameState => {
    const s = town(30);
    Object.keys(s.city).slice(0, count).forEach((lot) => { s.city[Number(lot)] = { type, level: 3 }; });
    return s;
  };
  it('Stromspeicher verlängern die Batterie bis zur Obergrenze', () => {
    expect(batteryDays(town(30))).toBe(K.batteryDays);
    expect(batteryDays(withBuilding('storage', 1))).toBe(K.batteryDays + 3 * K.extraDaysPerLevel);
    const s = withBuilding('storage', 9);
    expect(batteryDays(s)).toBe(K.batteryDays + K.extraDaysMax);
    s.care.power = powerCapacity(s);
    passDays(s, MONDAY + 4 * DAY);
    expect(powered(s)).toBe(true);
  });
  it('Feuerwachen senken den Verschleiß, aber nie auf null', () => {
    expect(wearCut(withBuilding('firehouse', 1))).toBeCloseTo(3 * K.wearCutPerLevel);
    expect(wearCut(withBuilding('firehouse', 20))).toBe(K.wearCutMax);
    const s = withBuilding('firehouse', 20);
    passDays(s, MONDAY + DAY);
    expect(s.care.wear + s.care.serial).toBeCloseTo(wearPerDay(citySize(s)) * (1 - K.wearCutMax));
  });
  it('helfen nicht, solange sie selbst beschädigt sind', () => {
    const s = withBuilding('storage', 1);
    s.care.damages = [{ lot: Number(Object.keys(s.city).find((lot) => s.city[Number(lot)]!.type === 'storage')), exercise: 'squat', goal: 3, done: 0 }];
    expect(batteryDays(s)).toBe(K.batteryDays);
  });
});

describe('Stadteinsatz', () => {
  it('gibt es nur, wenn etwas kaputt ist', () => expect(rescueWorkout(town(10))).toBeNull());
  it('repariert alle Schäden und lädt dabei Strom', () => {
    const s = town(10);
    const lots = Object.keys(s.city).map(Number);
    s.care.power = 1;
    s.care.damages = [{ lot: lots[0]!, exercise: 'squat', goal: 6, done: 2 }, { lot: lots[1]!, exercise: 'pushup', goal: 3, done: 0 }];
    const { plan, steps } = rescueWorkout(s)!;
    expect(steps.map((one) => one.exercise)).toEqual(['jumpingJack', 'squat', 'kneePushup', 'plank']);
    expect(steps[1]!.amount).toBe(4);
    const run = new WorkoutRun(plan, steps);
    for (const one of steps) for (let i = 0; i < one.amount; i++) {
      addRep(s, one.exercise, MONDAY, 1, i + 1);
      run.add(one.exercise, 1, 0);
    }
    expect(run.finished).toBe(true);
    expect(s.care.damages).toEqual([]);
    expect(s.care.power).toBeGreaterThan(1);
  });
});
