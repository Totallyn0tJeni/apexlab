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
  body: '#2b3038',
  accent: '#d7261e',
  carbon: '#343a43',
  tire: '#121212',
  rim: '#c9ccd2',
  metal: '#9aa0aa',
  helmet: '#f2f2f2',
  visor: '#101820',
  floor: '#1f2228',
  white: '#f4f4f4',
  intake: '#0c0d10',
};

// Rotations that turn a cylinder's axis to point along x (nose at +x side = top of the cylinder).
const Y_TO_X_NOSE = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2));
// Rotation for a cylinder whose axis runs across the car (along z), used for wheels and discs.
const Z_TO_Y = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));

interface ShapeProps {
  id?: string;
  kind: 'box' | 'cyl' | 'sphere' | 'torus';
  args: number[];
  pos: V3;
  quat?: THREE.Quaternion;
  color: string;
  rough?: number;
}

function Shape({ id, kind, args, pos, quat, color, rough = 0.3 }: ShapeProps) {
  const { selected, onSelect, interactive } = useContext(CarCtx);
  const [hover, setHover] = useState(false);
  const clickable = !!id && interactive;
  const active = clickable && (selected === id || hover);
  return (
    <mesh
      position={pos}
      quaternion={quat}
      castShadow
      receiveShadow
      onClick={clickable ? (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onSelect?.(id!); } : undefined}
      onPointerOver={clickable ? (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; } : undefined}
      onPointerOut={clickable ? () => { setHover(false); document.body.style.cursor = 'auto'; } : undefined}
    >
      {kind === 'box' && <boxGeometry args={args as [number, number, number]} />}
      {kind === 'cyl' && <cylinderGeometry args={args as [number, number, number, number]} />}
      {kind === 'sphere' && <sphereGeometry args={args as [number, number, number]} />}
      {kind === 'torus' && <torusGeometry args={args as [number, number, number, number, number]} />}
      <meshStandardMaterial
        color={color}
        emissive={active ? '#ff3b3b' : '#000000'}
        emissiveIntensity={active ? 0.35 : 0}
        roughness={rough}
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
  return <Shape id={id} kind="cyl" args={[0.025, 0.025, len, 8]} pos={mid} quat={quat} color={COLORS.metal} />;
}

// A wheel: a slick tire, a rim with a hub, and a brake disc on the inboard side.
function Wheel({ x, z, width, radius }: { x: number; z: number; width: number; radius: number }) {
  const side = z > 0 ? 1 : -1;
  const rimR = radius * 0.62;
  return (
    <group>
      <Shape id="tires" kind="cyl" args={[radius, radius, width, 28]} pos={[x, radius, z]} quat={Z_TO_Y} color={COLORS.tire} rough={0.8} />
      <Shape id="tires" kind="cyl" args={[rimR, rimR, width + 0.02, 20]} pos={[x, radius, z]} quat={Z_TO_Y} color={COLORS.rim} rough={0.3} />
      <Shape id="tires" kind="cyl" args={[rimR * 0.45, rimR * 0.45, width + 0.04, 14]} pos={[x, radius, z]} quat={Z_TO_Y} color={COLORS.carbon} />
      <Shape id="brakes" kind="cyl" args={[radius * 0.62, radius * 0.62, 0.06, 24]} pos={[x, radius, z - side * (width / 2 + 0.02)]} quat={Z_TO_Y} color={COLORS.metal} rough={0.35} />
      <Strut id="suspension" a={[x * 0.55, 0.62, z * 0.42]} b={[x, radius, z - side * 0.1]} />
    </group>
  );
}

// Fictional car drawn to look like a Formula One car. Nose points along +x.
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
      {/* Monocoque, nose and engine cover (not selectable) */}
      <Shape kind="box" args={[2.4, 0.42, 0.5]} pos={[-0.25, 0.55, 0]} color={COLORS.body} />
      <Shape kind="cyl" args={[0.14, 0.26, 1.05, 20]} pos={[1.55, 0.42, 0]} quat={Y_TO_X_NOSE} color={COLORS.body} />
      <Shape kind="cyl" args={[0.1, 0.12, 0.25, 16]} pos={[2.2, 0.4, 0]} quat={Y_TO_X_NOSE} color={COLORS.body} />
      <Shape kind="box" args={[1.4, 0.4, 0.42]} pos={[-1.05, 0.88, 0]} color={COLORS.body} />
      {/* Airbox intake and engine cover, with a dark inlet */}
      <Shape kind="cyl" args={[0.2, 0.22, 0.5, 20]} pos={[0.15, 1.2, 0]} color={COLORS.body} />
      <Shape kind="cyl" args={[0.13, 0.13, 0.04, 20]} pos={[0.15, 1.46, 0]} color={COLORS.intake} />
      {/* Cockpit opening and driver */}
      <Shape kind="box" args={[0.9, 0.12, 0.34]} pos={[0.2, 0.8, 0]} color={COLORS.intake} />
      <Shape kind="sphere" args={[0.16, 18, 14]} pos={[0.05, 1.1, 0]} color={COLORS.helmet} rough={0.25} />
      <Shape kind="box" args={[0.2, 0.09, 0.22]} pos={[0.13, 1.1, 0]} color={COLORS.visor} rough={0.15} />
      {/* Halo: an arch that guards the driver's head */}
      <Shape kind="torus" args={[0.36, 0.028, 8, 28, Math.PI]} pos={[0.3, 0.92, 0]} color={COLORS.carbon} rough={0.3} />
      {/* Racing number roundel on the engine cover */}
      <Shape kind="cyl" args={[0.13, 0.13, 0.02, 24]} pos={[-0.7, 1.0, 0.2]} quat={Z_TO_Y} color={COLORS.white} />
      {/* Team stripe along the nose */}
      <Shape kind="box" args={[1.9, 0.04, 0.5]} pos={[0.8, 0.46, 0]} color={COLORS.accent} />

      {/* Floor and diffuser */}
      <Shape id="floor" kind="box" args={[3.7, 0.06, 1.35]} pos={[0, 0.18, 0]} color={COLORS.floor} rough={0.6} />
      <Shape id="floor" kind="box" args={[0.6, 0.12, 1.1]} pos={[-1.75, 0.24, 0]} color={COLORS.carbon} />

      {/* Sidepods with inlets and a red livery stripe */}
      <Shape id="sidepods" kind="box" args={[1.8, 0.46, 0.42]} pos={[-0.35, 0.5, 0.72]} color={COLORS.body} />
      <Shape id="sidepods" kind="box" args={[1.8, 0.46, 0.42]} pos={[-0.35, 0.5, -0.72]} color={COLORS.body} />
      <Shape id="sidepods" kind="box" args={[0.5, 0.34, 0.06]} pos={[0.45, 0.5, 0.94]} color={COLORS.intake} />
      <Shape id="sidepods" kind="box" args={[0.5, 0.34, 0.06]} pos={[0.45, 0.5, -0.94]} color={COLORS.intake} />
      <Shape id="sidepods" kind="box" args={[1.8, 0.05, 0.03]} pos={[-0.35, 0.56, 0.94]} color={COLORS.accent} />
      <Shape id="sidepods" kind="box" args={[1.8, 0.05, 0.03]} pos={[-0.35, 0.56, -0.94]} color={COLORS.accent} />

      {/* Front wing: a main plane, two flaps and endplates */}
      <group>
        <Shape id="frontWing" kind="box" args={[0.32, 0.03, 2.0]} pos={[2.42, 0.18, 0]} color={COLORS.carbon} />
        <Shape id="frontWing" kind="box" args={[0.24, 0.03, 1.9]} pos={[2.26, 0.23, 0]} color={COLORS.carbon} />
        <Shape id="frontWing" kind="box" args={[0.18, 0.03, 1.8]} pos={[2.12, 0.28, 0]} color={COLORS.carbon} />
        <Shape id="frontWing" kind="box" args={[0.4, 0.22, 0.03]} pos={[2.3, 0.3, 1.0]} color={COLORS.accent} />
        <Shape id="frontWing" kind="box" args={[0.4, 0.22, 0.03]} pos={[2.3, 0.3, -1.0]} color={COLORS.accent} />
        <Shape id="frontWing" kind="box" args={[0.06, 0.02, 0.4]} pos={[2.42, 0.14, 1.05]} color={COLORS.carbon} />
        <Shape id="frontWing" kind="box" args={[0.06, 0.02, 0.4]} pos={[2.42, 0.14, -1.05]} color={COLORS.carbon} />
      </group>

      {/* Rear wing: upper and lower planes with a DRS-style flap, endplates and a pylon */}
      <group>
        <Shape id="rearWing" kind="box" args={[0.46, 0.06, 1.7]} pos={[-2.0, 1.32, 0]} color={COLORS.carbon} />
        <Shape id="rearWing" kind="box" args={[0.36, 0.05, 1.7]} pos={[-1.82, 1.46, 0]} color={COLORS.carbon} />
        <Shape id="rearWing" kind="box" args={[0.12, 0.6, 0.12]} pos={[-1.94, 0.98, 0]} color={COLORS.carbon} />
        <Shape id="rearWing" kind="box" args={[0.6, 0.52, 0.04]} pos={[-2.02, 1.15, 0.87]} color={COLORS.accent} />
        <Shape id="rearWing" kind="box" args={[0.6, 0.52, 0.04]} pos={[-2.02, 1.15, -0.87]} color={COLORS.accent} />
      </group>

      {/* Wheels: narrower front tires, wider rear tires */}
      <Wheel x={1.65} z={0.98} width={0.34} radius={0.33} />
      <Wheel x={1.65} z={-0.98} width={0.34} radius={0.33} />
      <Wheel x={-1.5} z={1.02} width={0.4} radius={0.36} />
      <Wheel x={-1.5} z={-1.02} width={0.4} radius={0.36} />
    </CarCtx.Provider>
  );
}

export const PART_IDS = Object.keys(PART_INFO);
