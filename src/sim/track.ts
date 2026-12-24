// A fictional closed circuit built from a polar curve with two tight hairpins.
// Positions are stored in meters, resampled at equal arc-length spacing.

import { TRACK_SAMPLES } from './types';

const BASE_R = 640;

export interface Track {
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

function radiusAt(th: number) {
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

function buildTrack(n: number): Track {
  const M = 3000;
  const rx = new Float64Array(M + 1);
  const rz = new Float64Array(M + 1);
  for (let i = 0; i <= M; i++) {
    const th = (2 * Math.PI * i) / M;
    const r = radiusAt(th);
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
  return { n, ds, length, x, z, kappa, turn };
}

let cached: Track | null = null;
export function getTrack(): Track {
  if (!cached) cached = buildTrack(TRACK_SAMPLES);
  return cached;
}
