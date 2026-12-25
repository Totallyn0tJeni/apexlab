// Fictional closed circuits built from a polar curve.
// Positions are stored in meters, resampled at equal arc-length spacing.
// Two layouts: "street" (tight hairpins, about 4.5 km) and "fast" (sweeping corners, about 5.5 km).
// The layout is chosen with the link in the header (?track=fast). The choice is read once at load.

import { TRACK_SAMPLES } from './types';

export type TrackId = 'street' | 'fast';

export interface Track {
  id: TrackId;
  n: number;
  ds: number; // spacing between samples, m
  length: number; // total length, m
  x: Float64Array;
  z: Float64Array;
  kappa: Float64Array; // curvature magnitude, 1/m
  turn: Float64Array; // signed curvature: which way the car is turning
}

function wrapAngle(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

const BASE_R = 640;
const FAST_R = 1000;

// Each layout: base radius, squash factor, and inward dips (angle, depth as a share of radius, width).
function radiusAt(th: number, id: TrackId) {
  if (id === 'fast') {
    let r = FAST_R * (1 + 0.06 * Math.sin(2 * th) + 0.04 * Math.cos(3 * th));
    const dips: [number, number, number][] = [
      [0.8, 0.16, 0.012],
      [2.4, 0.14, 0.012],
      [3.6, 0.18, 0.012],
      [5.2, 0.15, 0.012],
    ];
    for (const [a, depth, width] of dips) {
      const d = wrapAngle(th - a);
      r -= FAST_R * depth * Math.exp((-d * d) / width);
    }
    return r;
  }
  let r = BASE_R * (1 + 0.2 * Math.sin(3 * th) + 0.1 * Math.cos(5 * th) - 0.05 * Math.sin(2 * th + 0.6));
  // Inward dips create tight hairpins.
  const dips: [number, number][] = [
    [1.2, 0.3],
    [2.6, 0.22],
    [4.1, 0.34],
  ];
  for (const [a, depth] of dips) {
    const d = wrapAngle(th - a);
    r -= BASE_R * depth * Math.exp((-d * d) / 0.006);
  }
  return r;
}

function buildTrack(n: number, id: TrackId): Track {
  const M = 3000;
  const rx = new Float64Array(M + 1);
  const rz = new Float64Array(M + 1);
  for (let i = 0; i <= M; i++) {
    const th = (2 * Math.PI * i) / M;
    const r = radiusAt(th, id);
    rx[i] = r * Math.cos(th);
    rz[i] = r * Math.sin(th) * 0.75;
  }
  const arc = new Float64Array(M + 1);
  for (let i = 1; i <= M; i++) {
    arc[i] = arc[i - 1] + Math.hypot(rx[i] - rx[i - 1], rz[i] - rz[i - 1]);
  }
  const length = arc[M];
  const ds = length / n;
  const x = new Float64Array(n);
  const z = new Float64Array(n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = i * ds;
    while (k < M - 1 && arc[k + 1] < s) k++;
    const t = (s - arc[k]) / (arc[k + 1] - arc[k] || 1);
    x[i] = rx[k] + (rx[k + 1] - rx[k]) * t;
    z[i] = rz[k] + (rz[k + 1] - rz[k]) * t;
  }
  const raw = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const p = (i - 1 + n) % n;
    const q = (i + 1) % n;
    const d1x = (x[q] - x[p]) / (2 * ds);
    const d1z = (z[q] - z[p]) / (2 * ds);
    const d2x = (x[q] - 2 * x[i] + x[p]) / (ds * ds);
    const d2z = (z[q] - 2 * z[i] + z[p]) / (ds * ds);
    const num = d1x * d2z - d1z * d2x; // signed
    const den = Math.pow(d1x * d1x + d1z * d1z, 1.5);
    raw[i] = den > 0 ? num / den : 0;
  }
  // Smooth signed curvature over a few samples so corner peaks reflect a real radius.
  const turn = new Float64Array(n);
  const kappa = new Float64Array(n);
  const W = 3;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = -W; k <= W; k++) sum += raw[(i + k + n) % n];
    turn[i] = sum / (2 * W + 1);
    kappa[i] = Math.abs(turn[i]);
  }
  return { id, n, ds, length, x, z, kappa, turn };
}

function pickTrackId(): TrackId {
  const w: any = typeof window !== 'undefined' ? window : undefined;
  const fromUrl = w ? new URLSearchParams(w.location.search).get('track') : null;
  const fromEnv = (globalThis as any).process?.env?.APEX_TRACK ?? null;
  return (fromUrl ?? fromEnv) === 'fast' ? 'fast' : 'street';
}
export const TRACK_ID: TrackId = pickTrackId();

let cached: Track | null = null;
export function getTrack(): Track {
  if (!cached) cached = buildTrack(TRACK_SAMPLES, TRACK_ID);
  return cached;
}
