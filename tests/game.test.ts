import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { TempoMeter } from '../src/counter/tempo';
import type { ExerciseId } from '../src/counter/types';
import { ACHIEVEMENTS } from '../src/game/achievements';
import { dayKey, endOfDay, weekDays } from '../src/game/calendar';
import { bricks, build, dailyNeed, extend, openBlocks, residents } from '../src/game/city';
import {
  addRep, buyUpgrade, finishWorkout, goalsThisWeek, isRestDay, nextTier, permanentBonus, projectAt, projectNeeds,
  repYield, snapshot, tierOf, trainingBonus, upgradeCost,
} from '../src/game/game';
import { passDays } from '../src/game/care';
import { refreshQuests } from '../src/game/quests';
import { loadGame, parseSave, saveGame, serialize } from '../src/game/save';
import { newGame, noCounts } from '../src/game/state';
import type { GameState } from '../src/game/state';
import { WORKOUTS, WorkoutRun, planSteps } from '../src/game/workout';

const G = CONFIG.game;
const DAY = 24 * 3_600_000;
/** Montag, 4. Januar 2027, 18 Uhr Ortszeit. */
const MONDAY = new Date(2027, 0, 4, 18).getTime();
const reachGoal = (s: GameState, now: number) => {
  let result = { goalReached: false, starEarned: false };
  for (let i = 0; i < G.dailyGoal / G.exercises.squat.points; i++) result = addRep(s, 'squat', now);
  return result;
};

describe('Du bist der Motor', () => {
  it('ohne Training passiert nichts, auch nicht nach Wochen', () => {
    const s = newGame();
    addRep(s, 'squat', MONDAY);
    buyUpgrade(s, 'squat');
    const before = structuredClone(s);
    snapshot(s, MONDAY + 30 * DAY);
    expect(s).toEqual(before);
  });

  it('jede Kniebeuge liefert Teile und Energie', () => {
    const s = newGame();
    const r = addRep(s, 'squat', MONDAY);
    expect(r).toMatchObject({ parts: G.bonus.normal, energy: G.exercises.squat.energy * G.bonus.normal });
    expect(s.built).toEqual({ squat: G.bonus.normal, jumpingJack: 0, pushup: 0, plank: 0 });
  });

  it('Liegestütze auf den Knien treiben dieselbe Maschine an', () => {
    const s = newGame();
    addRep(s, 'kneePushup', MONDAY);
    expect(s.built.pushup).toBeGreaterThan(0);
  });

  it('voller Schwung verdoppelt den Ertrag', () => {
    const s = newGame();
    expect(repYield(s, 'squat', MONDAY, 1).parts).toBe(repYield(s, 'squat', MONDAY, 0).parts * (1 + CONFIG.tempo.bonus));
  });

  it('Ausbau kostet Energie und hebt den Ertrag', () => {
    const s = newGame();
    expect(buyUpgrade(s, 'squat')).toBe(false);
    s.energy = G.machines.squat.cost;
    const before = repYield(s, 'squat', MONDAY, 0).parts;
    expect(buyUpgrade(s, 'squat')).toBe(true);
    expect(s.energy).toBe(0);
    expect(repYield(s, 'squat', MONDAY, 0).parts).toBeCloseTo(before * G.levelFactor);
    expect(upgradeCost(s, 'squat')).toBeGreaterThan(G.machines.squat.cost);
  });
});

describe('Schwung', () => {
  const run = (exercise: ExerciseId, intervalMs: number, reps: number) => {
    const meter = new TempoMeter();
    let level = 0;
    for (let i = 0; i < reps; i++) level = meter.add(exercise, i + 1, i * intervalMs);
    return { meter, level, end: (reps - 1) * intervalMs };
  };
  it('baut sich im Rhythmus auf', () => {
    expect(run('squat', 3000, 1).level).toBe(0);
    expect(run('squat', 3000, 4).level).toBeGreaterThan(0.6);
    expect(run('squat', 3000, 12).level).toBeGreaterThan(0.95);
  });
  it('belohnt schnelleres Training, aber nicht über das Zieltempo hinaus', () => {
    expect(run('squat', 4500, 10).level).toBeLessThan(run('squat', 3200, 10).level);
    expect(run('squat', 1200, 10).level).toBeCloseTo(run('squat', 3000, 10).level);
  });
  it('fällt in der Pause ab', () => {
    const { meter, level, end } = run('squat', 3000, 10);
    expect(meter.current(end + 3000)).toBeCloseTo(level);
    expect(meter.current(end + 15_000)).toBeLessThan(0.05);
  });
  it('wächst beim Plank mit der Haltezeit', () => {
    const meter = new TempoMeter();
    expect(meter.add('plank', 15, 0)).toBeCloseTo(0.5);
    expect(meter.add('plank', 60, 45_000)).toBe(1);
  });
});

describe('Umbau durch Leistung am Stück', () => {
  it('der zweite Hammer-Umbau braucht 10 normale Liegestütze', () => {
    const s = newGame();
    s.energy = 1e9;
    for (let i = 1; i <= 20; i++) addRep(s, 'kneePushup', MONDAY, 1, i);
    expect(tierOf(s, 'pushup')).toBe(1);
    expect(nextTier(s, 'pushup')).toEqual({ set: 10, best: 0, knees: false });
    for (let i = 1; i <= 9; i++) expect(addRep(s, 'pushup', MONDAY, 1, i).rebuilt).toBeNull();
    addRep(s, 'pushup', MONDAY, 1, 1); // Pause: Serie beginnt neu
    expect(tierOf(s, 'pushup')).toBe(1);
    const before = repYield(s, 'pushup', MONDAY + 3 * DAY, 0).parts / permanentBonus(s);
    expect(addRep(s, 'pushup', MONDAY, 1, 10)).toMatchObject({ rebuilt: 'pushup', record: true });
    expect(repYield(s, 'pushup', MONDAY + 3 * DAY, 0).parts / permanentBonus(s)).toBeCloseTo(before * G.tierFactor);
  });
  it('nach dem letzten Umbau kommt keiner mehr', () => {
    const s = newGame();
    s.records.squat = 999;
    expect(tierOf(s, 'squat')).toBe(4);
    expect(nextTier(s, 'squat')).toBeNull();
  });
  it('meldet einen Erfolg genau einmal', () => {
    const s = newGame();
    for (let i = 1; i < 5; i++) addRep(s, 'squat', MONDAY, 1, i);
    const bonus = permanentBonus(s);
    expect(addRep(s, 'squat', MONDAY, 1, 5).achievements.map((a) => a.id)).toEqual(['squat-set-5']);
    expect(permanentBonus(s)).toBeCloseTo(bonus + G.achievementBonus);
    expect(addRep(s, 'squat', MONDAY, 1, 5)).toMatchObject({ achievements: [], record: false });
  });
  it('Kennungen der Erfolge sind eindeutig', () =>
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length));
});

describe('Bauprojekte', () => {
  it('werden fertig, wenn alle vier Werkstoffe reichen, danach beginnt das nächste', () => {
    const s = newGame();
    const needs = projectNeeds(0);
    s.built = { ...needs, squat: needs.squat - 1 };
    addRep(s, 'plank', MONDAY, 5, 5);
    expect(s.built.plank).toBe(needs.plank); // nichts über den Bedarf hinaus
    expect(addRep(s, 'squat', MONDAY).projectDone).toBe(0);
    expect(s).toMatchObject({ projectsDone: 1, built: { squat: 0, plank: 0 } });
    expect(s.achievements).toContain('project-1');
  });
  it('nach der Raumstation geht es in der nächsten Runde weiter', () => {
    expect(projectAt(12)).toEqual({ id: 'tractor', round: 1 });
    for (let i = 1; i < 30; i++) expect(projectNeeds(i).squat).toBeGreaterThan(projectNeeds(i - 1).squat);
  });
});

describe('Regelmäßigkeit statt Übertraining', () => {
  it('nach dem Tagesziel sinkt der Bonus bis zum Mindestwert', () => {
    const s = newGame();
    expect(reachGoal(s, MONDAY).goalReached).toBe(true);
    expect(trainingBonus(s, MONDAY)).toBe(G.bonus.normal);
    addRep(s, 'squat', MONDAY);
    expect(trainingBonus(s, MONDAY)).toBeLessThan(G.bonus.normal);
    reachGoal(s, MONDAY);
    expect(trainingBonus(s, MONDAY)).toBeCloseTo(G.bonus.min);
  });
  it('ein Ruhetag lohnt sich, eine lange Pause kostet nichts', () => {
    const s = newGame();
    reachGoal(s, MONDAY);
    expect(isRestDay(s, MONDAY + DAY)).toBe(true);
    expect(trainingBonus(s, MONDAY + DAY)).toBe(G.bonus.restDay);
    expect(trainingBonus(s, MONDAY + 2 * DAY)).toBe(G.bonus.normal);
    expect(trainingBonus(s, MONDAY + 60 * DAY)).toBe(G.bonus.normal);
  });
  it('drei Tagesziele bringen genau einen Stern pro Woche', () => {
    const s = newGame();
    const stars = [0, 2, 4, 6].map((d) => reachGoal(s, MONDAY + d * DAY).starEarned);
    expect(stars).toEqual([false, false, true, false]);
    expect(goalsThisWeek(s, MONDAY + 7 * DAY)).toBe(0);
    expect(s.stars).toBe(1);
  });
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
    const s = newGame();
    expect(finishWorkout(s, 1000)).toMatchObject({ bonus: 500, achievements: [{ id: 'workout-1' }] });
    expect(s.energy).toBe(500);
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
    const s = newGame();
    reachGoal(s, MONDAY);
    buyUpgrade(s, 'squat');
    return s;
  };
  it('Export und Import ergeben denselben Stand', () => expect(parseSave(serialize(played()))).toEqual(played()));
  it('Speichern und Laden ergeben denselben Stand', () => {
    const store = memory();
    saveGame(store, played());
    expect(loadGame(store)).toEqual({ state: played(), broken: false });
  });
  it('bewahrt einen defekten Stand auf', () => {
    const store = memory({ 'repfactory-save': '{kaputt' });
    expect(loadGame(store)).toEqual({ state: newGame(), broken: true });
    expect(store.data.get('repfactory-save-defekt')).toBe('{kaputt');
  });
  it.each([
    ['Text', 'hallo'],
    ['fremde Datei', '{"format":"repfactory-pose"}'],
    ['negative Energie', serialize({ ...newGame(), energy: -5 })],
    ['falsche Version', serialize({ ...newGame(), version: 9 as 3 })],
    ['kaputte Stufe', serialize({ ...newGame(), levels: { ...newGame().levels, squat: 1.5 } })],
  ])('lehnt ungültigen Import ab: %s', (_name, text) => expect(() => parseSave(text)).toThrow('Ungültiger Spielstand'));

  it.each([1, 2])('übernimmt echtes Training aus Version %i', (version) => {
    const old = {
      app: 'RepFactory', version, energy: 5e9, upgrades: { crank: 30 }, days: { '2027-01-01': { squat: 30, jumpingJack: 10 } },
      records: { squat: 12 }, achievements: ['squat-set-5', 'earned-1m'], workouts: 1, lastGoalDay: null, restBoostUntil: 0,
      stars: 1, lastStarWeek: null, updatedAt: 5,
    };
    const s = parseSave(JSON.stringify(old));
    expect(s).toMatchObject({ version: 3, energy: 680, stars: 1, workouts: 1, achievements: ['squat-set-5'], projectsDone: 0 });
    expect(s.records.squat).toBe(12);
    expect(parseSave(serialize(s))).toEqual(s);
  });
  it('die Anzeige-Daten lassen sich als JSON verschicken', () => {
    const view = snapshot(played(), MONDAY);
    expect(JSON.parse(JSON.stringify(view))).toEqual(view);
  });
});

describe('Spieltempo über 16 Wochen', () => {
  /** Drei Einheiten pro Woche mit etwa gleichem Umfang, danach wird die günstigste Maschine ausgebaut. */
  const simulate = (strengthGrows: boolean) => {
    const s = newGame();
    const finished: number[] = [];
    const bought: number[] = [];
    const town: number[] = [];
    const left: number[] = [];
    const needs: number[] = [];
    const damages: number[] = [];
    for (let n = 0; n < 48; n++) {
      const t = MONDAY + (Math.floor(n / 3) * 7 + (n % 3) * 2) * DAY;
      passDays(s, t);
      needs.push(dailyNeed(s));
      damages.push(s.care.damages.length);
      refreshQuests(s, t);
      const week = strengthGrows ? Math.floor(n / 3) + 1 : 1;
      const session = [
        ['squat', 3, Math.min(15, 9 + week)],
        ['jumpingJack', 1, Math.min(30, 18 + 2 * week)],
        [week < 5 ? 'kneePushup' : 'pushup', 3, week < 5 ? 3 + week : Math.min(8, week)],
        ['plank', 1, Math.min(45, 15 + 4 * week)],
      ] as const;
      for (const [exercise, sets, size] of session)
        for (let set = 0; set < sets; set++)
          for (let i = 1; i <= size; i++) if (addRep(s, exercise, t, 1, i, Math.min(0.9, i * 0.12)).projectDone !== null) finished.push(n + 1);
      let count = 0;
      for (;;) {
        const next = snapshot(s, t).machines.filter((m) => m.affordable).sort((a, b) => a.cost - b.cost)[0];
        if (!next) break;
        buyUpgrade(s, next.id);
        count += 1;
      }
      bought.push(count);
      // Bausteine verbauen: je Block drei Häuser und ein Park, dann ausbauen.
      const lots = openBlocks(s.projectsDone).flatMap((b) => [0, 1, 2, 3].map((i) => b * 4 + i));
      for (const lot of lots) build(s, lot, lot % 4 === 3 ? 'park' : 'house');
      for (let pass = 0; pass < 2; pass++) for (const lot of lots) extend(s, lot);
      town.push(residents(s));
      left.push(bricks(s));
    }
    if (process.env.PACING) console.log('PACING', strengthGrows, 'fertig in Einheit', finished.join(','), '| Ausbau', bought.join(','), '|', JSON.stringify(s.levels), JSON.stringify(s.built), '| Bewohner', town.join(','), '| Bausteine übrig', left.join(','), '| Aufträge', s.questsDone, 'Geschenke', JSON.stringify(s.gifts), '| Strom/Tag', needs.join(','), '| Schäden vor Einheit', damages.join(','), '| repariert', s.care.repaired);
    return { finished, bought, town };
  };
  it.each([true, false])('Projekte werden stetig fertig (Kraft wächst: %s)', (grows) => {
    const { finished, bought, town } = simulate(grows);
    expect(finished[0]).toBeLessThanOrEqual(2);
    const gaps = finished.slice(1).map((n, i) => n - finished[i]!);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(9);
    expect(finished.length).toBeGreaterThanOrEqual(6);
    expect(Math.min(...bought)).toBeGreaterThanOrEqual(1);
    // Auch die Stadt wächst stetig und ist nach 16 Wochen noch lange nicht fertig.
    expect(town[5]).toBeGreaterThanOrEqual(CONFIG.game.city.ranks[1]);
    expect(Math.max(...town)).toBeLessThan(CONFIG.game.city.ranks[5] / 2);
  });
});
