import { LiveState } from '../sim/live';
import { fmtLap } from '../sim/format';

const G = 9.81;

function Cell({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="cell">
      <div className="label">{label}</div>
      <div className="value">{value}{unit && <span className="unit"> {unit}</span>}</div>
    </div>
  );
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
        <Cell label="Tire wear" value={(snap.wear * 100).toFixed(0)} unit="%" />
        <Cell label="Fuel" value={snap.fuel.toFixed(1)} unit="kg" />
        <Cell label="Tire temp front" value={snap.tFront.toFixed(0)} unit="°C" />
        <Cell label="Tire temp rear" value={snap.tRear.toFixed(0)} unit="°C" />
        <Cell label="Lap" value={String(snap.lap)} />
      </div>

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
