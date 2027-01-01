import { describe, expect, it } from 'vitest';
import { lotAt, openBlocks } from '../src/game/city';
import { PROJECT_IDS } from '../src/game/state';
import { fleetOf, planeAt } from '../src/ui/city/fleet';
import { Traffic } from '../src/ui/city/traffic';

/** Wiederholbarer Zufall. */
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

describe('Verkehr', () => {
  it('Autos bleiben auf den Straßen der erschlossenen Blöcke', () => {
    const traffic = new Traffic(seeded(7));
    traffic.update(openBlocks(0), 12, 20);
    for (let i = 0; i < 3000; i++) {
      traffic.step(1 / 30);
      for (const m of traffic.movers) {
        expect(lotAt(m.x, m.y)).toBeNull();
        expect(m.x).toBeGreaterThanOrEqual(3);
        expect(m.x).toBeLessThanOrEqual(10);
      }
    }
  });
  it('die Anzahl folgt der Stadt, auch wenn das Straßennetz wächst oder schrumpft', () => {
    const traffic = new Traffic(seeded(3));
    traffic.update(openBlocks(3), 10, 5);
    traffic.update(openBlocks(0), 4, 2);
    expect(traffic.movers.filter((m) => m.kind === 'car')).toHaveLength(4);
    expect(traffic.movers.filter((m) => m.kind === 'person')).toHaveLength(2);
    expect(() => traffic.step(5)).not.toThrow();
  });
});

describe('Fahrzeuge', () => {
  it('jedes fertige Projekt fährt in der Stadt', () => {
    expect(fleetOf(0)).toEqual(Object.fromEntries(PROJECT_IDS.map((id) => [id, 0])));
    expect(fleetOf(2)).toMatchObject({ tractor: 1, locomotive: 1, crane: 0 });
    expect(fleetOf(7)).toMatchObject({ tractor: 1, rocket: 1, fireTruck: 1, bus: 0 });
    expect(fleetOf(13)).toMatchObject({ tractor: 2, locomotive: 1, station: 1 });
  });
  it('das Flugzeug springt im sichtbaren Bereich nicht', () => {
    for (let t = 0; t < 33.9; t += 0.03) {
      const [a, b] = [planeAt(t, 0), planeAt(t + 0.03, 0)];
      if (Math.abs(a.x) < 30) expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(0.5);
    }
  });
});
