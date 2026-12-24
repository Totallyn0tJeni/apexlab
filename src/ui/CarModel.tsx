import { createContext, useContext, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';

// Original, fictional car built from simple shapes. Parts with an id can be clicked in the Garage.

export const PART_INFO: Record<string, { title: string; text: string }> = {
  frontWing: {
    title: 'Front wing',
    text: 'Makes downforce on the front axle, which helps the car turn in. More angle adds grip but also drag.',
  },
  rearWing: {
    title: 'Rear wing',
    text: 'Adds the most stability and traction out of corners. More angle means more drag, so top speed drops.',
  },
  floor: {
    title: 'Floor',
    text: 'The underside of the car. Its shape guides air to press the car down with less drag than a wing.',
  },
  sidepods: {
    title: 'Sidepods',
    text: 'Hold the cooling radiators and guide air to the back of the car. Their shape trades cooling against drag.',
  },
  suspension: {
    title: 'Suspension',
    text: 'Springs and dampers that keep the tires on the track. Stiff settings react quickly but ride bumps poorly. The model is best near the middle.',
  },
  brakes: {
    title: 'Brakes',
    text: 'Discs and calipers that slow the car. Brake balance decides how much braking goes to the front. Too much front bias locks the front tires.',
  },
  tires: {
    title: 'Tires',
    text: 'The compound sets grip and wear. Soft grips most but wears fastest. Each compound works only in a temperature window, and rain cuts grip, most of all on slicks.',
  },
};

interface Ctx {
  selected: string | null;
  onSelect?: (id: string) => void;
  interactive: boolean;
}
const CarCtx = createContext<Ctx>({ selected: null, interactive: false });

type V3 = [number, number, number];

const COLORS = {
  body: '#1d2026',
  accent: '#d7261e',
  carbon: '#2b2f37',
  tire: '#141414',
  rim: '#c9ccd2',
  metal: '#9aa0aa',
  helmet: '#f2f2f2',
  floor: '#24272e',
};

const Z_TO_Y = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));

interface ShapeProps {
  id?: string;
  kind: 'box' | 'cyl' | 'sphere';
  args: number[];
  pos: V3;
  quat?: THREE.Quaternion;
  color: string;
}

function Shape({ id, kind, args, pos, quat, color }: ShapeProps) {
  const { selected, onSelect, interactive } = useContext(CarCtx);
  const [hover, setHover] = useState(false);
  const clickable = !!id && interactive;
  const active = clickable && (selected === id || hover);
  return (
    <mesh
      position={pos}
      quaternion={quat}
      castShadow
      onClick={clickable ? (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onSelect?.(id!); } : undefined}
      onPointerOver={clickable ? (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; } : undefined}
      onPointerOut={clickable ? () => { setHover(false); document.body.style.cursor = 'auto'; } : undefined}
    >
      {kind === 'box' && <boxGeometry args={args as [number, number, number]} />}
      {kind === 'cyl' && <cylinderGeometry args={args as [number, number, number, number]} />}
      {kind === 'sphere' && <sphereGeometry args={args as [number, number, number]} />}
      <meshStandardMaterial
        color={color}
        emissive={active ? '#ff3b3b' : '#000000'}
        emissiveIntensity={active ? 0.35 : 0}
        roughness={0.45}
        metalness={0.25}
      />
    </mesh>
  );
}

function Strut({ id, a, b }: { id?: string; a: V3; b: V3 }) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const quat = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()), [dir.x, dir.y, dir.z]);
  return <Shape id={id} kind="cyl" args={[0.04, 0.04, len, 8]} pos={mid} quat={quat} color={COLORS.metal} />;
}

function Wheel({ x, z }: { x: number; z: number }) {
  const side = z > 0 ? 1 : -1;
  return (
    <group>
      <Shape id="tires" kind="cyl" args={[0.5, 0.5, 0.42, 24]} pos={[x, 0.5, z]} quat={Z_TO_Y} color={COLORS.tire} />
      <Shape id="tires" kind="cyl" args={[0.3, 0.3, 0.44, 16]} pos={[x, 0.5, z]} quat={Z_TO_Y} color={COLORS.rim} />
      <Shape id="brakes" kind="cyl" args={[0.34, 0.34, 0.08, 20]} pos={[x, 0.5, z - side * 0.18]} quat={Z_TO_Y} color={COLORS.metal} />
      <Strut id="suspension" a={[x * 0.55, 0.62, z * 0.42]} b={[x, 0.5, z - side * 0.1]} />
    </group>
  );
}

// Fictional car. Nose points along +x.
export default function CarModel({
  interactive = false,
  selected = null,
  onSelect,
}: {
  interactive?: boolean;
  selected?: string | null;
  onSelect?: (id: string) => void;
}) {
  return (
    <CarCtx.Provider value={{ selected, onSelect, interactive }}>
      {/* Monocoque and bodywork (not selectable) */}
      <Shape kind="box" args={[2.6, 0.45, 0.9]} pos={[-0.2, 0.6, 0]} color={COLORS.body} />
      <Shape kind="box" args={[1.4, 0.28, 0.45]} pos={[1.55, 0.36, 0]} color={COLORS.body} />
      <Shape kind="box" args={[1.4, 0.45, 0.6]} pos={[-1.1, 0.95, 0]} color={COLORS.body} />
      <Shape kind="box" args={[0.9, 0.3, 0.55]} pos={[0.35, 0.98, 0]} color={COLORS.carbon} />
      <Shape kind="sphere" args={[0.2, 16, 12]} pos={[0.3, 1.25, 0]} color={COLORS.helmet} />
      <Shape kind="box" args={[0.5, 0.2, 0.2]} pos={[0.8, 1.05, 0]} color={COLORS.accent} />

      {/* Floor */}
      <Shape id="floor" kind="box" args={[3.9, 0.06, 1.5]} pos={[0, 0.2, 0]} color={COLORS.floor} />

      {/* Sidepods */}
      <Shape id="sidepods" kind="box" args={[2.0, 0.5, 0.35]} pos={[-0.2, 0.55, 0.8]} color={COLORS.accent} />
      <Shape id="sidepods" kind="box" args={[2.0, 0.5, 0.35]} pos={[-0.2, 0.55, -0.8]} color={COLORS.accent} />

      {/* Front wing */}
      <group>
        <Shape id="frontWing" kind="box" args={[0.45, 0.06, 2.1]} pos={[2.3, 0.3, 0]} color={COLORS.carbon} />
        <Shape id="frontWing" kind="box" args={[0.35, 0.05, 2.1]} pos={[2.1, 0.4, 0]} color={COLORS.carbon} />
        <Shape id="frontWing" kind="box" args={[0.5, 0.35, 0.05]} pos={[2.3, 0.4, 1.07]} color={COLORS.accent} />
        <Shape id="frontWing" kind="box" args={[0.5, 0.35, 0.05]} pos={[2.3, 0.4, -1.07]} color={COLORS.accent} />
      </group>

      {/* Rear wing */}
      <group>
        <Shape id="rearWing" kind="box" args={[0.6, 0.08, 1.9]} pos={[-2.05, 1.5, 0]} color={COLORS.carbon} />
        <Shape id="rearWing" kind="box" args={[0.4, 0.06, 1.9]} pos={[-1.85, 1.66, 0]} color={COLORS.carbon} />
        <Shape id="rearWing" kind="box" args={[0.15, 0.9, 0.15]} pos={[-2.0, 0.9, 0]} color={COLORS.carbon} />
        <Shape id="rearWing" kind="box" args={[0.6, 0.6, 0.05]} pos={[-2.05, 1.3, 0.96]} color={COLORS.accent} />
        <Shape id="rearWing" kind="box" args={[0.6, 0.6, 0.05]} pos={[-2.05, 1.3, -0.96]} color={COLORS.accent} />
      </group>

      {/* Wheels with brakes and suspension */}
      <Wheel x={1.45} z={1.12} />
      <Wheel x={1.45} z={-1.12} />
      <Wheel x={-1.4} z={1.12} />
      <Wheel x={-1.4} z={-1.12} />
    </CarCtx.Provider>
  );
}

export const PART_IDS = Object.keys(PART_INFO);
