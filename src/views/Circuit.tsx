import { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import CarModel from '../ui/CarModel';
import ChartBox from '../ui/Charts';
import { useLive } from '../ui/useLive';
import { liveSim, downloadTelemetry } from '../sim/live';
import SetupCompare from '../ui/SetupCompare';
import { Setup } from '../sim/types';
import { getTrack } from '../sim/track';

export type CamMode = 'chase' | 'side' | 'top' | 'free';

function lerpAngle(a: number, b: number, t: number) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * t;
}

// Smooth camera: damped position, heading smoothed around corners, and a look-ahead target.
function CameraRig({ mode }: { mode: CamMode }) {
  const { camera } = useThree();
  const smoothH = useRef<number | null>(null);
  const camPos = useRef<THREE.Vector3 | null>(null);
  useFrame((_, dt) => {
    if (mode === 'free') {
      camPos.current = null;
      smoothH.current = null;
      return;
    }
    const st = liveSim.state;
    const h = Math.min(dt, 0.1);
    if (smoothH.current === null) smoothH.current = st.heading;
    smoothH.current = lerpAngle(smoothH.current, st.heading, 1 - Math.exp(-h * 4));
    const H = smoothH.current;
    const fx = Math.cos(H);
    const fz = -Math.sin(H);
    const px = -fz;
    const pz = fx;
    const kmh = st.speed * 3.6;
    const cx = st.x;
    const cz = st.z;
    let target: [number, number, number];
    let look: [number, number, number];
    if (mode === 'chase') {
      const d = 7 + kmh / 40;
      target = [cx - fx * d, 2.5 + kmh / 120, cz - fz * d];
      look = [cx + fx * 3, 0.5, cz + fz * 3];
    } else if (mode === 'side') {
      target = [cx + px * 8, 3, cz + pz * 8];
      look = [cx, 0.5, cz];
    } else {
      target = [cx, 30, cz + 0.01];
      look = [cx, 0.5, cz];
    }
    const goal = new THREE.Vector3(...target);
    if (!camPos.current) camPos.current = goal.clone();
    camPos.current.lerp(goal, 1 - Math.exp(-h * 6));
    camera.position.copy(camPos.current);
    camera.lookAt(look[0], look[1], look[2]);
  });
  return null;
}

// Places the car at its live position each frame, without React re-renders.
function CarFollower() {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const st = liveSim.state;
    g.position.set(st.x, 0, st.z);
    g.rotation.y = st.heading;
  });
  return (
    <group ref={ref}>
      <group scale={0.8}>
        <CarModel />
      </group>
    </group>
  );
}

// Controls read live state, so they live in their own component.
function CircuitControls({ cam, onCam }: { cam: CamMode; onCam: (c: CamMode) => void }) {
  const snap = useLive();
  return (
    <div className="toolbar">
      <button onClick={() => liveSim.togglePause()}>{snap.paused ? 'Resume' : 'Pause'}</button>
      <button onClick={() => liveSim.restart()}>Restart</button>
      <div className="seg">
        {[1, 2, 4].map((m) => (
          <button key={m} className={snap.speedMult === m ? 'on' : ''} onClick={() => liveSim.setSpeedMult(m)}>{m}x</button>
        ))}
      </div>
      <div className="seg">
        {(['chase', 'side', 'top', 'free'] as CamMode[]).map((m) => (
          <button key={m} className={cam === m ? 'on' : ''} onClick={() => onCam(m)}>
            {m === 'chase' ? 'Chase' : m === 'side' ? 'Side' : m === 'top' ? 'Top' : 'Free'}
          </button>
        ))}
      </div>
      <span className="muted lap-readout">Lap {snap.lap}</span>
      <button onClick={downloadTelemetry} title="Saves one row every 0.1 seconds as a comma-separated file. Column list is in the README.">Download telemetry</button>
      <span className="muted lap-readout">Opens in any spreadsheet app. Simulated data.</span>
    </div>
  );
}

function CircuitCharts() {
  const snap = useLive();
  const speedData = snap.history.map((h) => ({ t: h.t, speed: h.speed }));
  const pedalData = snap.history.map((h) => ({ t: h.t, throttle: h.throttle, brake: h.brake }));
  const tireData = snap.history.map((h) => ({ t: h.t, front: h.tFront, rear: h.tRear }));
  return (
    <div className="graphs three">
      <ChartBox title="Speed (km/h)" data={speedData} xKey="t" xLabel="Time (s)" series={[{ key: 'speed', label: 'Speed', color: '#e10600' }]} />
      <ChartBox title="Throttle and braking (%)" data={pedalData} xKey="t" xLabel="Time (s)" yDomain={[0, 100]} series={[
        { key: 'throttle', label: 'Throttle', color: '#3ddc84' },
        { key: 'brake', label: 'Brake', color: '#ff9f1c', dash: '7 4' },
      ]} />
      <ChartBox title="Tire temperatures (°C)" data={tireData} xKey="t" xLabel="Time (s)" series={[
        { key: 'front', label: 'Front', color: '#ffd23f' },
        { key: 'rear', label: 'Rear', color: '#3aa0ff' },
      ]} />
    </div>
  );
}

export default function Circuit({ setup, saved }: { setup: Setup; saved: { A: Setup | null; B: Setup | null } }) {
  const [cam, setCam] = useState<CamMode>('chase');
  const trackPts = useMemo(() => {
    const t = getTrack();
    const pts: [number, number, number][] = [];
    for (let i = 0; i < t.n; i++) pts.push([t.x[i] / 25, 0.02, t.z[i] / 25]);
    pts.push(pts[0]);
    return pts;
  }, []);

  return (
    <div className="view">
      <CircuitControls cam={cam} onCam={setCam} />
      <div className="stage">
        <Canvas camera={{ position: [0, 12, 12], fov: 50 }} shadows dpr={[1, 2]}>
          <color attach="background" args={['#0d0e11']} />
          <ambientLight intensity={0.5} />
          <directionalLight position={[10, 20, 5]} intensity={1.1} castShadow />
          <Line points={trackPts} color="#e10600" lineWidth={3} />
          <CarFollower />
          <CameraRig mode={cam} />
          {cam === 'free' && <OrbitControls makeDefault />}
        </Canvas>
        <div className="stage-hint">Simulated data · fictional track</div>
      </div>
      <CircuitCharts />
      {(saved.A || saved.B) && <SetupCompare current={setup} saved={saved} />}
    </div>
  );
}
