import { useRef, useEffect, useState, useMemo } from 'react';
import { Canvas, useFrame, createPortal } from '@react-three/fiber';
import { RoundedBox, Environment } from '@react-three/drei';
import * as THREE from 'three';

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const fragmentShader = `
  precision highp float;
  uniform float u_time;
  uniform vec2 u_res;
  uniform float u_speed;
  uniform float u_scrollOffset;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1;
    i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
    m = m*m;
    m = m*m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  float fbm(vec2 p) {
    float sum = 0.0;
    float amp = 1.0;
    float freq = 1.0;
    for (int i = 0; i < 5; i++) {
      sum += amp * snoise(p * freq);
      freq *= 2.0;
      amp *= 0.5;
    }
    return sum;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / u_res;
    float aspect = u_res.x / u_res.y;
    vec2 tUv = vec2(uv.x * aspect, uv.y);
    float time = u_time * u_speed + u_scrollOffset;
    vec2 q = vec2(0.);
    q.x = fbm(tUv + vec2(time * 0.05, time * 0.08));
    q.y = fbm(tUv + vec2(1.0));
    vec2 r = vec2(0.);
    r.x = fbm(tUv + 1.0*q + vec2(1.7,9.2)+ 0.15*time);
    r.y = fbm(tUv + 1.0*q + vec2(8.3,2.8)+ 0.126*time);
    float f = fbm(tUv + r);
    vec3 colorLow = vec3(0.04, 0.04, 0.06);
    vec3 colorMid = vec3(0.12, 0.08, 0.16);
    vec3 colorHigh = vec3(0.15, 0.15, 0.2);
    vec3 color = mix(colorLow, colorMid, clamp(f*f*2.0, 0.0, 1.0));
    color = mix(color, colorHigh, clamp(length(q), 0.0, 1.0));
    color += vec3(0.75, 1.0, 0.0) * pow(f, 8.0) * 0.8;
    gl_FragColor = vec4(color, 1.0);
  }
`;

function InnerScreen() {
  const meshRef = useRef<THREE.Mesh>(null);
  const shaderRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      u_time: { value: 0 },
      u_res: { value: new THREE.Vector2(512, 512) },
      u_speed: { value: 0.3 },
      u_scrollOffset: { value: 0 },
    }),
    []
  );

  useFrame((state) => {
    if (shaderRef.current) {
      shaderRef.current.uniforms.u_time.value = state.clock.elapsedTime;
    }
  });

  return (
    <>
      <pointLight position={[1, 2, 0]} intensity={15} color="#BFFF00" distance={4} />
      <pointLight position={[-1, -1, 1]} intensity={10} color="#00F0FF" distance={3} />
      <mesh ref={meshRef}>
        <planeGeometry args={[3.5, 3.5]} />
        <shaderMaterial
          ref={shaderRef}
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
          uniforms={uniforms}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}

function Cube() {
  const meshRef = useRef<THREE.Mesh>(null);
  const groupRef = useRef<THREE.Group>(null);
  const innerGroupRef = useRef<THREE.Group>(null);
  const mouseTarget = useRef({ x: 0, y: 0 });

  const glassMaterial = useMemo(() => {
    const mat = new THREE.MeshPhysicalMaterial({
      transmission: 1,
      thickness: 1.2,
      roughness: 0.05,
      metalness: 0.1,
      ior: 1.9,
      color: new THREE.Color('#ffffff'),
      transparent: true,
      opacity: 1,
    });
    return mat;
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      mouseTarget.current.x = (e.clientX / window.innerWidth - 0.5) * 0.8;
      mouseTarget.current.y = (e.clientY / window.innerHeight - 0.5) * 0.4;
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  useFrame((_state, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.1;
      groupRef.current.rotation.x = THREE.MathUtils.damp(
        groupRef.current.rotation.x,
        mouseTarget.current.y * 0.3,
        4,
        delta
      );
      groupRef.current.rotation.y = THREE.MathUtils.damp(
        groupRef.current.rotation.y,
        groupRef.current.rotation.y + mouseTarget.current.x * 0.2,
        4,
        delta
      );
    }
  });

  const [innerScene] = useState(() => new THREE.Scene());

  return (
    <group ref={groupRef}>
      <mesh ref={meshRef} material={glassMaterial}>
        <RoundedBox args={[2.2, 2.2, 2.2]} radius={0.05} smoothness={8} />
      </mesh>
      <group ref={innerGroupRef} scale={0.98}>
        {createPortal(<InnerScreen />, innerScene)}
      </group>
    </group>
  );
}

export default function GlassDataCube() {
  return (
    <div className="w-full h-full">
      <Canvas
        camera={{ position: [0, 0, 5], fov: 45 }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        }}
        dpr={[1, 2]}
      >
        <ambientLight intensity={0.2} />
        <directionalLight position={[5, 5, 5]} intensity={0.5} />
        <Cube />
        <Environment preset="city" />
      </Canvas>
    </div>
  );
}
