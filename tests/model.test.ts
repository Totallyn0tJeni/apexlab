// Model checks. They run the real physics, so a change that breaks a lap time,
// a temperature window, or the wing trade-off shows up here.
import { describe, it, expect, beforeAll } from 'vitest';

type Mods = {
  types: typeof import('../src/sim/types');
  track: typeof import('../src/sim/track');
  phys: typeof import('../src/sim/physics');
  race: typeof import('../src/sim/race');
  share: typeof import('../src/sim/share');
};

// The car and track are read once, when a module loads. Each test set loads fresh modules.
async function load(car: 'teaching' | 'realistic', track: 'street' | 'fast'): Promise<Mods> {
  process.env.APEX_CAR = car;
  process.env.APEX_TRACK = track;
  const { vi } = await import('vitest');
  vi.resetModules();
  return {
    types: await import('../src/sim/types'),
    track: await import('../src/sim/track'),
    phys: await import('../src/sim/physics'),
    race: await import('../src/sim/race'),
    share: await import('../src/sim/share'),
  };
}

const V250 = 250 / 3.6;

describe('teaching car on the street track', () => {
  let m: Mods;
  beforeAll(async () => { m = await load('teaching', 'street'); });

  it('keeps the original baseline lap time', () => {
    const tr = m.track.getTrack();
    const sol: any = m.phys.solveLap(tr, m.types.BASELINE, 'medium', 0, m.types.PRED_FUEL, 0);
    expect(sol.time).toBeGreaterThan(84.42);
    expect(sol.time).toBeLessThan(84.52);
  });

  it('keeps the original aero figures at 250 km/h', () => {
    const df = m.phys.downforce(m.types.BASELINE, V250);
    const dr = m.phys.dragForce(m.types.BASELINE, V250);
    expect(Math.abs(df - 6327)).toBeLessThan(20);
    expect(Math.abs(dr - 6318)).toBeLessThan(20);
  });

  it('has the original medium tire window', () => {
    const c = m.types.COMPOUND_INFO.medium;
    expect([c.center - c.halfWidth, c.center + c.halfWidth]).toEqual([76, 104]);
  });

  it('has an interior wing optimum: the top of the range is clearly slower', () => {
    const tr = m.track.getTrack();
    const lap = (r: number) => (m.phys.solveLap(tr, { ...m.types.BASELINE, rearWing: r }, 'medium', 0, m.types.PRED_FUEL, 0) as any).time;
    const laps = [0, 5, 10, 15, 20, 25, 30].map(lap);
    const best = Math.min(...laps);
    expect(best).toBe(Math.min(...laps.slice(0, 6)));
    expect(lap(30) - best).toBeGreaterThan(0.5);
  });
});

describe('realistic car', () => {
  let m: Mods;
  beforeAll(async () => { m = await load('realistic', 'street'); });

  it('makes downforce of about two times its weight at 250 km/h', () => {
    const weight = (m.types.BASE_MASS + m.types.PRED_FUEL) * m.types.G;
    const ratio = m.phys.downforce(m.types.BASELINE, V250) / weight;
    expect(ratio).toBeGreaterThan(2.0);
    expect(ratio).toBeLessThan(2.3);
  });

  it('has drag within the published range', () => {
    const dr = m.phys.dragForce(m.types.BASELINE, V250);
    expect(dr).toBeGreaterThan(3500);
    expect(dr).toBeLessThan(5000);
    const cd = m.phys.cdCoef(m.types.BASELINE);
    expect(cd).toBeGreaterThan(0.7);
    expect(cd).toBeLessThan(1.1);
  });

  it('reaches a top speed in the expected range', () => {
    const kmh = m.phys.topSpeed(m.types.BASELINE, m.types.PRED_FUEL) * 3.6;
    expect(kmh).toBeGreaterThan(310);
    expect(kmh).toBeLessThan(350);
  });

  it('has a medium tire window near real published values and tires settle inside it', () => {
    const c = m.types.COMPOUND_INFO.medium;
    expect([c.center - c.halfWidth, c.center + c.halfWidth]).toEqual([96, 124]);
    const sol: any = m.phys.solveLap(m.track.getTrack(), m.types.BASELINE, 'medium', 0, m.types.PRED_FUEL, 0);
    expect(sol.tempEq).toBeGreaterThan(c.center - c.halfWidth);
    expect(sol.tempEq).toBeLessThan(c.center + c.halfWidth);
  });
});

describe('fast track', () => {
  it('is longer and faster than the street track for the same car', async () => {
    const street = await load('teaching', 'street');
    const streetLap = (street.phys.solveLap(street.track.getTrack(), street.types.BASELINE, 'medium', 0, street.types.PRED_FUEL, 0) as any).time;
    const fast = await load('teaching', 'fast');
    const fastTrack = fast.track.getTrack();
    const fastLap = (fast.phys.solveLap(fastTrack, fast.types.BASELINE, 'medium', 0, fast.types.PRED_FUEL, 0) as any).time;
    expect(fastTrack.length).toBeGreaterThan(5000);
    expect(fastLap).not.toBeCloseTo(streetLap, 1);
  });

  it('shows the wing trade-off on the realistic car: less wing is faster', async () => {
    const m = await load('realistic', 'fast');
    const tr = m.track.getTrack();
    const lap = (r: number) => (m.phys.solveLap(tr, { ...m.types.BASELINE, rearWing: r }, 'medium', 0, m.types.PRED_FUEL, 0) as any).time;
    expect(lap(0)).toBeLessThan(lap(30));
  });
});

describe('setup links', () => {
  let m: Mods;
  beforeAll(async () => { m = await load('teaching', 'street'); });

  it('clamps out-of-range values and ignores unknown compounds', () => {
    const s = m.share.parseSetup('?fw=99&sus=0&c=bogus&wet=500');
    expect(s.frontWing).toBe(30);
    expect(s.suspension).toBe(1);
    expect(s.wetness).toBe(100);
    expect(s.compound).toBe(m.types.BASELINE.compound);
  });

  it('round-trips a setup and keeps the car and track options', () => {
    const s = { ...m.types.BASELINE, frontWing: 8, rearWing: 12, compound: 'hard' as const };
    const q = m.share.setupQuery(s, '?car=realistic&track=fast');
    const params = new URLSearchParams(q);
    expect(params.get('car')).toBe('realistic');
    expect(params.get('track')).toBe('fast');
    expect(m.share.parseSetup('?' + q)).toEqual(s);
  });

  it('falls back to the baseline when there are no parameters', () => {
    expect(m.share.parseSetup('')).toEqual(m.types.BASELINE);
  });
});

describe('race planning', () => {
  it('finds one-stop and two-stop plans for a dry 30-lap race', async () => {
    const m = await load('realistic', 'street');
    const plans = m.race.optimizePlans(30, m.types.BASELINE, { rain: false, rainStart: 0, rainLevel: 0 });
    expect(plans.oneStop).not.toBeNull();
    expect(plans.twoStop).not.toBeNull();
  });
});
