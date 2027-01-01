import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { SquatCounter } from '../src/counter/squat';
import { ExerciseTracker } from '../src/counter/tracker';
import { bricksEarned } from '../src/game/city';
import { addRep, isRestDay, snapshot } from '../src/game/game';
import { goalOn, pointsOf, pointsOn } from '../src/game/points';
import { parseSave, serialize } from '../src/game/save';
import { newGame, noCounts } from '../src/game/state';
import type { GameState } from '../src/game/state';
import { statsBuckets } from '../src/game/stats';
import { dailyWorkout, planWeek, weekView, workoutMinutes } from '../src/game/week';
import { dayKey } from '../src/game/calendar';
import { readRecording } from '../src/pose/recording';
import { goalText, todayText } from '../src/ui/week';
import { bodyFrame, seeded, squatAngle } from './helpers/synthetic';

const G = CONFIG.game;
const P = G.plan;
/** Montag, 4. Januar 2027, 18 Uhr Ortszeit. Gerechnet wird über Kalendertage, damit die Zeitumstellung nicht stört. */
const at = (day: number): number => new Date(2027, 0, 4 + day, 18).getTime();
const strong = (): GameState => {
  const s = newGame();
  s.records.squat = G.deep.unlock;
  return s;
};
/** Schafft genau das Tagesziel. */
const train = (s: GameState, day: number): void => {
  planWeek(s, at(day));
  for (let i = 0; i < goalOn(s, dayKey(at(day))) / 2; i++) addRep(s, 'squat', at(day));
};
const fullWeek = (s: GameState, week: number): void => [0, 2, 4].forEach((d) => train(s, week * 7 + d));

describe('Tiefe messen', () => {
  const deepReps = (angle: number, turn: number): { deep: number; half: number } => {
    const counter = new SquatCounter();
    const random = seeded(3);
    const result = { deep: 0, half: 0 };
    for (let i = 0; i <= 25.5 * 30; i++) {
      const s = i / 30;
      const a = s < 25 ? squatAngle(s / 2.5, angle) : 172;
      const event = counter.update(bodyFrame(s * 1000, { left: a, right: a }, { turn, noise: 0.01, random }));
      if (event?.type === 'rep') result[event.deep ? 'deep' : 'half'] += 1;
    }
    return result;
  };
  it.each([0, 45, 90])('tief und halbtief werden bei %i° Drehung unterschieden', (turn) => {
    expect(deepReps(80, turn)).toEqual({ deep: 10, half: 0 });
    expect(deepReps(100, turn)).toEqual({ deep: 0, half: 10 });
  });

  it.each([1, 2, 3])('echte tiefe Kniebeugen gelten als tief, auch nur mit jedem %i. Bild', (every) => {
    const recording = JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/squat.json.gz', import.meta.url))).toString());
    const tracker = new ExerciseTracker();
    tracker.calibration.done = true;
    const sets: number[] = [];
    readRecording(recording).forEach((frame, i) => {
      const event = i % every === 0 ? tracker.update(frame) : null;
      if (event?.type === 'rep') sets.push(event.deepSet);
    });
    expect(sets).toEqual(Array.from({ length: recording.expectedReps }, (_, i) => i + 1));
  });

  it('die Anzeige ist genau dann voll, wenn die Kniebeuge tief ist', () => {
    const counter = new SquatCounter();
    let seen = 0;
    for (let i = 0; i <= 75; i++) {
      const a = squatAngle(i / 75, 80);
      counter.update(bodyFrame((i * 1000) / 30, { left: a, right: a }, {}));
      const { now, reached } = counter.depth;
      if (now >= 1) expect(reached).toBe(true);
      if (reached) seen += 1;
    }
    expect(seen).toBeGreaterThan(0);
    expect(counter.depth.reached).toBe(false);
  });
});

describe('Tiefe Kniebeugen belohnen', () => {
  it('zählen erst nach der Freischaltung mehr', () => {
    const s = newGame();
    for (let i = 1; i < G.deep.unlock; i++) expect(addRep(s, 'squat', at(0), 1, i, 0, null, i)).toMatchObject({ deep: false, deepOpened: false });
    expect(addRep(s, 'squat', at(0), 1, G.deep.unlock, 0, null, G.deep.unlock)).toMatchObject({ deep: false, deepOpened: true });
    expect(s.deep).toEqual({});
    expect(addRep(s, 'squat', at(0), 1, G.deep.unlock + 1, 0, null, 1)).toMatchObject({ deep: true, deepOpened: false });
    expect(pointsOn(s, dayKey(at(0)))).toBe((G.deep.unlock + 1) * 2 + 1);
  });

  it('bringen anderthalbmal so viel Teile, Energie, Strom und Ladung', () => {
    const [half, deep] = [strong(), strong()];
    for (const s of [half, deep]) {
      s.projectsDone = 1;
      for (let lot = 24; lot < 32; lot++) s.city[lot] = { type: 'house', level: 3 };
      s.care.power = 0;
    }
    const a = addRep(half, 'squat', at(0), 1, 1);
    const b = addRep(deep, 'squat', at(0), 1, 1, 0, null, 1);
    expect(b.parts / a.parts).toBeCloseTo(G.deep.factor);
    expect(b.energy / a.energy).toBeCloseTo(G.deep.factor);
    expect(half.care.power).toBeGreaterThan(0);
    expect(deep.care.power / half.care.power).toBeCloseTo(G.deep.factor);
    expect(pointsOf({ ...noCounts(), squat: 1 }, 1)).toBe(3);
  });

  it('nur Kniebeugen können tief sein', () => {
    const s = strong();
    expect(addRep(s, 'pushup', at(0), 1, 1, 0, null, 1).deep).toBe(false);
    expect(s.deep).toEqual({});
  });

  it('stehen in Rekord, Erfolgen und Statistik', () => {
    const s = strong();
    let names: string[] = [];
    for (let i = 1; i <= 6; i++) names = names.concat(addRep(s, 'squat', at(0), 1, i, 0, null, i).achievements.map((a) => a.id));
    addRep(s, 'squat', at(0), 1, 7);
    expect(s.deepRecord).toBe(6);
    expect(names).toContain('deep-set-5');
    expect(statsBuckets(s, 'weeks', at(0)).at(-1)).toMatchObject({ deep: 6, bestDeep: 6, points: 20, goal: 100 });
  });
});

describe('Wochenplan', () => {
  it('steigt nach vollen Wochen gleichmäßig und nur bis zur Grenze', () => {
    const s = newGame();
    const goals: number[] = [];
    for (let week = 0; week < 20; week++) {
      fullWeek(s, week);
      goals.push(goalOn(s, dayKey(at(week * 7))));
    }
    expect(goals.slice(0, 4)).toEqual([100, 105, 110, 115]);
    expect(goals.at(-1)).toBe(P.max);
  });

  it('bleibt nach einer halben Woche gleich und sinkt nach einer leeren', () => {
    const s = newGame();
    fullWeek(s, 0);
    train(s, 7);
    planWeek(s, at(14));
    expect(goalOn(s, dayKey(at(14)))).toBe(105);
    planWeek(s, at(21));
    expect(goalOn(s, dayKey(at(21)))).toBe(95);
  });

  it('sinkt für jede ausgelassene Woche, aber nie unter die Grenze', () => {
    const s = newGame();
    fullWeek(s, 0);
    const later = structuredClone(s);
    planWeek(s, at(21));
    expect(goalOn(s, dayKey(at(21)))).toBe(85);
    planWeek(later, at(7 * 52));
    expect(goalOn(later, dayKey(at(7 * 52)))).toBe(P.min);
  });

  it('bestraft eine angebrochene erste Woche nicht', () => {
    const s = newGame();
    planWeek(s, at(6));
    planWeek(s, at(7));
    expect(goalOn(s, dayKey(at(7)))).toBe(100);
  });

  it('ändert nie etwas an vergangenen Tagen', () => {
    const s = newGame();
    for (let week = 0; week < 5; week++) fullWeek(s, week);
    const before = { bricks: bricksEarned(s), goals: statsBuckets(s, 'all', at(34)).map((b) => b.goals) };
    planWeek(s, at(35));
    planWeek(s, at(70));
    expect(bricksEarned(s)).toBe(before.bricks);
    expect(statsBuckets(s, 'all', at(34)).map((b) => b.goals)).toEqual(before.goals);
    expect(planWeek(s, at(70))).toBe(false);
  });

  it('verteilt die Tage mit Ruhetagen dazwischen', () => {
    const s = newGame();
    const states = (day: number): string => { planWeek(s, at(day)); return weekView(s, at(day)).days.map((d) => d.state[0] + (d.today ? '*' : '')).join(' '); };
    expect(states(0)).toBe('p* r p r p r r');
    expect(states(1)).toBe('r p* r p r p r');
    train(s, 1);
    expect(states(1)).toBe('r d* r p r p r');
    expect(states(2)).toBe('r d r* p r p r');
    train(s, 3);
    train(s, 5);
    expect(states(5)).toBe('r d r d r d* r');
    // Der Sonntag wirkt in die nächste Woche hinein.
    train(s, 13);
    expect(states(14)).toBe('r* p r p r p r');
  });

  it('sagt, was heute dran ist und warum sich das Ziel ändert', () => {
    const s = newGame();
    const view = (day: number) => { planWeek(s, at(day)); return weekView(s, at(day)); };
    expect(todayText(view(0), false)).toBe('Heute ist ein Trainingstag. Nächstes Training: Mittwoch.');
    expect(goalText(view(0))).toContain('100 Punkte');
    train(s, 0);
    expect(todayText(view(0), false)).toBe('Heute geschafft! Nächstes Training: Mittwoch.');
    expect(todayText(view(1), true)).toBe('Heute ist Ruhetag. Nächstes Training: morgen.');
    train(s, 2);
    train(s, 4);
    expect(todayText(view(5), true)).toContain('Die Woche ist geschafft');
    expect(goalText(view(7))).toContain('105 Punkte, 5 mehr');
    expect(goalText(view(28))).toContain('weniger als zuletzt');
  });
});

describe('Training des Tages', () => {
  const levels = { neu: {}, mittel: { squat: 15, jumpingJack: 30, kneePushup: 8, pushup: 5, plank: 30 }, stark: { squat: 40, jumpingJack: 80, kneePushup: 25, pushup: 20, plank: 120 } };
  it.each(Object.keys(levels) as Array<keyof typeof levels>)('reicht bis zum Ziel und bleibt kurz: %s', (level) => {
    for (const goal of level === 'stark' ? [100, 140, 180] : level === 'mittel' ? [70, 100, 140] : [70, 100])
      for (const done of [0, 1, 2]) for (const knees of [true, false]) for (const head of [0, 37, goal - 3]) {
        const s = newGame();
        Object.assign(s.records, levels[level]);
        s.kneePushups = knees;
        const day = done * 2;
        s.goals['2027-01-04'] = goal;
        for (let d = 0; d < done; d++) s.days[dayKey(at(d * 2))] = { ...noCounts(), jumpingJack: goal };
        if (head) s.days[dayKey(at(day))] = { ...noCounts(), jumpingJack: head };
        const { plan, steps } = dailyWorkout(s, at(day))!;
        const points = steps.reduce((sum, step) => sum + step.amount * G.exercises[step.exercise].points, 0);
        expect(head + points).toBeGreaterThanOrEqual(goal);
        expect(head + points).toBeLessThanOrEqual(goal + 30);
        expect(steps.length % plan.rounds).toBe(0);
        if (process.env.PLAN && head === 0) console.log(level, goal, plan.name, plan.rounds, steps.slice(0, steps.length / plan.rounds).map((x) => `${x.amount} ${x.exercise}`).join(', '), `${points} P, ${workoutMinutes(steps)} min`);
        expect(workoutMinutes(steps)).toBeLessThanOrEqual(15);
      }
  });

  it('entfällt am Ruhetag und nach dem Tagesziel', () => {
    const s = newGame();
    train(s, 0);
    expect(dailyWorkout(s, at(0))).toBeNull();
    expect(isRestDay(s, at(1))).toBe(true);
    expect(dailyWorkout(s, at(1))).toBeNull();
    expect(dailyWorkout(s, at(2))).not.toBeNull();
  });
});

describe('Spielstand', () => {
  it('alte Spielstände laufen unverändert weiter', () => {
    const s = strong();
    train(s, 0);
    train(s, 2);
    const raw = JSON.parse(serialize(s));
    for (const key of ['deep', 'deepRecord', 'goals']) delete raw[key];
    for (const entry of Object.values(raw.log) as Array<Record<string, unknown>>) delete entry['deep'];
    const old = parseSave(JSON.stringify(raw));
    expect(old).toMatchObject({ deep: {}, deepRecord: 0, goals: {} });
    expect(bricksEarned(old)).toBe(bricksEarned(s));
    expect(snapshot(old, at(2)).dailyGoal).toBe(100);
  });

  it('übersteht Speichern und Laden und lehnt Unsinn ab', () => {
    const s = strong();
    for (let i = 1; i <= 5; i++) addRep(s, 'squat', at(0), 1, i, 0, null, i);
    expect(parseSave(serialize(s))).toEqual(s);
    const broken = (change: (raw: Record<string, Record<string, number>>) => void) => () => {
      const raw = JSON.parse(serialize(s));
      change(raw);
      return parseSave(JSON.stringify(raw));
    };
    expect(broken((raw) => { raw['deep']!['2027-01-04'] = 6; })).toThrow();
    expect(broken((raw) => { raw['goals']!['2027-01-04'] = 5000; })).toThrow();
    expect(broken((raw) => { raw['goals']!['gestern'] = 100; })).toThrow();
  });
});
