// The live driving loop. It runs outside React: a requestAnimationFrame loop
// advances the car along the speed profile and updates each tire's wear and temperature.
// React reads snapshots about 10 times per second.

import { getTrack, Track } from './track';
import { solveLap, LapSolution } from './physics';
import {
  Setup, BASELINE, COMPOUND_INFO, AMBIENT, WET_COOLING, HEAT_RATE, COOL_BASE, COOL_SPEED,
  FUEL_BURN, PRED_FUEL, GEAR_TOP, LOAD_SCALE, G,
} from './types';

export interface Sample {
  t: number;
  speed: number; // km/h
  throttle: number; // percent
  brake: number; // percent
  tFront: number;
  tRear: number;
}

export interface LogRow {
  t: number;
  lap: number;
  distance: number; // m into the current lap
  speedKmh: number;
  gear: number;
  rpm: number;
  throttle: number; // 0-1
  brake: number; // 0-1
  longG: number;
  latG: number;
  tFL: number;
  tFR: number;
  tRL: number;
  tRR: number;
  wearFL: number;
  wearFR: number;
  wearRL: number;
  wearRR: number;
  fuelKg: number;
}

// Corner order everywhere: front left, front right, rear left, rear right.
export const CORNERS = ['FL', 'FR', 'RL', 'RR'] as const;

export interface LiveState {
  running: boolean;
  paused: boolean;
  speedMult: number;
  setup: Setup;
  profile: LapSolution | null;
  t: number;
  s: number;
  lap: number;
  lapStart: number;
  sector: number;
  sectorStart: number;
  sectorTimes: (number | null)[];
  lastSectors: (number | null)[];
  lastLap: number | null;
  bestLap: number | null;
  lapTimes: number[];
  speed: number; // m/s
  ax: number;
  ay: number;
  gear: number;
  rpm: number;
  throttle: number;
  brake: number;
  tCorner: number[]; // per corner, deg C
  wearCorner: number[]; // per corner, 0-1
  tFront: number; // average of front corners
  tRear: number; // average of rear corners
  wear: number; // average of all corners
  fuel: number; // kg
  x: number; // scene units
  z: number;
  heading: number;
  history: Sample[];
  lastSample: number;
  log: LogRow[];
  lastLog: number;
}

const SCENE_SCALE = 25; // meters per scene unit

function initialState(setup: Setup, speedMult: number): LiveState {
  return {
    running: true,
    paused: false,
    speedMult,
    setup: { ...setup },
    profile: null,
    t: 0,
    s: 0,
    lap: 1,
    lapStart: 0,
    sector: 0,
    sectorStart: 0,
    sectorTimes: [null, null, null],
    lastSectors: [null, null, null],
    lastLap: null,
    bestLap: null,
    lapTimes: [],
    speed: 0,
    ax: 0,
    ay: 0,
    gear: 1,
    rpm: 4000,
    throttle: 0,
    brake: 0,
    tCorner: [80, 80, 80, 80],
    wearCorner: [0, 0, 0, 0],
    tFront: 80,
    tRear: 80,
    wear: 0,
    fuel: PRED_FUEL,
    x: 0,
    z: 0,
    heading: 0,
    history: [],
    lastSample: 0,
    log: [],
    lastLog: 0,
  };
}

class LiveSim {
  readonly track: Track = getTrack();
  state: LiveState = initialState(BASELINE, 1);

  constructor() {
    this.state.profile = this.solve();
    this.state.x = this.track.x[0] / SCENE_SCALE;
    this.state.z = this.track.z[0] / SCENE_SCALE;
  }

  private solve(): LapSolution {
    const st = this.state;
    return solveLap(this.track, st.setup, st.setup.compound, st.wear, st.fuel, st.setup.wetness);
  }

  setSetup(setup: Setup) {
    this.state.setup = { ...setup };
    this.state.profile = this.solve();
  }

  setSpeedMult(m: number) {
    this.state.speedMult = m;
  }

  togglePause() {
    this.state.paused = !this.state.paused;
  }

  restart() {
    const st = this.state;
    const next = initialState(st.setup, st.speedMult);
    this.state = next;
    next.profile = this.solve();
    next.x = this.track.x[0] / SCENE_SCALE;
    next.z = this.track.z[0] / SCENE_SCALE;
  }

  step(dtReal: number) {
    const st = this.state;
    if (!st.running || st.paused || !st.profile) return;
    if (!(dtReal > 0)) return; // ignore zero, negative, or NaN frame gaps
    const dt = Math.min(dtReal, 0.1) * st.speedMult;
    const sub = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / sub;
    for (let i = 0; i < sub; i++) this.integrate(h);
  }

  private integrate(h: number) {
    const st = this.state;
    const tr = this.track;
    const p = st.profile!;
    const L = tr.length;
    const idx = Math.min(tr.n - 1, Math.max(0, Math.floor(st.s / tr.ds)));
    const v = Math.max(p.v[idx], 3);

    st.s += v * h;
    st.t += h;
    st.speed = v;
    st.ax = p.ax[idx];
    st.ay = p.ay[idx];

    // Load shares per corner. In a turn the outside tires carry more load.
    const info = COMPOUND_INFO[st.setup.compound];
    const amb = AMBIENT - WET_COOLING * (st.setup.wetness / 100);
    const load = Math.min(1.2, Math.hypot(st.ax, st.ay) / LOAD_SCALE);
    const lean = 0.2 * Math.min(1, Math.abs(st.ay) / 25) * (tr.turn[idx] >= 0 ? 1 : -1);
    const shares = [
      (1 + lean) * 1.03, // FL: outside when lean > 0
      (1 - lean) * 1.03, // FR
      (1 + lean) * 0.97, // RL
      (1 - lean) * 0.97, // RR
    ];
    const cool = COOL_BASE + COOL_SPEED * v;
    const lapFrac = (v * h) / L;
    for (let c = 0; c < 4; c++) {
      const cl = load * shares[c];
      st.tCorner[c] += h * (HEAT_RATE * info.heat * cl - cool * (st.tCorner[c] - amb));
      st.wearCorner[c] = Math.min(1, st.wearCorner[c] + p.wearPerLap * shares[c] * lapFrac);
    }
    st.tFront = (st.tCorner[0] + st.tCorner[1]) / 2;
    st.tRear = (st.tCorner[2] + st.tCorner[3]) / 2;
    st.wear = st.wearCorner.reduce((a, b) => a + b, 0) / 4;
    st.fuel = Math.max(0, st.fuel - FUEL_BURN * lapFrac);

    // Driver inputs and drivetrain, derived from acceleration
    st.throttle = st.ax > 0 ? Math.min(1, st.ax / 12) : 0;
    st.brake = st.ax < 0 ? Math.min(1, -st.ax / 45) : 0;
    let gear = 8;
    for (let g = 0; g < GEAR_TOP.length; g++) {
      if (v <= GEAR_TOP[g]) {
        gear = g + 1;
        break;
      }
    }
    const low = gear > 1 ? GEAR_TOP[gear - 2] : 0;
    const top = GEAR_TOP[gear - 1];
    st.gear = gear;
    st.rpm = 4000 + 8000 * Math.min(1, Math.max(0, (v - low) / (top - low)));

    // Sector timing
    const sec = Math.min(2, Math.floor(st.s / (L / 3)));
    if (sec !== st.sector) {
      st.sectorTimes[st.sector] = st.t - st.sectorStart;
      st.sectorStart = st.t;
      st.sector = sec;
    }

    // Lap completion
    if (st.s >= L) {
      st.s -= L;
      st.sectorTimes[2] = st.t - st.sectorStart;
      const lapTime = st.t - st.lapStart;
      st.lastLap = lapTime;
      st.lastSectors = [...st.sectorTimes];
      st.lapTimes = [...st.lapTimes, lapTime];
      if (st.bestLap === null || lapTime < st.bestLap) st.bestLap = lapTime;
      st.lap += 1;
      st.lapStart = st.t;
      st.sector = 0;
      st.sectorStart = st.t;
      st.sectorTimes = [null, null, null];
      st.profile = this.solve();
    }

    // Position on the track
    const fi = st.s / tr.ds;
    const i0 = Math.floor(fi) % tr.n;
    const f = fi - Math.floor(fi);
    const i1 = (i0 + 1) % tr.n;
    st.x = (tr.x[i0] * (1 - f) + tr.x[i1] * f) / SCENE_SCALE;
    st.z = (tr.z[i0] * (1 - f) + tr.z[i1] * f) / SCENE_SCALE;
    const dx = tr.x[i1] - tr.x[i0];
    const dz = tr.z[i1] - tr.z[i0];
    st.heading = Math.atan2(-dz, dx);

    // Chart history (capped) and full log (for export), both every 0.1 s
    if (st.t - st.lastSample >= 0.1) {
      st.lastSample = st.t;
      st.history.push({
        t: st.t,
        speed: v * 3.6,
        throttle: st.throttle * 100,
        brake: st.brake * 100,
        tFront: st.tFront,
        tRear: st.tRear,
      });
      if (st.history.length > 240) st.history.shift();
    }
    if (st.t - st.lastLog >= 0.1) {
      st.lastLog = st.t;
      st.log.push({
        t: st.t,
        lap: st.lap,
        distance: st.s,
        speedKmh: v * 3.6,
        gear,
        rpm: st.rpm,
        throttle: st.throttle,
        brake: st.brake,
        longG: st.ax / G,
        latG: st.ay / G,
        tFL: st.tCorner[0],
        tFR: st.tCorner[1],
        tRL: st.tCorner[2],
        tRR: st.tCorner[3],
        wearFL: st.wearCorner[0],
        wearFR: st.wearCorner[1],
        wearRL: st.wearCorner[2],
        wearRR: st.wearCorner[3],
        fuelKg: st.fuel,
      });
    }
  }

  snapshot(): LiveState {
    const st = this.state;
    return {
      ...st,
      sectorTimes: [...st.sectorTimes],
      lastSectors: [...st.lastSectors],
      lapTimes: [...st.lapTimes],
      tCorner: [...st.tCorner],
      wearCorner: [...st.wearCorner],
      history: st.history.slice(),
    };
  }

  // Full session log as CSV text. The log is not copied into React state.
  toCsv(): string {
    const cols: (keyof LogRow)[] = [
      't', 'lap', 'distance', 'speedKmh', 'gear', 'rpm', 'throttle', 'brake', 'longG', 'latG',
      'tFL', 'tFR', 'tRL', 'tRR', 'wearFL', 'wearFR', 'wearRL', 'wearRR', 'fuelKg',
    ];
    const rows = this.state.log.map((r) => cols.map((c) => {
      const v = r[c];
      return typeof v === 'number' ? v.toFixed(3) : String(v);
    }).join(','));
    return [cols.join(','), ...rows].join('\n');
  }
}

export const liveSim = new LiveSim();

let lastFrame = typeof performance !== 'undefined' ? performance.now() : 0;
function frame(now: number) {
  liveSim.step((now - lastFrame) / 1000);
  lastFrame = now;
  requestAnimationFrame(frame);
}
if (typeof window !== 'undefined') requestAnimationFrame(frame);

// Download the session log. Simulated data only.
export function downloadTelemetry() {
  const blob = new Blob([liveSim.toCsv()], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'apexlab-simulated-telemetry.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
