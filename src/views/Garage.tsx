import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import CarModel, { PART_INFO } from '../ui/CarModel';

interface Props {
  selected: string | null;
  onSelect: (id: string | null) => void;
}

export default function Garage({ selected, onSelect }: Props) {
  const info = selected ? PART_INFO[selected] : null;
  return (
    <div className="view">
      <div className="stage">
        <Canvas
          camera={{ position: [5, 3, 7], fov: 40 }}
          shadows
          dpr={[1, 2]}
          onPointerMissed={() => onSelect(null)}
        >
          <color attach="background" args={['#0d0e11']} />
          <hemisphereLight args={['#dfe6f2', '#2a2420', 0.7]} />
          <ambientLight intensity={0.35} />
          <directionalLight position={[6, 10, 6]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-far={30} shadow-camera-left={-4} shadow-camera-right={4} shadow-camera-top={4} shadow-camera-bottom={-4} />
          <directionalLight position={[-6, 4, -5]} intensity={0.5} color="#ffd9c7" />
          <pointLight position={[-6, 4, -4]} intensity={0.5} color="#ff7a70" />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
            <planeGeometry args={[40, 40]} />
            <meshStandardMaterial color="#15171b" roughness={0.9} metalness={0} />
          </mesh>
          <CarModel interactive selected={selected} onSelect={onSelect} />
          <OrbitControls makeDefault enablePan={false} minDistance={4} maxDistance={14} />
        </Canvas>
        <div className="stage-hint">Drag to rotate · scroll to zoom · click a part</div>
      </div>
      <div className="graphs">
        {info ? (
          <div className="part-card">
            <div className="label">Selected part</div>
            <h3>{info.title}</h3>
            <p>{info.text}</p>
          </div>
        ) : (
          <div className="part-card muted">
            <p>Click the front wing, rear wing, floor, sidepods, suspension, brakes, or tires to learn what each part does.</p>
          </div>
        )}
      </div>
    </div>
  );
}
