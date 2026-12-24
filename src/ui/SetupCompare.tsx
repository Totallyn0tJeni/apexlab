import { useMemo } from 'react';
import ChartBox from './Charts';
import { solveLap } from '../sim/physics';
import { getTrack } from '../sim/track';
import { Setup, PRED_FUEL } from '../sim/types';
import { fmtLap, fmtGap } from '../sim/format';

interface Props {
  current: Setup;
  saved: { A: Setup | null; B: Setup | null };
}

// Side-by-side lap comparison: lap time, speed figures, and the speed trace along the lap.
export default function SetupCompare({ current, saved }: Props) {
  const track = getTrack();
  const entries = useMemo(() => {
    const list: { key: string; label: string; color: string; setup: Setup }[] = [
      { key: 'cur', label: 'Current', color: '#e10600', setup: current },
    ];
    if (saved.A) list.push({ key: 'a', label: 'Saved A', color: '#3aa0ff', setup: saved.A });
    if (saved.B) list.push({ key: 'b', label: 'Saved B', color: '#3ddc84', setup: saved.B });
    return list.map((e) => ({
      ...e,
      sol: solveLap(track, e.setup, e.setup.compound, 0, PRED_FUEL, e.setup.wetness),
    }));
  }, [current, saved.A, saved.B, track]);

  const base = entries[0].sol.time;
  const data: Record<string, number>[] = [];
  for (let i = 0; i < track.n; i += 4) {
    const row: Record<string, number> = { dist: Math.round(i * track.ds) };
    entries.forEach((e) => { row[e.key] = e.sol.v[i] * 3.6; });
    data.push(row);
  }

  return (
    <div className="compare">
      <table className="timing compare-table">
        <thead>
          <tr>
            <td></td>
            {entries.map((e) => <td key={e.key} style={{ color: e.color }}>{e.label}</td>)}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Predicted lap</td>
            {entries.map((e) => <td key={e.key}>{fmtLap(e.sol.time)}</td>)}
          </tr>
          <tr>
            <td>Against current</td>
            {entries.map((e) => <td key={e.key}>{e.key === 'cur' ? 'Reference' : fmtGap(e.sol.time - base)}</td>)}
          </tr>
          <tr>
            <td>Top speed</td>
            {entries.map((e) => <td key={e.key}>{Math.round(Math.max(...e.sol.v) * 3.6)} km/h</td>)}
          </tr>
          <tr>
            <td>Slowest point</td>
            {entries.map((e) => <td key={e.key}>{Math.round(Math.min(...e.sol.v) * 3.6)} km/h</td>)}
          </tr>
          <tr>
            <td>Average speed</td>
            {entries.map((e) => <td key={e.key}>{Math.round(e.sol.avgSpeed * 3.6)} km/h</td>)}
          </tr>
          <tr>
            <td>Tire temp at lap</td>
            {entries.map((e) => <td key={e.key}>{Math.round(e.sol.tempEq)} °C</td>)}
          </tr>
        </tbody>
      </table>
      <ChartBox
        title="Speed along the lap (km/h)"
        data={data}
        xKey="dist"
        xLabel="Distance (m)"
        series={entries.map((e) => ({ key: e.key, label: e.label, color: e.color }))}
      />
    </div>
  );
}
