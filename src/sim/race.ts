// Race strategy: lap-by-lap simulation with pit stops, weather, and a plan optimizer.

import { Setup, Compound, COMPOUNDS, FUEL_BURN, PIT_LOSS, COLD_PENALTY } from './types';
import { solveLap } from './physics';
import { getTrack } from './track';

export interface Stop {
  lap: number; // the car pits at the end of this lap
  compound: Compound; // tires fitted for the next stint
}

export interface Plan {
  id: string;
  name: string;
  start: Compound;
  stops: Stop[];
}

export interface Weather {
  rain: boolean;
  rainStart: number; // lap when rain begins
  rainLevel: number; // track wetness percent at full rain
}

export function wetnessAt(weather: Weather, lap: number) {
  if (!weather.rain || lap < weather.rainStart) return 0;
  const ramp = Math.min(1, (lap - weather.rainStart + 1) / 3);
  return weather.rainLevel * ramp;
}

// What the car was like at the start of each lap, for the race replay.
export interface LapRecord {
  lap: number;
  time: number; // seconds, including any cold-tire penalty and pit loss
  compound: Compound; // tires fitted during this lap
  wear: number; // 0 to 1, at the start of the lap
  fuel: number; // kg, at the start of the lap
  wetness: number; // track wetness percent during the lap
  pitted: boolean; // the car pits at the end of this lap
}

export interface RaceResult {
  total: number;
  lapTimes: number[];
  cumulative: number[];
  records: LapRecord[];
}

export function simulateRace(plan: Plan, laps: number, weather: Weather, setup: Setup): RaceResult {
  const track = getTrack();
  const startFuel = FUEL_BURN * laps + 2;
  const stops = new Map<number, Compound>();
  for (const s of plan.stops) {
    if (s.lap >= 1 && s.lap < laps) stops.set(s.lap, s.compound);
  }
  let compound: Compound = plan.start;
  let wear = 0;
  let age = 0;
  let cum = 0;
  const lapTimes: number[] = [];
  const cumulative: number[] = [];
  const records: LapRecord[] = [];
  for (let lap = 1; lap <= laps; lap++) {
    const wet = wetnessAt(weather, lap);
    const fuel = startFuel - FUEL_BURN * (lap - 1);
    const sol = solveLap(track, setup, compound, wear, fuel, wet);
    let t = sol.time + (age === 0 ? COLD_PENALTY : 0);
    const pit = stops.get(lap);
    if (pit !== undefined) t += PIT_LOSS;
    lapTimes.push(t);
    cum += t;
    cumulative.push(cum);
    records.push({ lap, time: t, compound, wear, fuel, wetness: wet, pitted: pit !== undefined });
    if (pit !== undefined) {
      compound = pit;
      wear = 0;
      age = 0;
    } else {
      wear = Math.min(1, wear + sol.wearPerLap);
      age++;
    }
  }
  return { total: cum, lapTimes, cumulative, records };
}

// Search one-stop and two-stop plans and return the fastest of each.
export function optimizePlans(laps: number, setup: Setup, weather: Weather) {
  const dry: Compound[] = ['soft', 'medium', 'hard'];
  const compounds: Compound[] = weather.rain ? COMPOUNDS : dry;
  const minGap = 5;
  const lo = 5;
  const hi = laps - 5;
  let oneStop: Plan | null = null;
  let oneTime = Infinity;
  let twoStop: Plan | null = null;
  let twoTime = Infinity;

  // Dry races must use two different dry compounds.
  const legal = (compoundsUsed: Compound[]) =>
    weather.rain || new Set(compoundsUsed).size >= 2;

  for (const start of compounds) {
    for (const c1 of compounds) {
      if (!legal([start, c1])) continue;
      for (let p1 = lo; p1 <= hi; p1++) {
        const plan: Plan = { id: 'x', name: '', start, stops: [{ lap: p1, compound: c1 }] };
        const t = simulateRace(plan, laps, weather, setup).total;
        if (t < oneTime) {
          oneTime = t;
          oneStop = plan;
        }
      }
    }
  }
  for (const start of compounds) {
    for (const c1 of compounds) {
      for (const c2 of compounds) {
        if (!legal([start, c1, c2])) continue;
        for (let p1 = lo; p1 <= hi; p1++) {
          for (let p2 = p1 + minGap; p2 <= hi; p2++) {
            const plan: Plan = {
              id: 'x',
              name: '',
              start,
              stops: [
                { lap: p1, compound: c1 },
                { lap: p2, compound: c2 },
              ],
            };
            const t = simulateRace(plan, laps, weather, setup).total;
            if (t < twoTime) {
              twoTime = t;
              twoStop = plan;
            }
          }
        }
      }
    }
  }
  return { oneStop: oneStop!, twoStop: twoStop! };
}
