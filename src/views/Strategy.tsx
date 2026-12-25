import { useMemo, useState } from 'react';
import ChartBox from '../ui/Charts';
import { Plan, Stop, Weather, simulateRace } from '../sim/race';
import { fmtLap } from '../sim/format';
import { Setup, COMPOUNDS, COMPOUND_INFO, Compound } from '../sim/types';
import { fmtRace, fmtGap } from '../sim/format';

const PLAN_COLORS = ['#e10600', '#3aa0ff', '#3ddc84'];

interface Props {
  laps: number;
  onLaps: (n: number) => void;
  plans: Plan[];
  onPlans: (p: Plan[]) => void;
  weather: Weather;
  onWeather: (w: Weather) => void;
  setup: Setup;
  onOptimize: () => void;
}

function CompoundSelect({ value, onChange }: { value: Compound; onChange: (c: Compound) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Compound)}>
      {COMPOUNDS.map((c) => <option key={c} value={c}>{COMPOUND_INFO[c].label}</option>)}
    </select>
  );
}

export default function Strategy(props: Props) {
  const { laps, plans, weather, setup } = props;

  const results = useMemo(
    () => plans.map((p) => simulateRace(p, laps, weather, setup)),
    [plans, laps, weather, setup],
  );
  const bestIdx = results.reduce((b, r, i) => (r.total < results[b].total ? i : b), 0);
  const best = results[bestIdx];

  const [replayIdx, setReplayIdx] = useState(0);
  const [replayLap, setReplayLap] = useState(1);
  const shownIdx = Math.min(replayIdx, results.length - 1);
  const replay = results[shownIdx]?.records ?? [];
  const lapNow = Math.min(Math.max(1, replayLap), Math.max(1, replay.length));
  const rec = replay[lapNow - 1];
  const replayWear = useMemo(() => replay.map((r) => ({ lap: r.lap, wear: +(r.wear * 100).toFixed(1) })), [replay]);
  const replayFuel = useMemo(() => replay.map((r) => ({ lap: r.lap, fuel: +r.fuel.toFixed(1) })), [replay]);
  const replayTimes = useMemo(() => replay.map((r) => ({ lap: r.lap, time: +r.time.toFixed(3) })), [replay]);

  const gapData = useMemo(() => {
    const rows: Record<string, number>[] = [];
    for (let l = 0; l < laps; l++) {
      const row: Record<string, number> = { lap: l + 1 };
      results.forEach((r, i) => {
        row[`p${i}`] = r.cumulative[l] - best.cumulative[l];
      });
      rows.push(row);
    }
    return rows;
  }, [results, best, laps]);

  const updatePlan = (i: number, patch: Partial<Plan>) => {
    const next = plans.map((p, j) => (j === i ? { ...p, ...patch } : p));
    props.onPlans(next);
  };

  const updateStop = (i: number, k: number, patch: Partial<Stop>) => {
    const stops = plans[i].stops.map((s, j) => (j === k ? { ...s, ...patch } : s));
    updatePlan(i, { stops: [...stops].sort((a, b) => a.lap - b.lap) });
  };

  const addStop = (i: number) => {
    const stops = plans[i].stops;
    if (stops.length >= 3) return;
    const last = stops.length ? stops[stops.length - 1].lap : 0;
    const lap = Math.min(props.laps - 1, Math.max(2, last + Math.round((props.laps - last) / 2)));
    updatePlan(i, { stops: [...stops, { lap, compound: 'hard' }] });
  };

  const removeStop = (i: number, k: number) => {
    updatePlan(i, { stops: plans[i].stops.filter((_, j) => j !== k) });
  };

  return (
    <div className="view">
      <div className="toolbar">
        <label className="wind-slider">
          Race distance <b>{laps} laps</b>
          <input type="range" min={10} max={60} step={1} value={laps} onChange={(e) => props.onLaps(parseInt(e.target.value, 10))} />
        </label>
        <label className="check">
          <input type="checkbox" checked={weather.rain} onChange={(e) => props.onWeather({ ...weather, rain: e.target.checked })} />
          Rain
        </label>
        {weather.rain && (
          <>
            <label className="inline">Starts lap
              <input type="number" min={1} max={laps} value={weather.rainStart} onChange={(e) => props.onWeather({ ...weather, rainStart: Math.max(1, parseInt(e.target.value, 10) || 1) })} />
            </label>
            <label className="wind-slider">
              Rain intensity <b>{weather.rainLevel}%</b>
              <input type="range" min={20} max={100} step={5} value={weather.rainLevel} onChange={(e) => props.onWeather({ ...weather, rainLevel: parseInt(e.target.value, 10) })} />
            </label>
          </>
        )}
        <button onClick={props.onOptimize}>Find best one-stop and two-stop plans</button>
      </div>

      <div className="plans">
        {plans.map((p, i) => {
          const r = results[i];
          const isBest = i === bestIdx;
          return (
            <div key={p.id} className={`plan ${isBest ? 'winner' : ''}`} style={{ borderTopColor: PLAN_COLORS[i] }}>
              <div className="plan-head">
                <input className="plan-name" value={p.name} onChange={(e) => updatePlan(i, { name: e.target.value })} />
                {isBest && <span className="tag win">Fastest</span>}
              </div>
              <div className="plan-row">
                <span className="label">Start on</span>
                <CompoundSelect value={p.start} onChange={(c) => updatePlan(i, { start: c })} />
              </div>
              {p.stops.map((s, k) => (
                <div className="plan-row" key={k}>
                  <span className="label">Pit at end of lap</span>
                  <input type="number" min={1} max={laps - 1} value={s.lap} onChange={(e) => updateStop(i, k, { lap: Math.min(laps - 1, Math.max(1, parseInt(e.target.value, 10) || 1)) })} />
                  <span className="label">then</span>
                  <CompoundSelect value={s.compound} onChange={(c) => updateStop(i, k, { compound: c })} />
                  <button className="ghost small" onClick={() => removeStop(i, k)}>Remove</button>
                </div>
              ))}
              <button className="ghost small" onClick={() => addStop(i)} disabled={p.stops.length >= 3}>Add pit stop</button>
              <div className="plan-result">
                <div><span className="label">Predicted finish</span><div className="big small">{fmtRace(r.total)}</div></div>
                <div><span className="label">Against fastest</span><div className="big small">{fmtGap(r.total - best.total)}</div></div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="graphs">
        <ChartBox
          title="Gap to the fastest plan, lap by lap (s)"
          data={gapData}
          xKey="lap"
          xLabel="Lap"
          yLabel="Gap (s)"
          series={plans.map((p, i) => ({ key: `p${i}`, label: p.name || `Plan ${i + 1}`, color: PLAN_COLORS[i], dash: i === 2 ? '7 4' : undefined }))}
        />
      </div>

      <section className="replay">
        <div className="panel-head">
          <h2>Race replay</h2>
          <span className="tag">Simulated</span>
        </div>
        <div className="plan-picker">
          {plans.map((p, i) => (
            <button key={p.id} className={shownIdx === i ? 'active' : ''} onClick={() => setReplayIdx(i)}>
              {p.name || `Plan ${i + 1}`}
            </button>
          ))}
        </div>
        <div className="stint-strip" aria-label="Tire compound for each lap">
          {replay.map((r) => (
            <button
              key={r.lap}
              className={`stint-cell ${r.lap === lapNow ? 'current' : ''}`}
              style={{ background: COMPOUND_INFO[r.compound].color }}
              title={`Lap ${r.lap}: ${COMPOUND_INFO[r.compound].label}${r.pitted ? ' (pit at the end)' : ''}`}
              onClick={() => setReplayLap(r.lap)}
            />
          ))}
        </div>
        <input
          type="range"
          min={1}
          max={Math.max(1, replay.length)}
          value={lapNow}
          onChange={(e) => setReplayLap(Number(e.target.value))}
          aria-label="Lap"
        />
        {rec && (
          <p className="replay-readout">
            Lap <b>{rec.lap}</b> of {replay.length} · <b>{fmtLap(rec.time)}</b> · {COMPOUND_INFO[rec.compound].label} tires ·
            wear <b>{(rec.wear * 100).toFixed(0)}%</b> · fuel <b>{rec.fuel.toFixed(1)} kg</b>
            {rec.wetness > 0 && <> · wetness <b>{rec.wetness.toFixed(0)}%</b></>}
            {rec.pitted && <> · <b>pits at the end of this lap</b></>}
          </p>
        )}
        <div className="graphs three">
          <ChartBox title="Lap time (s)" data={replayTimes} xKey="lap" xLabel="Lap" series={[{ key: 'time', label: 'Lap time', color: '#e10600' }]} />
          <ChartBox title="Tire wear (%)" data={replayWear} xKey="lap" xLabel="Lap" yDomain={[0, 100]} series={[{ key: 'wear', label: 'Wear', color: '#ffd23f' }]} />
          <ChartBox title="Fuel (kg)" data={replayFuel} xKey="lap" xLabel="Lap" series={[{ key: 'fuel', label: 'Fuel', color: '#3aa0ff' }]} />
        </div>
      </section>
    </div>
  );
}
