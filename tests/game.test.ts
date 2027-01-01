import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { addRep, finishWorkout, isUnlocked, nextUnlock, permanentBonus, advance, baseProduction, buyUpgrade, goalsThisWeek, isRestDay, production, repGain, snapshot, trainingBonus, upgradeCost } from '../src/game/game';
import { dayKey, endOfDay, weekDays } from '../src/game/calendar';
import { loadGame, parseSave, saveGame, serialize } from '../src/game/save';
import { newGame, noCounts } from '../src/game/state';
import { ACHIEVEMENTS } from '../src/game/achievements';
import { WORKOUTS, WorkoutRun, planSteps } from '../src/game/workout';
import type { GameState } from '../src/game/state';

const G = CONFIG.game;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Montag, 4. Januar 2027, 18 Uhr Ortszeit. */
const MONDAY = new Date(2027, 0, 4, 18).getTime();
const withCranks = (levels: number, now = MONDAY): GameState => {
  const s = newGame(now);
  s.upgrades.crank = levels;
  return s;
};
const reachGoal = (s: GameState, now: number) => {
  let result = { goalReached: false, starEarned: false };
  for (let i = 0; i < G.dailyGoal / G.exercises.squat.points; i++) result = addRep(s, 'squat', now);
  return result;
};

describe('Ertrag und Upgrades', () => {
  it('die erste Kniebeuge bringt Grundwert mal Bonus', () => {
    const s = newGame(MONDAY);
    expect(addRep(s, 'squat', MONDAY).gain).toBe(G.exercises.squat.base * G.bonus.normal);
    expect(s.energy).toBe(G.exercises.squat.base * G.bonus.normal);
  });

  it('der Ertrag wächst mit der Produktion mit', () => {
    const s = withCranks(100);
    const expected = (G.exercises.squat.base + G.exercises.squat.seconds * baseProduction(s)) * G.bonus.normal;
    expect(repGain(s, 'squat', MONDAY)).toBeCloseTo(expected);
  });

  it('kauft nur mit genug Energie, Preis steigt', () => {
    const s = newGame(MONDAY);
    expect(buyUpgrade(s, 'crank', MONDAY)).toBe(false);
    s.energy = G.upgrades.crank.cost;
    expect(buyUpgrade(s, 'crank', MONDAY)).toBe(true);
    expect(s.energy).toBe(0);
    expect(upgradeCost(s, 'crank')).toBeGreaterThan(G.upgrades.crank.cost);
  });

  it('alle 25 Stufen verdoppelt sich die Leistung', () => {
    const before = baseProduction(withCranks(G.milestone - 1)) / (G.milestone - 1);
    expect(baseProduction(withCranks(G.milestone)) / G.milestone).toBeCloseTo(before * 2);
  });

  it('das Lager hat eine Höchststufe', () => {
    const s = newGame(MONDAY);
    s.energy = 1e30;
    for (let i = 0; i < 50; i++) buyUpgrade(s, 'storage', MONDAY);
    expect(s.upgrades.storage).toBe(G.upgrades.storage.maxLevel);
  });
});

describe('Offline-Fortschritt', () => {
  it('läuft weiter, bis das Lager voll ist', () => {
    const half = withCranks(10);
    expect(advance(half, MONDAY + HOUR)).toMatchObject({ storageFull: false });
    expect(half.energy).toBeCloseTo(baseProduction(half) * 3600);
    const full = withCranks(10);
    expect(advance(full, MONDAY + 5 * DAY)).toMatchObject({ storageFull: true });
    expect(full.energy).toBeCloseTo(baseProduction(full) * G.storageHours * 3600);
  });

  it('viele kleine Schritte ergeben dasselbe wie ein großer', () => {
    const a = withCranks(10);
    const b = withCranks(10);
    for (let t = 1000; t <= HOUR; t += 1000) advance(a, MONDAY + t);
    advance(b, MONDAY + HOUR);
    expect(a.energy).toBeCloseTo(b.energy, 4);
  });

  it('eine zurückgestellte Uhr kostet nichts', () => {
    const s = withCranks(10);
    s.energy = 5;
    advance(s, MONDAY - DAY);
    expect(s.energy).toBe(5);
  });

  it('der Ruhetagsbonus zählt nur bis zu seinem Ende', () => {
    const s = withCranks(10);
    s.restBoostUntil = MONDAY + HOUR;
    advance(s, MONDAY + 2 * HOUR);
    expect(s.energy).toBeCloseTo(baseProduction(s) * 3600 * (G.restBoost + 1));
  });
});

describe('Regelmäßigkeit statt Übertraining', () => {
  it('nach dem Tagesziel sinkt der Bonus bis zum Mindestwert', () => {
    const s = newGame(MONDAY);
    expect(trainingBonus(s, MONDAY)).toBe(G.bonus.normal);
    expect(reachGoal(s, MONDAY).goalReached).toBe(true);
    expect(trainingBonus(s, MONDAY)).toBe(G.bonus.normal);
    addRep(s, 'squat', MONDAY);
    expect(trainingBonus(s, MONDAY)).toBeLessThan(G.bonus.normal);
    reachGoal(s, MONDAY);
    expect(trainingBonus(s, MONDAY)).toBeCloseTo(G.bonus.min);
  });

  it('am Ruhetag laufen die Maschinen schneller, Training bringt weniger', () => {
    const s = withCranks(10);
    reachGoal(s, MONDAY);
    const tuesday = MONDAY + DAY;
    expect(isRestDay(s, tuesday)).toBe(true);
    expect(production(s, tuesday)).toBeCloseTo(baseProduction(s) * G.restBoost);
    expect(trainingBonus(s, tuesday)).toBe(G.bonus.restDay);
    const wednesday = MONDAY + 2 * DAY;
    expect(isRestDay(s, wednesday)).toBe(false);
    expect(production(s, wednesday)).toBeCloseTo(baseProduction(s));
  });

  it('Training am Ruhetag verlängert den Ruhetagsbonus nicht', () => {
    const s = newGame(MONDAY);
    reachGoal(s, MONDAY);
    const until = s.restBoostUntil;
    reachGoal(s, MONDAY + DAY);
    expect(s.restBoostUntil).toBe(until);
    expect(trainingBonus(s, MONDAY + 2 * DAY)).toBe(G.bonus.normal);
  });

  it('drei Tagesziele bringen genau einen Stern pro Woche', () => {
    const s = newGame(MONDAY);
    const stars = [0, 2, 4, 6].map((d) => reachGoal(s, MONDAY + d * DAY).starEarned);
    expect(stars).toEqual([false, false, true, false]);
    expect(goalsThisWeek(s, MONDAY + 6 * DAY)).toBe(4);
    expect(goalsThisWeek(s, MONDAY + 7 * DAY)).toBe(0);
    expect(s.stars).toBe(1);
  });

  it('eine lange Pause nimmt nichts weg', () => {
    const s = withCranks(10);
    reachGoal(s, MONDAY);
    s.stars = 3;
    const before = structuredClone(s);
    advance(s, MONDAY + 60 * DAY);
    expect(s.energy).toBeGreaterThan(before.energy);
    expect([s.stars, s.upgrades]).toEqual([before.stars, before.upgrades]);
    expect(trainingBonus(s, MONDAY + 60 * DAY)).toBe(G.bonus.normal);
  });
});

describe('Kalender', () => {
  it('Woche beginnt am Montag, auch am Sonntag', () => {
    expect(weekDays(MONDAY + 6 * DAY)[0]).toBe('2027-01-04');
    expect(weekDays(MONDAY)[6]).toBe('2027-01-10');
  });
  it('Tagesgrenzen stimmen auch bei der Zeitumstellung', () => {
    const march = new Date(2027, 2, 27, 23, 30).getTime();
    expect(dayKey(march, 1)).toBe('2027-03-28');
    expect(dayKey(endOfDay(march, 1))).toBe('2027-03-29');
  });
});

describe('Spielstand', () => {
  const memory = (initial: Record<string, string> = {}) => {
    const data = new Map(Object.entries(initial));
    return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };
  const played = () => {
    const s = withCranks(3);
    reachGoal(s, MONDAY);
    return s;
  };
  it('Export und Import ergeben denselben Stand', () => expect(parseSave(serialize(played()))).toEqual(played()));
  it('Speichern und Laden ergeben denselben Stand', () => {
    const store = memory();
    saveGame(store, played());
    expect(loadGame(store, 0)).toEqual({ state: played(), broken: false });
  });
  it('bewahrt einen defekten Stand auf', () => {
    const store = memory({ 'repfactory-save': '{kaputt' });
    expect(loadGame(store, MONDAY)).toEqual({ state: newGame(MONDAY), broken: true });
    expect(store.data.get('repfactory-save-defekt')).toBe('{kaputt');
  });
  it.each([
    ['Text', 'hallo'],
    ['fremde Datei', '{"format":"repfactory-pose"}'],
    ['negative Energie', serialize({ ...newGame(0), energy: -5 })],
    ['falsche Version', serialize({ ...newGame(0), version: 9 as 2 })],
    ['kaputte Stufe', serialize({ ...newGame(0), upgrades: { ...newGame(0).upgrades, crank: 1.5 } })],
  ])('lehnt ungültigen Import ab: %s', (_name, text) => expect(() => parseSave(text)).toThrow('Ungültiger Spielstand'));

  it('die Anzeige-Daten lassen sich als JSON verschicken', () => {
    const view = snapshot(played(), MONDAY);
    expect(JSON.parse(JSON.stringify(view))).toEqual(view);
  });
});

describe('Freischalten durch Leistung', () => {
  it('der Hochofen braucht 10 normale Liegestütze am Stück', () => {
    const s = newGame(MONDAY);
    s.energy = 1e12;
    expect(buyUpgrade(s, 'furnace', MONDAY)).toBe(false);
    for (let i = 1; i <= 20; i++) addRep(s, 'kneePushup', MONDAY, 1, i);
    for (let i = 1; i <= 9; i++) addRep(s, 'pushup', MONDAY, 1, i);
    addRep(s, 'pushup', MONDAY, 1, 1); // Pause: Serie beginnt neu
    expect(isUnlocked(s, 'furnace')).toBe(false);
    expect(nextUnlock(s, 'pushup')).toEqual({ id: 'furnace', set: 10 });
    for (let i = 1; i <= 9; i++) expect(addRep(s, 'pushup', MONDAY, 1, i).unlocked).toEqual([]);
    expect(addRep(s, 'pushup', MONDAY, 1, 10)).toMatchObject({ unlocked: ['furnace'], record: true });
    expect(buyUpgrade(s, 'furnace', MONDAY)).toBe(true);
    expect(nextUnlock(s, 'pushup')).toBeNull();
  });

  it('meldet Rekord und Erfolg genau einmal', () => {
    const s = newGame(MONDAY);
    for (let i = 1; i < 5; i++) addRep(s, 'squat', MONDAY, 1, i);
    const bonus = permanentBonus(s);
    expect(addRep(s, 'squat', MONDAY, 1, 5).achievements.map((a) => a.id)).toEqual(['squat-set-5']);
    expect(permanentBonus(s)).toBeCloseTo(bonus + G.achievementBonus);
    expect(addRep(s, 'squat', MONDAY, 1, 5)).toMatchObject({ achievements: [], record: false });
  });

  it('Kennungen der Erfolge sind eindeutig', () =>
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length));
});

describe('Geführtes Training', () => {
  it('passt den Umfang an die eigenen Rekorde an, mit Grenzen', () => {
    const plan = WORKOUTS.find((w) => w.id === 'strength')!;
    const amounts = (records: object, knees = false) =>
      planSteps(plan, { ...noCounts(), ...records }, knees).slice(0, 3).map((s) => s.amount);
    expect(amounts({})).toEqual([6, 2, 10]);
    expect(amounts({ squat: 20, pushup: 10, plank: 60 })).toEqual([12, 6, 36]);
    expect(amounts({ squat: 999, pushup: 999, plank: 999 })).toEqual([25, 15, 60]);
    expect(planSteps(plan, noCounts(), true)[1]!.exercise).toBe('kneePushup');
  });

  it('führt durch Übungen und Pausen bis zum Ende', () => {
    const plan = WORKOUTS[0]!;
    const run = new WorkoutRun(plan, planSteps(plan, noCounts(), true));
    expect(run.add('squat', 1, 0)).toBeNull(); // zuerst sind Hampelmänner dran
    for (let i = 0; i < 9; i++) expect(run.add('jumpingJack', 1, i)).toBe('progress');
    expect(run.add('jumpingJack', 1, 10)).toBe('step-done');
    expect(run.tick(5000)).toBe(false);
    expect(run.tick(10 + 20_000)).toBe(true);
    expect(run.tick(10 + 20_000)).toBe(false);
    let last: string | null = null;
    while (!run.finished) last = run.add(run.step!.exercise, run.step!.amount, 0);
    expect(last).toBe('finished');
    expect(run.step).toBeNull();
  });

  it('belohnt den Abschluss', () => {
    const s = newGame(MONDAY);
    expect(finishWorkout(s, 1000)).toMatchObject({ bonus: 500, achievements: [{ id: 'workout-1' }] });
    expect(s.energy).toBe(500);
  });
});

it('übernimmt Spielstände aus Version 1', () => {
  const old = { app: 'RepFactory', version: 1, energy: 500, upgrades: { crank: 30, conveyor: 2, press: 0, gears: 1, storage: 0 },
    days: { '2027-01-01': { squat: 30, jumpingJack: 12 } }, lastGoalDay: null, restBoostUntil: 0, stars: 1, lastStarWeek: null, updatedAt: 5 };
  const s = parseSave(JSON.stringify(old));
  expect(s).toMatchObject({ version: 2, energy: 500, stars: 1, upgrades: { crank: 30, conveyor: 2, turbine: 0 } });
  expect(s.days['2027-01-01']).toEqual({ ...noCounts(), squat: 30, jumpingJack: 12 });
  expect(isUnlocked(s, 'conveyor')).toBe(true); // schon gebaut, bleibt nutzbar
  expect(parseSave(serialize(s))).toEqual(s);
});

describe('Spieltempo über 12 Wochen', () => {
  /** Drei Einheiten pro Woche, zweimal täglich kurz hineinschauen, immer das günstigste Upgrade kaufen. */
  it('jede Einheit bringt spürbare Fortschritte bei gleich viel Training', () => {
    const s = newGame(MONDAY - DAY);
    const log: Array<{ bought: number; perSecond: number }> = [];
    const shop = (t: number) => {
      let bought = 0;
      for (;;) {
        const next = snapshot(s, t).upgrades.filter((u) => u.affordable).sort((a, b) => a.cost - b.cost)[0];
        if (!next || !buyUpgrade(s, next.id, t)) return bought;
        bought += 1;
      }
    };
    for (let day = 0; day < 84; day++) {
      const t = MONDAY + day * DAY;
      shop(t - 10 * HOUR);
      if ([0, 2, 4].includes(day % 7)) {
        let bought = 0;
        // Annahme: Die Kraft wächst langsam, 10 Liegestütze am Stück gelingen in Woche 8.
        const week = Math.floor(day / 7) + 1;
        const session = [
          ['squat', 3, Math.min(20, 9 + week)],
          ['jumpingJack', 1, Math.min(40, 15 + 5 * week)],
          [week < 4 ? 'kneePushup' : 'pushup', 2, week < 4 ? 3 + week : Math.min(10, week + 2)],
          ['plank', 1, Math.min(60, 10 + 6 * week)],
        ] as const;
        for (const [exercise, sets, size] of session)
          for (let set = 0; set < sets; set++)
            for (let i = 1; i <= size; i++) { addRep(s, exercise, t, 1, i); bought += shop(t); }
        log.push({ bought, perSecond: baseProduction(s) });
      }
    }
    if (process.env.PACING) console.log(log.map((l, i) => `${i + 1}: ${l.bought} Käufe, ${l.perSecond.toPrecision(3)}/s`).join('\n'), s.upgrades);
    expect(s.stars).toBeGreaterThanOrEqual(11);
    const bought = log.map((l) => l.bought);
    expect(bought[0]).toBeGreaterThanOrEqual(8);
    expect(bought[0]).toBeLessThanOrEqual(40);
    // Die ersten sechs Wochen sollen flüssig laufen. Danach übernimmt später das Prestige-System.
    expect(Math.min(...bought.slice(0, 18))).toBeGreaterThanOrEqual(3);
    expect(Math.min(...bought)).toBeGreaterThanOrEqual(1);
  });
});
