import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import CarModel from '../ui/CarModel';
import ChartBox from '../ui/Charts';
import { Setup } from '../sim/types';
import { downforce, dragForce, frontShare, clCoef, cdCoef } from '../sim/physics';

export type WindMode = 'particles' | 'streamlines' | 'smoke';
export type WindCam = 'front' | 'side' | 'top' | 'iso';

const CAMS: Record<WindCam, [number, number, number]> = {
  front: [12, 1.2, 0],
  side: [0, 1.5, 12],
  top: [0, 14, 0.01],
  iso: [7, 5, 8],
};

// Air flows around a sphere-shaped body. The sphere's radius grows with total wing,
// so more wing visibly widens the flow disturbance.
function bodyRadius(setup: Setup) {
  return 2.0 + 0.012 * (setup.frontWing + setup.rearWing);
}

// Potential-flow velocity around a sphere, normalized so free stream = 1 in +x.
function flow(x: number, y: number, z: number, R: number, out: number[]) {
  const r2 = x * x + y * y + z * z;
  const r = Math.sqrt(r2);
  const r3 = r * r * r;
  const r5 = r3 * r2;
  const k = (R * R * R) / 2;
  out[0] = 1 + k * (1 / r3 - (3 * x * x) / r5);
  out[1] = k * (-(3 * x * y) / r5);
  out[2] = k * (-(3 * x * z) / r5);
}

const SPEED_COLOR_LO = new THREE.Color('#3aa0ff');
const SPEED_COLOR_HI = new THREE.Color('#ff3b3b');

function Particles({ count, wind, R, size, smoke }: { count: number; wind: number; R: number; size: number; smoke: boolean }) {
  const geomRef = useRef<THREE.BufferGeometry>(null);
  const data = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = -14 + Math.random() * 28;
      pos[i * 3 + 1] = -4 + Math.random() * 8;
      pos[i * 3 + 2] = -4 + Math.random() * 8;
    }
    return { pos, col };
  }, [count]);
  const tmp = useMemo(() => [0, 0, 0], []);
  const c = useMemo(() => new THREE.Color(), []);

  useFrame((_, dt) => {
    const h = Math.min(dt, 0.05);
    const U = wind / 25; // scene units per second
    const { pos, col } = data;
    for (let i = 0; i < count; i++) {
      const ix = i * 3;
      const x = pos[ix];
      const y = pos[ix + 1];
      const z = pos[ix + 2];
      flow(x, y, z, R, tmp);
      const sx = tmp[0];
      const sy = tmp[1];
      const sz = tmp[2];
      const speed = Math.sqrt(sx * sx + sy * sy + sz * sz);
      pos[ix] = x + sx * U * h;
      pos[ix + 1] = y + sy * U * h;
      pos[ix + 2] = z + sz * U * h;
      const r = Math.sqrt(x * x + y * y + z * z);
      if (pos[ix] > 14 || r < R * 1.03 || Math.abs(pos[ix + 1]) > 6 || Math.abs(pos[ix + 2]) > 6) {
        pos[ix] = -14;
        pos[ix + 1] = -4 + Math.random() * 8;
        pos[ix + 2] = -4 + Math.random() * 8;
      }
      const t = Math.min(1, Math.max(0, (speed - 0.6) / 1.2));
      c.copy(SPEED_COLOR_LO).lerp(SPEED_COLOR_HI, t);
      col[ix] = c.r;
      col[ix + 1] = c.g;
      col[ix + 2] = c.b;
    }
    if (geomRef.current) {
      geomRef.current.attributes.position.needsUpdate = true;
      geomRef.current.attributes.color.needsUpdate = true;
    }
  });

  return (
    <points>
      <bufferGeometry ref={geomRef}>
        <bufferAttribute attach="attributes-position" args={[data.pos, 3]} />
        <bufferAttribute attach="attributes-color" args={[data.col, 3]} />
      </bufferGeometry>
      <pointsMaterial
        vertexColors={!smoke}
        color={smoke ? '#d5dde8' : undefined}
        size={size}
        sizeAttenuation
        transparent
        opacity={smoke ? 0.35 : 0.9}
        depthWrite={false}
      />
    </points>
  );
}

// Streamlines are traced once per body shape, then colored by a fixed ramp.
function Streamlines({ R }: { R: number }) {
  const lines = useMemo(() => {
    const out: [number, number, number][][] = [];
    const tmp = [0, 0, 0];
    for (let yi = -2; yi <= 2; yi += 1) {
      for (let zi = -3; zi <= 3; zi += 1.5) {
        const pts: [number, number, number][] = [];
        let x = -14;
        let y = yi * 0.9;
        let z = zi * 0.9;
        for (let s = 0; s < 260; s++) {
          pts.push([x, y, z]);
          flow(x, y, z, R, tmp);
          const m = Math.hypot(tmp[0], tmp[1], tmp[2]);
          x += (tmp[0] / m) * 0.12;
          y += (tmp[1] / m) * 0.12;
          z += (tmp[2] / m) * 0.12;
          if (x > 14 || Math.hypot(x, y, z) < R * 1.02) break;
        }
        if (pts.length > 2) out.push(pts);
      }
    }
    return out;
  }, [R]);
  return (
    <>
      {lines.map((pts, i) => (
        <Line key={i} points={pts} color="#7fd6ff" lineWidth={1} transparent opacity={0.8} />
      ))}
    </>
  );
}

function Arrow({ from, dir, len, color }: { from: [number, number, number]; dir: [number, number, number]; len: number; color: string }) {
  const d = new THREE.Vector3(...dir).normalize();
  const end = new THREE.Vector3(...from).addScaledVector(d, len);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  const head = end.clone().addScaledVector(d, -0.15);
  return (
    <group>
      <Line points={[from, [end.x, end.y, end.z]]} color={color} lineWidth={3} />
      <mesh position={head} quaternion={quat}>
        <coneGeometry args={[0.12, 0.3, 12]} />
        <meshStandardMaterial color={color} />
      </mesh>
    </group>
  );
}

function ForceArrows({ setup, wind, R }: { setup: Setup; wind: number; R: number }) {
  const df = downforce(setup, wind);
  const dr = dragForce(setup, wind);
  const dfLen = 0.6 + 2.4 * Math.min(1, df / 30000);
  const drLen = 0.6 + 2.4 * Math.min(1, dr / 20000);
  const top = R + 1.2;
  return (
    <>
      <Arrow from={[0, top, 0]} dir={[0, -1, 0]} len={dfLen} color="#3ddc84" />
      <Arrow from={[R + 1.5, 0, 0]} dir={[-1, 0, 0]} len={drLen} color="#ff3b3b" />
    </>
  );
}

function CameraPreset({ cam }: { cam: WindCam }) {
  const target = useRef(new THREE.Vector3(...CAMS[cam]));
  useEffect(() => {
    target.current.set(...CAMS[cam]);
  }, [cam]);
  useFrame(({ camera }) => {
    const dist = camera.position.distanceTo(target.current);
    if (dist > 0.02) camera.position.lerp(target.current, 0.08);
    camera.lookAt(0, 0, 0);
  });
  return null;
}

interface Props {
  setup: Setup;
  wind: number;
  onWind: (v: number) => void;
  mode: WindMode;
  onMode: (m: WindMode) => void;
  cam: WindCam;
  onCam: (c: WindCam) => void;
}

export default function WindTunnel({ setup, wind, onWind, mode, onMode, cam, onCam }: Props) {
  const R = bodyRadius(setup);
  const df = downforce(setup, wind);
  const dr = dragForce(setup, wind);
  const balance = frontShare(setup) * 100;
  const efficiency = df / Math.max(dr, 1);

  const curve = useMemo(() => {
    const rows: { speed: number; downforce: number; drag: number }[] = [];
    for (let v = 20; v <= 110; v += 5) {
      rows.push({ speed: v * 3.6, downforce: Math.round(downforce(setup, v)), drag: Math.round(dragForce(setup, v)) });
    }
    return rows;
  }, [setup]);

  return (
    <div className="view">
      <div className="toolbar">
        <label className="wind-slider">
          Wind speed <b>{Math.round(wind * 3.6)} km/h</b>
          <input type="range" min={20} max={110} step={1} value={wind} onChange={(e) => onWind(parseFloat(e.target.value))} />
        </label>
        <div className="seg">
          {(['particles', 'streamlines', 'smoke'] as WindMode[]).map((m) => (
            <button key={m} className={mode === m ? 'on' : ''} onClick={() => onMode(m)}>
              {m === 'particles' ? 'Particles' : m === 'streamlines' ? 'Streamlines' : 'Smoke'}
            </button>
          ))}
        </div>
        <div className="seg">
          {(['front', 'side', 'top', 'iso'] as WindCam[]).map((c) => (
            <button key={c} className={cam === c ? 'on' : ''} onClick={() => onCam(c)}>
              {c === 'iso' ? 'Angled' : c[0].toUpperCase() + c.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <div className="readouts">
        <div className="cell"><div className="label">Downforce</div><div className="value">{Math.round(df).toLocaleString()} <span className="unit">N</span></div></div>
        <div className="cell"><div className="label">Drag</div><div className="value">{Math.round(dr).toLocaleString()} <span className="unit">N</span></div></div>
        <div className="cell"><div className="label">Aero balance</div><div className="value">{balance.toFixed(1)} <span className="unit">% front</span></div></div>
        <div className="cell"><div className="label">Downforce per drag</div><div className="value">{efficiency.toFixed(2)}</div></div>
      </div>
      <div className="stage">
        <Canvas camera={{ position: CAMS.iso, fov: 45 }} dpr={[1, 2]}>
          <color attach="background" args={['#0d0e11']} />
          <ambientLight intensity={0.6} />
          <directionalLight position={[6, 10, 6]} intensity={1} />
          <CarModel />
          {mode === 'particles' && <Particles count={900} wind={wind} R={R} size={0.12} smoke={false} />}
          {mode === 'smoke' && <Particles count={320} wind={wind} R={R} size={0.35} smoke />}
          {mode === 'streamlines' && <Streamlines R={R} />}
          <ForceArrows setup={setup} wind={wind} R={R} />
          <CameraPreset cam={cam} />
          <OrbitControls makeDefault enablePan={false} />
        </Canvas>
        <div className="stage-hint">Air speed colors the flow: blue is slow, red is fast. Green arrow: downforce. Red arrow: drag.</div>
      </div>
      <div className="graphs">
        <ChartBox
          title="Downforce and drag against speed (N)"
          data={curve}
          xKey="speed"
          xLabel="Speed (km/h)"
          series={[
            { key: 'downforce', label: 'Downforce', color: '#3ddc84' },
            { key: 'drag', label: 'Drag', color: '#ff3b3b' },
          ]}
        />
      </div>
    </div>
  );
}
