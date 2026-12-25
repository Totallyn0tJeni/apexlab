// Lap physics: aero, grip, tire temperature and wear, and a speed profile
// solved with a forward and backward pass over the track.
// Grip is set per tire: each corner has its own wear and temperature, and the
// outside tires in a turn carry more load. Along the lap, grip is the load-weighted
// average of the four tires.

import {
  Setup, COMPOUND_INFO, Compound, G, RHO, AREA, BASE_MASS, MAX_POWER, MAX_THRUST, ROLLING,
  AMBIENT, WET_COOLING, HEAT_RATE, COOL_BASE, COOL_SPEED, LOAD_SCALE, CAR_PROFILE,
} from './types';
import { Track } from './track';

// Aero: more wing adds downforce (lift) and drag. Both grow with speed squared.
export function clCoef(s: Setup) {
  return CAR_PROFILE.clBase + CAR_PROFILE.clSlope * (s.frontWing + s.rearWing);
}
export function cdCoef(s: Setup) {
  return CAR_PROFILE.cdBase + CAR_PROFILE.cdSlope * (s.frontWing + s.rearWing);
}
export function downforce(s: Setup, v: number) {
  return 0.5 * RHO * clCoef(s) * AREA * v * v;
}
export function dragForce(s: Setup, v: number) {
  return 0.5 * RHO * cdCoef(s) * AREA * v * v;
}
// Share of the downforce that lands on the front axle.
export function frontShare(s: Setup) {
  return 0.3 + 0.3 * (s.frontWing / (s.frontWing + s.rearWing + 1));
}

// Brake balance: too far forward locks the front tires; too far back locks the rear.
export function brakeEfficiency(s: Setup) {
  let e = 1;
  if (s.brakeBalance > 62) e *= Math.max(0.3, 1 - 0.05 * (s.brakeBalance - 62));
  if (s.brakeBalance < 54) e *= Math.max(0.5, 1 - 0.03 * (54 - s.brakeBalance));
  return e;
}
export function frontLockRisk(s: Setup) {
  return s.brakeBalance >= 64;
}

// Load lean: positive means the left tires are on the outside of the turn.
export function leanFor(ay: number, turn: number) {
  return 0.2 * Math.min(1, Math.abs(ay) / 25) * (turn >= 0 ? 1 : -1);
}

// Share of the car's load on each corner (FL, FR, RL, RR). Front carries more than rear.
export function cornerShares(lean: number): [number, number, number, number] {
  return [(1 + lean) * 1.03, (1 - lean) * 1.03, (1 + lean) * 0.97, (1 - lean) * 0.97];
}

// Peak grip coefficient for one tire under current conditions.
export function tireGrip(compound: Compound, setup: Setup, wear: number, temp: number, wetness: number) {
  const info = COMPOUND_INFO[compound];
  const w = wetness / 100;
  const wetF = 1 - info.wetSensitivity * w;
  const over = Math.max(0, Math.abs(temp - info.center) - info.halfWidth);
  const tempF = Math.max(0.6, 1 - 0.012 * over);
  const pressF = Math.max(0.85, 1 - 0.6 * (setup.tirePressure - 1.9) ** 2);
  const susF = 1 - 0.004 * (setup.suspension - 5) ** 2;
  const wearF = 1 - 0.3 * wear * wear;
  return info.mu * wetF * tempF * pressF * susF * wearF;
}

export interface Profile {
  v: Float64Array; // speed at each track sample, m/s
  ax: Float64Array; // longitudinal acceleration, m/s^2
  ay: Float64Array; // lateral acceleration, m/s^2
  time: number; // lap time, s
  avgLoad: number;
  avgSpeed: number;
}

export interface LapSolution extends Profile {
  mu: number; // average grip over the lap
  tempEq: number; // average tire temperature, deg C
  wearPerLap: number;
}

// Per-corner state, in order FL, FR, RL, RR.
export interface CornerState {
  wear: number[]; // 0-1
  temp: number[]; // deg C
}

function buildProfile(track: Track, setup: Setup, fuel: number, muArr: Float64Array): Profile {
  const N = track.n;
  const ds = track.ds;
  const M = 2 * N; // two laps so the solution is settled before we read it
  const m = BASE_MASS + Math.max(0, fuel);
  const mg = m * G;
  const kDf = 0.5 * RHO * clCoef(setup) * AREA;
  const kDr = 0.5 * RHO * cdCoef(setup) * AREA;
  const brakeEff = brakeEfficiency(setup);
  const VCAP = 150;

  // Corner speed limit from lateral grip, with downforce adding load.
  const v = new Float64Array(M);
  for (let j = 0; j < M; j++) {
    const k = Math.abs(track.kappa[j % N]);
    const mu = muArr[j % N];
    const den = k - (mu * kDf) / m;
    v[j] = den > 1e-9 ? Math.min(VCAP, Math.sqrt((mu * G) / den)) : VCAP;
  }

  const grip = (vv: number, j: number) => {
    const mu = muArr[j % N];
    const nF = mg + kDf * vv * vv;
    const fMax = mu * nF;
    const fLat = m * vv * vv * Math.abs(track.kappa[j % N]);
    return { nF, avail: Math.sqrt(Math.max(0, fMax * fMax - fLat * fLat)) };
  };

  // Forward pass: accelerate as hard as the engine, drag, and grip allow.
  for (let j = 1; j < M; j++) {
    const vp = v[j - 1];
    const { nF, avail } = grip(vp, j - 1);
    const fDrag = kDr * vp * vp;
    const fRoll = ROLLING * nF;
    const thrust = Math.min(MAX_POWER / Math.max(vp, 5), MAX_THRUST, avail);
    const a = (thrust - fDrag - fRoll) / m;
    const vn = Math.sqrt(Math.max(0, vp * vp + 2 * a * ds));
    if (vn < v[j]) v[j] = vn;
  }

  // Backward pass: brake early enough to reach each corner limit.
  for (let j = M - 2; j >= 0; j--) {
    const vn1 = v[j + 1];
    const { nF, avail } = grip(vn1, j);
    const fDrag = kDr * vn1 * vn1;
    const fRoll = ROLLING * nF;
    const fBrake = brakeEff * avail;
    const d = (fBrake + fDrag + fRoll) / m;
    const vb = Math.sqrt(vn1 * vn1 + 2 * d * ds);
    if (vb < v[j]) v[j] = vb;
  }

  const out = new Float64Array(N);
  const ax = new Float64Array(N);
  const ay = new Float64Array(N);
  for (let i = 0; i < N; i++) out[i] = v[N + i];
  let time = 0;
  let sumLoad = 0;
  let sumV = 0;
  for (let i = 0; i < N; i++) {
    const vi = out[i];
    const vn = out[(i + 1) % N];
    const a = (vn * vn - vi * vi) / (2 * ds);
    ax[i] = a;
    ay[i] = vi * vi * Math.abs(track.kappa[i]);
    time += ds / Math.max(vi, 1);
    sumLoad += Math.min(1.2, Math.hypot(a, ay[i]) / LOAD_SCALE);
    sumV += vi;
  }
  return { v: out, ax, ay, time, avgLoad: sumLoad / N, avgSpeed: sumV / N };
}

const cache = new Map<string, LapSolution>();

function setupKey(s: Setup) {
  return `${s.frontWing},${s.rearWing},${s.suspension},${s.brakeBalance},${s.tirePressure}`;
}

// Solve one lap.
// - With no corner state (predictions and race planning), every tire shares one wear value,
//   and tire temperature settles where heating equals cooling.
// - With corner state (live driving), each tire uses its own wear and temperature.
export function solveLap(
  track: Track,
  setup: Setup,
  compound: Compound,
  wear: number,
  fuel: number,
  wetness: number,
  corners?: CornerState,
): LapSolution {
  const wearC = corners ? corners.wear : [wear, wear, wear, wear];
  const key = [
    track.id, setupKey(setup), compound, fuel.toFixed(1), wetness.toFixed(1),
    corners ? `c:${wearC.map((w) => w.toFixed(3)).join(',')}/${corners.temp.map((t) => t.toFixed(1)).join(',')}` : `w:${wear.toFixed(3)}`,
  ].join('|');
  const hit = cache.get(key);
  if (hit) return hit;

  const info = COMPOUND_INFO[compound];
  const wf = wetness / 100;
  const amb = AMBIENT - WET_COOLING * wf;
  const N = track.n;

  // First pass: a uniform grip estimate, used to find where the car is loaded.
  let tempsC: number[];
  let p1: Profile;
  if (corners) {
    tempsC = corners.temp;
    const mean = [0, 1, 2, 3].reduce((a, c) => a + tireGrip(compound, setup, wearC[c], tempsC[c], wetness), 0) / 4;
    p1 = buildProfile(track, setup, fuel, new Float64Array(N).fill(mean));
  } else {
    const mu1 = tireGrip(compound, setup, wear, info.center, wetness);
    p1 = buildProfile(track, setup, fuel, new Float64Array(N).fill(mu1));
    const cool = COOL_BASE + COOL_SPEED * p1.avgSpeed;
    const tempEq = Math.min(160, amb + (HEAT_RATE * info.heat * p1.avgLoad) / cool);
    // Each tire settles near the axle temperature, scaled by its average share of the load.
    const avgShare = [0, 0, 0, 0];
    for (let i = 0; i < N; i++) {
      const sh = cornerShares(leanFor(p1.ay[i], track.turn[i]));
      for (let c = 0; c < 4; c++) avgShare[c] += sh[c] / N;
    }
    tempsC = avgShare.map((s) => amb + (tempEq - amb) * s);
  }

  // Second pass: grip at each sample is the load-weighted average of the four tires.
  const muC = [0, 1, 2, 3].map((c) => tireGrip(compound, setup, wearC[c], tempsC[c], wetness));
  const muArr = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const sh = cornerShares(leanFor(p1.ay[i], track.turn[i]));
    let num = 0;
    let den = 0;
    for (let c = 0; c < 4; c++) {
      num += sh[c] * muC[c];
      den += sh[c];
    }
    muArr[i] = num / den;
  }
  const p2 = buildProfile(track, setup, fuel, muArr);
  const sol: LapSolution = {
    ...p2,
    mu: muC.reduce((a, b) => a + b, 0) / 4,
    tempEq: tempsC.reduce((a, b) => a + b, 0) / 4,
    wearPerLap: info.wear * (0.6 + 0.6 * p2.avgLoad),
  };
  if (cache.size > 20000) cache.clear();
  cache.set(key, sol);
  return sol;
}

// Top speed: where engine thrust equals drag plus rolling resistance.
export function topSpeed(setup: Setup, fuel: number) {
  const m = BASE_MASS + fuel;
  const mg = m * G;
  const kDf = 0.5 * RHO * clCoef(setup) * AREA;
  const kDr = 0.5 * RHO * cdCoef(setup) * AREA;
  const f = (v: number) =>
    Math.min(MAX_POWER / v, MAX_THRUST) - kDr * v * v - ROLLING * (mg + kDf * v * v);
  if (f(150) > 0) return 150;
  let lo = 20;
  let hi = 150;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
