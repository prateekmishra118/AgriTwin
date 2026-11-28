import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import type { Mesh, Points } from 'three';
import type { EnvironmentSnapshot, PlotSnapshot } from '@/types/api';
import { CROP_LABEL, plotVisualState } from '@/utils/status';

interface Farm3DProps {
  plots: PlotSnapshot[];
  environment: EnvironmentSnapshot;
  selectedId: string | null;
  onSelect: (plot: PlotSnapshot) => void;
}

const COLORS = { healthy: '#2e7d4a', warning: '#c98a0b', critical: '#b3261e' };
const SPACING = 4.2;

function PlotBlock({ plot, x, z, selected, onSelect }: { plot: PlotSnapshot; x: number; z: number; selected: boolean; onSelect: () => void }) {
  const visual = plotVisualState(plot);
  const height = 0.35 + (plot.state.soilMoisture / 100) * 1.4;
  const dropRef = useRef<Mesh>(null);

  useFrame(({ clock }) => {
    if (dropRef.current) dropRef.current.position.y = height + 1.1 + Math.sin(clock.elapsedTime * 4) * 0.25;
  });

  return (
    <group position={[x, 0, z]}>
      <mesh
        position={[0, height / 2, 0]}
        scale={selected ? [1.05, 1, 1.05] : [1, 1, 1]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <boxGeometry args={[3.6, height, 3.6]} />
        <meshStandardMaterial color={COLORS[visual]} emissive={selected ? COLORS[visual] : '#000000'} emissiveIntensity={selected ? 0.35 : 0} />
      </mesh>
      {plot.irrigation.isIrrigating && (
        <mesh ref={dropRef} position={[0, height + 1.1, 0]}>
          <coneGeometry args={[0.3, 0.7, 12]} />
          <meshStandardMaterial color="#1c6ba5" />
        </mesh>
      )}
      <Html position={[0, height + 0.5, 0]} center distanceFactor={11} style={{ pointerEvents: 'none' }}>
        <div style={{ background: 'rgba(255,255,255,0.9)', border: '1px solid #c8d0c9', padding: '1px 6px', fontSize: 11, whiteSpace: 'nowrap', fontFamily: 'sans-serif' }}>
          <strong>{plot.code}</strong> {plot.crop ? CROP_LABEL[plot.crop.cropType] : ''} · {plot.state.soilMoisture.toFixed(0)}%
        </div>
      </Html>
    </group>
  );
}

function Rain({ intensity }: { intensity: number }) {
  const ref = useRef<Points>(null);
  const positions = useMemo(() => {
    const arr = new Float32Array(300 * 3);
    for (let i = 0; i < 300; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 16;
      arr[i * 3 + 1] = Math.random() * 8;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 12;
    }
    return arr;
  }, []);

  useFrame((_, delta) => {
    const points = ref.current;
    if (!points) return;
    const attr = points.geometry.getAttribute('position');
    for (let i = 0; i < attr.count; i++) {
      let y = attr.getY(i) - delta * (6 + intensity);
      if (y < 0) y = 8;
      attr.setY(i, y);
    }
    attr.needsUpdate = true;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={300} array={positions} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial color="#1c6ba5" size={0.08} />
    </points>
  );
}

export default function Farm3D({ plots, environment, selectedId, onSelect }: Farm3DProps) {
  const cols = Math.max(1, ...plots.map((p) => p.colIndex + 1));
  const rows = Math.max(1, ...plots.map((p) => p.rowIndex + 1));

  return (
    <div style={{ height: 460, background: '#dfe8df' }} data-testid="farm-3d">
      <Canvas camera={{ position: [0, 9, 10], fov: 45 }}>
        <ambientLight intensity={0.7} />
        <directionalLight position={[6, 10, 4]} intensity={0.9} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
          <planeGeometry args={[cols * SPACING + 2, rows * SPACING + 2]} />
          <meshStandardMaterial color="#a9b8a6" />
        </mesh>
        {plots.map((plot) => (
          <PlotBlock
            key={plot.id}
            plot={plot}
            x={(plot.colIndex - (cols - 1) / 2) * SPACING}
            z={(plot.rowIndex - (rows - 1) / 2) * SPACING}
            selected={plot.id === selectedId}
            onSelect={() => onSelect(plot)}
          />
        ))}
        {environment.rainRateMmPerHour > 0 && <Rain intensity={environment.rainRateMmPerHour} />}
        <OrbitControls enablePan={false} maxPolarAngle={Math.PI / 2.2} minDistance={6} maxDistance={20} />
      </Canvas>
    </div>
  );
}
