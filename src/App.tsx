import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Garage from './views/Garage';
import Circuit from './views/Circuit';
import WindTunnel, { WindCam, WindMode } from './views/WindTunnel';
import Strategy from './views/Strategy';
import SetupPanel from './ui/SetupPanel';
import TelemetryPanel from './ui/TelemetryPanel';
import { useLive } from './ui/useLive';
import { liveSim } from './sim/live';
import { parseSetup, setupQuery } from './sim/share';
import { BASELINE, Setup, PRED_FUEL, CAR_PROFILE } from './sim/types';
import { getTrack, TRACK_ID } from './sim/track';
import { solveLap, topSpeed, downforce, dragForce } from './sim/physics';
import { Plan, Weather, optimizePlans } from './sim/race';
import { runDemo, DemoApi } from './demo';

export type ViewId = 'garage' | 'circuit' | 'wind' | 'strategy';

const TRACK = getTrack();
const BASE_SOL = solveLap(TRACK, BASELINE, BASELINE.compound, 0, PRED_FUEL, 0);
const BASE_TOP = topSpeed(BASELINE, PRED_FUEL) * 3.6;
const BASE_DF = downforce(BASELINE, 250 / 3.6);
const BASE_DRAG = dragForce(BASELINE, 250 / 3.6);

const DEFAULT_PLANS: Plan[] = [
  { id: 'A', name: 'Plan A · one stop', start: 'medium', stops: [{ lap: 18, compound: 'hard' }] },
  { id: 'B', name: 'Plan B · soft start', start: 'soft', stops: [{ lap: 12, compound: 'medium' }, { lap: 24, compound: 'hard' }] },
  { id: 'C', name: 'Plan C · two stop', start: 'hard', stops: [{ lap: 10, compound: 'medium' }, { lap: 20, compound: 'soft' }] },
];

const VIEWS: { id: ViewId; label: string }[] = [
  { id: 'garage', label: 'Garage' },
  { id: 'circuit', label: 'Circuit' },
  { id: 'wind', label: 'Wind tunnel' },
  { id: 'strategy', label: 'Strategy' },
];

// Only this component re-renders at 10 Hz, so the rest of the app stays still.
function LiveTelemetry() {
  const snap = useLive();
  return <TelemetryPanel snap={snap} />;
}

// A link to this page with one option changed. The other options and the current view stay.
function linkWith(key: string, value: string) {
  const q = new URLSearchParams(window.location.search);
  q.set(key, value);
  return `?${q.toString()}${window.location.hash}`;
}

export default function App() {
  const [setup, setSetup] = useState<Setup>(() => parseSetup(window.location.search));
  const [copied, setCopied] = useState(false);
  // On phones the setup panel starts closed, so the charts and telemetry are visible first.
  const [wideScreen] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-width: 981px)').matches);
  useEffect(() => {
    // Keep the address in step with the setup, so the address is always a shareable link.
    const next = `${window.location.pathname}?${setupQuery(setup, window.location.search)}${window.location.hash}`;
    if (next !== window.location.pathname + window.location.search + window.location.hash) {
      window.history.replaceState(null, '', next);
    }
  }, [setup]);
  const [view, setView] = useState<ViewId>(() => {
    const h = typeof window !== 'undefined' ? window.location.hash.replace('#', '') : '';
    return (['garage', 'circuit', 'wind', 'strategy'] as string[]).includes(h) ? (h as ViewId) : 'garage';
  });
  const [part, setPart] = useState<string | null>(null);
  const [wind, setWind] = useState(60);
  const [windMode, setWindMode] = useState<WindMode>('particles');
  const [windCam, setWindCam] = useState<WindCam>('iso');
  const [laps, setLaps] = useState(30);
  const [weather, setWeather] = useState<Weather>({ rain: false, rainStart: 15, rainLevel: 80 });
  const [plans, setPlans] = useState<Plan[]>(DEFAULT_PLANS);
  const [caption, setCaption] = useState<string | null>(null);
  const [demoOn, setDemoOn] = useState(false);
  const [saved, setSaved] = useState<{ A: Setup | null; B: Setup | null }>({ A: null, B: null });
  const [recording, setRecording] = useState(false);

  const stopRef = useRef(false);
  const latest = useRef({ setup, laps, weather });
  latest.current = { setup, laps, weather };

  // Feed setup changes to the live model.
  useEffect(() => {
    liveSim.setSetup(setup);
  }, [setup]);

  const saveSlot = useCallback((slot: 'A' | 'B') => {
    setSaved((prev) => ({ ...prev, [slot]: { ...latest.current.setup } }));
  }, []);

  const updateSetup = useCallback((patch: Partial<Setup>) => setSetup((p) => ({ ...p, ...patch })), []);

  const predSol = useMemo(
    () => solveLap(TRACK, setup, setup.compound, 0, PRED_FUEL, setup.wetness),
    [setup],
  );
  const topKmh = useMemo(() => topSpeed(setup, PRED_FUEL) * 3.6, [setup]);
  const df250 = useMemo(() => downforce(setup, 250 / 3.6), [setup]);
  const drag250 = useMemo(() => dragForce(setup, 250 / 3.6), [setup]);

  const optimize = useCallback(() => {
    const { setup: s, laps: n, weather: w } = latest.current;
    const { oneStop, twoStop } = optimizePlans(n, s, w);
    setPlans((prev) => [
      prev[0],
      oneStop ? { ...oneStop, id: 'B', name: 'Best one-stop' } : prev[1],
      twoStop ? { ...twoStop, id: 'C', name: 'Best two-stop' } : prev[2],
    ]);
  }, []);

  const demoApi: DemoApi = {
    setView,
    selectPart: setPart,
    setWind,
    patchSetup: updateSetup,
    replaceSetup: setSetup,
    setSpeed: (m) => liveSim.setSpeedMult(m),
    setRunning: (on) => { liveSim.state.paused = !on; },
    optimize,
    say: setCaption,
  };

  const startDemo = () => {
    stopRef.current = false;
    setDemoOn(true);
    runDemo(demoApi, latest.current.setup, () => stopRef.current).finally(() => {
      setDemoOn(false);
      setCaption(null);
    });
  };
  const stopDemo = () => {
    stopRef.current = true;
  };

  return (
    <div className={recording ? 'app recording' : 'app'}>
      <header className="topbar">
        <div className="brand">
          <div className="title">ApexLab</div>
          <div className="subtitle">Race engineering simulator · simulated data · fictional team</div>
          <div className="subtitle">
            Car: <b>{CAR_PROFILE.name}</b> ·{' '}
            <a href={linkWith('car', CAR_PROFILE.name === 'Realistic' ? 'teaching' : 'realistic')}>
              switch to the {CAR_PROFILE.name === 'Realistic' ? 'teaching' : 'realistic'} car
            </a>
            {' · '}Track: <b>{TRACK_ID === 'fast' ? 'Fast' : 'Street'}</b> ·{' '}
            <a href={linkWith('track', TRACK_ID === 'fast' ? 'street' : 'fast')}>
              switch to the {TRACK_ID === 'fast' ? 'street' : 'fast'} track
            </a>
            {' · '}
            <button
              className="copy-link"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href).then(() => setCopied(true)).catch(() => setCopied(false));
                setTimeout(() => setCopied(false), 1800);
              }}
            >
              {copied ? 'Link copied' : 'Copy setup link'}
            </button>
          </div>
        </div>
        <nav className="tabs">
          {VIEWS.map((v) => (
            <button key={v.id} className={view === v.id ? 'tab on' : 'tab'} onClick={() => setView(v.id)}>
              {v.label}
            </button>
          ))}
        </nav>
        <button onClick={() => setRecording((r) => !r)}>{recording ? 'Exit recording mode' : 'Vertical recording'}</button>
        <button className="demo-btn" onClick={demoOn ? stopDemo : startDemo}>
          {demoOn ? 'Stop guided demo' : 'Guided demo'}
        </button>
      </header>

      {caption && <div className="caption">{caption}</div>}

      <div className="layout">
        <aside>
          <details className="setup-disclosure" open={wideScreen}>
            <summary>Car setup (tap to open)</summary>
          <SetupPanel
            setup={setup}
            onChange={updateSetup}
            onReset={() => setSetup(BASELINE)}
            predicted={predSol.time}
            baseline={BASE_SOL.time}
            solution={predSol}
            topKmh={topKmh}
            baseTopKmh={BASE_TOP}
            df250={df250}
            baseDf250={BASE_DF}
            drag250={drag250}
            baseDrag250={BASE_DRAG}
            saved={saved}
            onSave={saveSlot}
            onClearSaved={() => setSaved({ A: null, B: null })}
          />
          </details>
        </aside>

        <main className="center">
          {view === 'garage' && <Garage selected={part} onSelect={setPart} />}
          {view === 'circuit' && <Circuit setup={setup} saved={saved} />}
          {view === 'wind' && (
            <WindTunnel
              setup={setup}
              wind={wind}
              onWind={setWind}
              mode={windMode}
              onMode={setWindMode}
              cam={windCam}
              onCam={setWindCam}
            />
          )}
          {view === 'strategy' && (
            <Strategy
              laps={laps}
              onLaps={setLaps}
              plans={plans}
              onPlans={setPlans}
              weather={weather}
              onWeather={setWeather}
              setup={setup}
              onOptimize={optimize}
            />
          )}
        </main>

        <aside>
          <LiveTelemetry />
        </aside>
      </div>
    </div>
  );
}
