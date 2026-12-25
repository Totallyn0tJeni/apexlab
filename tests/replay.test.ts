import { describe, it, expect } from 'vitest';
import { simulateRace } from '../src/sim/race';
import { BASELINE } from '../src/sim/types';

const dry = { rain: false, rainStart: 0, rainLevel: 0 } as const;

describe('race replay records', () => {
  const plan = { id: 'one', name: 'One stop', start: 'soft', stops: [{ lap: 10, compound: 'hard' }] } as const;
  const r = simulateRace(plan as any, 20, dry as any, BASELINE);

  it('has one record per lap that agrees with the lap times', () => {
    expect(r.records).toHaveLength(20);
    r.records.forEach((rec, i) => expect(rec.time).toBeCloseTo(r.lapTimes[i], 6));
  });

  it('marks the pit lap and switches compound after it', () => {
    expect(r.records[9].pitted).toBe(true);
    expect(r.records.filter((x) => x.pitted)).toHaveLength(1);
    expect(r.records[9].compound).toBe('soft');
    expect(r.records[10].compound).toBe('hard');
  });

  it('wear rises and fuel falls over the race, and the new tires start fresh', () => {
    expect(r.records[1].wear).toBeGreaterThan(r.records[0].wear);
    expect(r.records[19].fuel).toBeLessThan(r.records[0].fuel);
    expect(r.records[10].wear).toBeLessThan(r.records[9].wear);
  });
});
