// Setup links: the setup is stored in the address, so a shared link opens with the same setup.
import { BASELINE, COMPOUNDS, Setup } from './types';

// Reads a setup from a query string. Values are clamped to the slider ranges.
// Anything missing or invalid falls back to the baseline setup.
export function parseSetup(search: string): Setup {
  const q = new URLSearchParams(search);
  const num = (k: string, lo: number, hi: number, fallback: number) => {
    const v = Number(q.get(k));
    return q.has(k) && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
  };
  const c = q.get('c');
  const compound = COMPOUNDS.find((x) => x === c) ?? BASELINE.compound;
  return {
    ...BASELINE,
    frontWing: num('fw', 0, 30, BASELINE.frontWing),
    rearWing: num('rw', 0, 30, BASELINE.rearWing),
    suspension: num('sus', 1, 10, BASELINE.suspension),
    brakeBalance: num('bb', 50, 70, BASELINE.brakeBalance),
    tirePressure: num('tp', 1.6, 2.4, BASELINE.tirePressure),
    wetness: num('wet', 0, 100, BASELINE.wetness),
    compound,
  };
}

// Returns the query string for a setup, keeping any other options (car, track) already in it.
export function setupQuery(s: Setup, existing: string): string {
  const q = new URLSearchParams(existing);
  q.set('fw', String(s.frontWing));
  q.set('rw', String(s.rearWing));
  q.set('sus', String(s.suspension));
  q.set('bb', String(s.brakeBalance));
  q.set('tp', String(s.tirePressure));
  q.set('wet', String(s.wetness));
  q.set('c', s.compound);
  return q.toString();
}
