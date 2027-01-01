import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { RIDES, RideRun, finishRide, rideGoal, rideOpen } from '../src/game/ride';
import { parseSave, serialize } from '../src/game/save';
import { RIDE_IDS, newGame } from '../src/game/state';
import { RIDE_TEXT } from '../src/ui/texts';
import { rideAt } from '../src/ui/city/fleet';

const R = CONFIG.game.rides;
const DAY = 24 * 3_600_000;
const NOW = new Date(2027, 0, 4, 18).getTime();

describe('Stadtfahrten', () => {
  it('kommen mit ihrem Fahrzeug', () => {
    const open = (projectsDone: number) => RIDE_IDS.filter((id) => rideOpen({ projectsDone }, id));
    expect(open(0)).toEqual([]);
    expect(open(1)).toEqual(['tractor']);
    expect(open(2)).toEqual(['tractor', 'train']);
    expect(open(4)).toEqual(['tractor', 'train', 'ship']);
    expect(open(6)).toEqual([...RIDE_IDS]);
  });

  it('die Länge folgt dem Rekord und bleibt in den Grenzen', () => {
    const s = { ...newGame(), kneePushups: false };
    for (const id of RIDE_IDS) {
      const [min, max] = R.goal[RIDES[id].exercise];
      s.records[RIDES[id].exercise] = 0;
      expect(rideGoal(s, id)).toBe(min);
      s.records[RIDES[id].exercise] = 1000;
      expect(rideGoal(s, id)).toBe(max);
    }
    s.records.squat = 20;
    expect(rideGoal(s, 'tractor')).toBe(30);
    s.kneePushups = true;
    s.records.kneePushup = 8;
    expect(rideGoal(s, 'rocket')).toBe(12);
  });

  it('nur die passende Übung bewegt das Fahrzeug, Knie-Liegestütze zählen mit', () => {
    const run = new RideRun('rocket', 'pushup', 4);
    expect(run.add('squat', 1, 1)).toBeNull();
    expect(run.progress).toBe(0);
    expect(run.add('kneePushup', 1, 0)).toBe(0);
    expect(run.progress).toBe(0.25);
  });

  it('meldet jeden Haltepunkt genau einmal und endet am Ziel', () => {
    const run = new RideRun('tractor', 'squat', 12);
    const stops = Array.from({ length: 15 }, () => run.add('squat', 1, 0)).filter((n) => n !== null);
    expect(stops).toEqual([0, 1, 2, 3]);
    expect(run.finished).toBe(true);
    expect(run.left).toBe(0);
  });

  it('Schwung spart Wiederholungen', () => {
    const count = (tempo: number) => {
      const run = new RideRun('train', 'jumpingJack', 30);
      let n = 0;
      while (!run.finished) { run.add('jumpingJack', 1, tempo); n++; }
      return n;
    };
    expect(count(0)).toBe(30);
    expect(count(1)).toBe(20);
  });

  it('Bausteine gibt es nur für die erste Fahrt am Tag', () => {
    const s = { ...newGame(), projectsDone: 6 };
    const first = finishRide(s, 'train', NOW);
    expect(first.bricks).toBe(R.bricks);
    expect(first.achievements.map((a) => a.id)).toContain('ride-1');
    expect(finishRide(s, 'ship', NOW + 3_600_000).bricks).toBe(0);
    expect(finishRide(s, 'ship', NOW + DAY).bricks).toBe(R.bricks);
    expect(s.rides.done).toEqual({ tractor: 0, train: 1, ship: 2, rocket: 0 });
    expect(s.questBricks).toBe(2 * R.bricks);
  });

  it('stehen im Spielstand, alte Stände laden ohne sie', () => {
    const s = newGame();
    finishRide(s, 'tractor', NOW);
    const text = serialize(s);
    expect(parseSave(text).rides).toEqual(s.rides);
    const old = JSON.parse(text) as Record<string, unknown>;
    delete old.rides;
    expect(parseSave(JSON.stringify(old)).rides).toEqual(newGame().rides);
    for (const rides of [3, { done: { train: -1 }, lastDay: null }, { done: {}, lastDay: 'gestern' }])
      expect(() => parseSave(JSON.stringify({ ...old, rides }))).toThrow();
  });

  it('jeder Haltepunkt hat einen Namen, und die Kamera springt nie', () => {
    for (const id of RIDE_IDS) {
      expect(RIDE_TEXT[id].stops).toHaveLength(R.stops);
      for (let at = 0; at < 1; at += 0.002) {
        const [a, b] = [rideAt(id, at), rideAt(id, at + 0.002)];
        expect(Math.hypot(a.x - b.x, a.y - b.y), `${id} bei ${at.toFixed(3)}`).toBeLessThan(2.5);
      }
    }
  });
});
