import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

function Sphere({ color = '#BFFF00' }: { color?: string }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  useFrame((state) => {
    const time = state.clock.elapsedTime;
    if (meshRef.current) {
      meshRef.current.rotation.y += 0.002;
    }
    if (lightRef.current) {
      lightRef.current.position.x = Math.sin(time * 0.5) * 3;
      lightRef.current.position.z = Math.cos(time * 0.5) * 3;
    }
  });

  return (
    <>
      <ambientLight intensity={0.1} />
      <pointLight ref={lightRef} position={[3, 2, 3]} intensity={20} color={color} distance={10} />
      <pointLight position={[-3, -2, -3]} intensity={10} color="#00F0FF" distance={10} />
      <mesh ref={meshRef}>
        <sphereGeometry args={[1.2, 64, 64]} />
        <meshPhysicalMaterial
          color="#111111"
          metalness={1.0}
          roughness={0.1}
          emissive={color}
          emissiveIntensity={0.2}
          clearcoat={1.0}
          clearcoatRoughness={0.1}
        />
      </mesh>
    </>
  );
}

export default function MetallicSphere({ color }: { color?: string }) {
  return (
    <div className="w-full h-48">
      <Canvas camera={{ position: [0, 0, 4], fov: 45 }} dpr={[1, 2]}>
        <Sphere color={color} />
      </Canvas>
    </div>
  );
}
