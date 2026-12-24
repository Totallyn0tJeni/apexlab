import { COMPOUNDS, COMPOUND_INFO, Compound, Setup, BASELINE } from '../sim/types';
import { frontLockRisk } from '../sim/physics';
import { fmtLap } from '../sim/format';
import type { LapSolution } from '../sim/physics';

interface Props {
  setup: Setup;
  onChange: (patch: Partial<Setup>) => void;
  onReset: () => void;
  predicted: number;
  baseline: number;
  solution: LapSolution;
  topKmh: number;
  baseTopKmh: number;
  df250: number;
  baseDf250: number;
  drag250: number;
  baseDrag250: number;
  saved: { A: Setup | null; B: Setup | null };
  onSave: (slot: 'A' | 'B') => void;
  onClearSaved: () => void;
}

function Slider(props: {
  label: string; value: number; min: number; max: number; step: number; unit: string; decimals: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="slider">
      <div className="row">
        <span>{props.label}</span>
        <b>{props.value.toFixed(props.decimals)}{props.unit}</b>
      </div>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(parseFloat(e.target.value))}
      />
    </label>
  );
}

function delta(a: number, b: number, unit: string, decimals = 0) {
  const d = a - b;
  const sign = d >= 0 ? '+' : '-';
  return `${sign}${Math.abs(d).toFixed(decimals)}${unit}`;
}

export default function SetupPanel(p: Props) {
  const { setup: s } = p;
  const d = p.predicted - p.baseline;
  const slick = s.compound === 'soft' || s.compound === 'medium' || s.compound === 'hard';
  return (
    <div className="panel setup-panel">
      <div className="panel-head">
        <h2>Car setup</h2>
        <button className="ghost" onClick={p.onReset}>Reset to baseline</button>
      </div>

      <div className="predict">
        <div>
          <div className="label">Predicted lap</div>
          <div className="big">{fmtLap(p.predicted)}</div>
        </div>
        <div className={d < -0.0005 ? 'good' : d > 0.0005 ? 'bad' : 'muted'}>
          <div className="label">Against baseline</div>
          <div className="big small">{d >= 0 ? '+' : '-'}{Math.abs(d).toFixed(3)} s</div>
        </div>
      </div>

      <Slider label="Front wing angle" value={s.frontWing} min={0} max={30} step={1} unit="°" decimals={0} onChange={(v) => p.onChange({ frontWing: v })} />
      <Slider label="Rear wing angle" value={s.rearWing} min={0} max={30} step={1} unit="°" decimals={0} onChange={(v) => p.onChange({ rearWing: v })} />
      <Slider label="Suspension stiffness" value={s.suspension} min={1} max={10} step={1} unit="" decimals={0} onChange={(v) => p.onChange({ suspension: v })} />
      <Slider label="Brake balance (front)" value={s.brakeBalance} min={50} max={70} step={0.5} unit="%" decimals={1} onChange={(v) => p.onChange({ brakeBalance: v })} />
      <Slider label="Tire pressure" value={s.tirePressure} min={1.6} max={2.4} step={0.05} unit=" bar" decimals={2} onChange={(v) => p.onChange({ tirePressure: v })} />
      <Slider label="Track wetness" value={s.wetness} min={0} max={100} step={5} unit="%" decimals={0} onChange={(v) => p.onChange({ wetness: v })} />

      <div className="label">Tire compound</div>
      <div className="compounds">
        {COMPOUNDS.map((c: Compound) => (
          <button
            key={c}
            className={s.compound === c ? 'compound active' : 'compound'}
            onClick={() => p.onChange({ compound: c })}
          >
            <span className="dot" style={{ background: COMPOUND_INFO[c].color }} />
            {COMPOUND_INFO[c].label}
          </button>
        ))}
      </div>

      <div className="effects">
        <div className="label">What this setup does</div>
        <ul>
          <li>Downforce at 250 km/h: <b>{Math.round(p.df250).toLocaleString()} N</b> <span className="muted">({delta(p.df250, p.baseDf250, ' N')})</span></li>
          <li>Drag at 250 km/h: <b>{Math.round(p.drag250).toLocaleString()} N</b> <span className="muted">({delta(p.drag250, p.baseDrag250, ' N')})</span></li>
          <li>Top speed: <b>{Math.round(p.topKmh)} km/h</b> <span className="muted">({delta(p.topKmh, p.baseTopKmh, ' km/h')})</span></li>
          <li>Tires settle at <b>{Math.round(p.solution.tempEq)} °C</b>, window {COMPOUND_INFO[s.compound].center - COMPOUND_INFO[s.compound].halfWidth} to {COMPOUND_INFO[s.compound].center + COMPOUND_INFO[s.compound].halfWidth} °C.</li>
          {frontLockRisk(s) && <li className="bad">Brake balance is high. The front tires may lock.</li>}
          {slick && s.wetness > 40 && <li className="bad">Slick tires lose a lot of grip on a wet track. Try intermediates.</li>}
          {!slick && s.wetness < 10 && s.compound !== BASELINE.compound && <li className="warn">Wet tires overheat on a dry track.</li>}
        </ul>
      </div>
      <div className="label section">Compare setups</div>
      <div className="save-row">
        <button onClick={() => p.onSave('A')}>Save as A</button>
        <button onClick={() => p.onSave('B')}>Save as B</button>
        <button className="ghost small" onClick={p.onClearSaved}>Clear</button>
      </div>
      <p className="muted small-note">Saved: A {p.saved.A ? 'set' : 'empty'} · B {p.saved.B ? 'set' : 'empty'}. Compare them on the Circuit view.</p>

      <p className="note">All numbers come from a simplified teaching model. The car and team are fictional.</p>
    </div>
  );
}
