import { LiveState } from '../sim/live';
import { fmtLap } from '../sim/format';
import { COMPOUND_INFO, Setup } from '../sim/types';

const G = 9.81;

function Cell({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="cell">
      <div className="label">{label}</div>
      <div className="value">{value}{unit && <span className="unit"> {unit}</span>}</div>
    </div>
  );
}

// Colors a tire temperature by whether it sits inside the compound's working window.
function tempClass(t: number, compound: Setup['compound']) {
  const info = COMPOUND_INFO[compound];
  if (Math.abs(t - info.center) <= info.halfWidth) return 'good';
  return 'warn';
}

export default function TelemetryPanel({ snap }: { snap: LiveState }) {
  const currentLap = snap.t - snap.lapStart;
  const lapList = snap.lapTimes.slice(-6).reverse();
  return (
    <div className="panel telemetry-panel">
      <div className="panel-head">
        <h2>Live telemetry</h2>
        <span className="tag">Simulated</span>
      </div>
      <div className="grid2">
        <Cell label="Speed" value={String(Math.round(snap.speed * 3.6))} unit="km/h" />
        <Cell label="Engine" value={String(Math.round(snap.rpm))} unit="rpm" />
        <Cell label="Gear" value={String(snap.gear)} />
        <Cell label="Throttle" value={String(Math.round(snap.throttle * 100))} unit="%" />
        <Cell label="Braking" value={String(Math.round(snap.brake * 100))} unit="%" />
        <Cell label="Longitudinal" value={(snap.ax / G).toFixed(2)} unit="g" />
        <Cell label="Lateral" value={(snap.ay / G).toFixed(2)} unit="g" />
        <Cell label="Fuel" value={snap.fuel.toFixed(1)} unit="kg" />
        <Cell label="Lap" value={String(snap.lap)} />
      </div>

      <div className="label section">Tires (front left, front right, rear left, rear right)</div>
      <table className="timing tyres">
        <thead><tr><td></td><td>FL</td><td>FR</td><td>RL</td><td>RR</td></tr></thead>
        <tbody>
          <tr><td>Temp °C</td>{snap.tCorner.map((t, i) => {
            const cls = tempClass(t, snap.setup.compound);
            return (
              <td key={i} className={cls} title={cls === 'good' ? 'Inside the working window' : 'Outside the working window'}>
                {t.toFixed(0)} <span className="mark" aria-hidden="true">{cls === 'good' ? '✓' : '!'}</span>
              </td>
            );
          })}</tr>
          <tr><td>Wear %</td>{snap.wearCorner.map((w, i) => <td key={i}>{(w * 100).toFixed(1)}</td>)}</tr>
        </tbody>
      </table>
      <div className="muted small">✓ inside the working window · ! outside it</div>

      <div className="label section">Lap timing</div>
      <table className="timing">
        <tbody>
          <tr><td>Current lap</td><td>{fmtLap(currentLap)}</td></tr>
          <tr><td>Last lap</td><td>{fmtLap(snap.lastLap)}</td></tr>
          <tr><td>Best lap</td><td className="good">{fmtLap(snap.bestLap)}</td></tr>
        </tbody>
      </table>

      <div className="label section">Sectors</div>
      <table className="timing sectors">
        <thead><tr><td></td><td>S1</td><td>S2</td><td>S3</td></tr></thead>
        <tbody>
          <tr>
            <td>Current</td>
            {snap.sectorTimes.map((t, i) => <td key={i}>{t === null ? '--' : t.toFixed(2)}</td>)}
          </tr>
          <tr>
            <td>Last lap</td>
            {snap.lastSectors.map((t, i) => <td key={i}>{t === null ? '--' : t.toFixed(2)}</td>)}
          </tr>
        </tbody>
      </table>

      <div className="label section">Recent laps</div>
      <ol className="laps">
        {lapList.length === 0 && <li className="muted">No completed laps yet</li>}
        {lapList.map((t, i) => (
          <li key={i}><span>Lap {snap.lapTimes.length - i}</span><span>{fmtLap(t)}</span></li>
        ))}
      </ol>
    </div>
  );
}
