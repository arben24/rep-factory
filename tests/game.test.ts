import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { addRep, advance, baseProduction, buyUpgrade, goalsThisWeek, isRestDay, production, repGain, snapshot, trainingBonus, upgradeCost } from '../src/game/game';
import { dayKey, endOfDay, weekDays } from '../src/game/calendar';
import { loadGame, parseSave, saveGame, serialize } from '../src/game/save';
import { newGame } from '../src/game/state';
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
    ['falsche Version', serialize({ ...newGame(0), version: 9 as 1 })],
    ['kaputte Stufe', serialize({ ...newGame(0), upgrades: { ...newGame(0).upgrades, crank: 1.5 } })],
  ])('lehnt ungültigen Import ab: %s', (_name, text) => expect(() => parseSave(text)).toThrow('Ungültiger Spielstand'));

  it('die Anzeige-Daten lassen sich als JSON verschicken', () => {
    const view = snapshot(played(), MONDAY);
    expect(JSON.parse(JSON.stringify(view))).toEqual(view);
  });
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
        for (let i = 0; i < 30; i++) { addRep(s, 'squat', t + i * 5000); bought += shop(t + i * 5000); }
        for (let i = 0; i < 40; i++) { addRep(s, 'jumpingJack', t + 300_000 + i * 2000); bought += shop(t + 300_000 + i * 2000); }
        log.push({ bought, perSecond: baseProduction(s) });
      }
    }
    if (process.env.PACING) console.log(log.map((l, i) => `${i + 1}: ${l.bought} Käufe, ${l.perSecond.toPrecision(3)}/s`).join('\n'), s.upgrades);
    expect(s.stars).toBe(12);
    const bought = log.map((l) => l.bought);
    expect(bought[0]).toBeGreaterThanOrEqual(8);
    expect(bought[0]).toBeLessThanOrEqual(40);
    // Die ersten sechs Wochen sollen flüssig laufen. Danach übernimmt später das Prestige-System.
    expect(Math.min(...bought.slice(0, 18))).toBeGreaterThanOrEqual(3);
    expect(Math.min(...bought)).toBeGreaterThanOrEqual(1);
  });
});
