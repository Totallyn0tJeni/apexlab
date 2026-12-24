export function fmtLap(s: number | null | undefined) {
  if (s === null || s === undefined || !isFinite(s)) return '--';
  const m = Math.floor(s / 60);
  const sec = (s - m * 60).toFixed(3).padStart(6, '0');
  return `${m}:${sec}`;
}

export function fmtRace(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s - h * 3600) / 60);
  const sec = (s - h * 3600 - m * 60).toFixed(1).padStart(4, '0');
  return `${h}:${String(m).padStart(2, '0')}:${sec}`;
}

export function fmtGap(s: number) {
  if (Math.abs(s) < 0.0005) return 'Fastest';
  return `${s >= 0 ? '+' : '-'}${Math.abs(s).toFixed(1)} s`;
}
