import { Canvas, useFrame } from "@react-three/fiber";
import { Float, MeshDistortMaterial, Environment } from "@react-three/drei";
import { useRef } from "react";
import type { Mesh } from "three";
import { useSceneSettings } from "@/lib/scene-settings";

function FloatingShape({
  position,
  color,
  geometry,
  speed = 1,
  scale = 1,
}: {
  position: [number, number, number];
  color: string;
  geometry: "sphere" | "box" | "torus" | "torusKnot" | "icosa";
  speed?: number;
  scale?: number;
}) {
  const ref = useRef<Mesh>(null);
  useFrame((state) => {
    if (!ref.current) return;
    ref.current.rotation.x = state.clock.elapsedTime * 0.15 * speed;
    ref.current.rotation.y = state.clock.elapsedTime * 0.2 * speed;
  });

  return (
    <Float speed={1.2 * speed} rotationIntensity={0.6} floatIntensity={1.4}>
      <mesh ref={ref} position={position} scale={scale}>
        {geometry === "sphere" && <sphereGeometry args={[1, 64, 64]} />}
        {geometry === "box" && <boxGeometry args={[1.4, 1.4, 1.4]} />}
        {geometry === "torus" && <torusGeometry args={[1, 0.35, 32, 100]} />}
        {geometry === "torusKnot" && <torusKnotGeometry args={[0.8, 0.28, 128, 32]} />}
        {geometry === "icosa" && <icosahedronGeometry args={[1.1, 0]} />}
        <MeshDistortMaterial
          color={color}
          speed={1.5}
          distort={0.25}
          roughness={0.4}
          metalness={0.15}
        />
      </mesh>
    </Float>
  );
}

export default function Scene() {
  const { intensity, speed } = useSceneSettings();
  const allShapes: Array<{
    position: [number, number, number];
    color: string;
    geometry: "sphere" | "box" | "torus" | "torusKnot" | "icosa";
    speed?: number;
    scale?: number;
  }> = [
    { position: [-4, 1.5, -1], color: "#c9a98a", geometry: "sphere", scale: 1.1 },
    { position: [4.5, -1, -2], color: "#a08770", geometry: "torusKnot", speed: 0.8, scale: 0.9 },
    { position: [-3, -2, -3], color: "#d4c4a8", geometry: "icosa", speed: 1.2, scale: 0.8 },
    { position: [3.5, 2.5, -4], color: "#8b7355", geometry: "torus", speed: 0.6, scale: 0.7 },
    { position: [0, -3, -5], color: "#e0d4ba", geometry: "sphere", speed: 0.9, scale: 1.3 },
    { position: [-5.5, 0, -6], color: "#b89a78", geometry: "box", speed: 0.7, scale: 0.6 },
    { position: [5, 0.5, -7], color: "#d8c4a0", geometry: "icosa", speed: 1.1, scale: 0.9 },
  ];
  // intensity 0..1 controls how many shapes render (min 1)
  const count = Math.max(1, Math.round(allShapes.length * Math.max(0.05, intensity)));
  const shapes = allShapes.slice(0, count);

  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 9], fov: 50 }}
      gl={{ antialias: true, alpha: true }}
      style={{ width: "100%", height: "100%" }}
    >
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 5, 5]} intensity={1.1} color="#f5e6c8" />
      <directionalLight position={[-5, -3, -2]} intensity={0.4} color="#c9b99a" />

      {shapes.map((s, i) => (
        <FloatingShape
          key={i}
          position={s.position}
          color={s.color}
          geometry={s.geometry}
          speed={(s.speed ?? 1) * speed}
          scale={s.scale}
        />
      ))}

      <Environment preset="sunset" />
    </Canvas>
  );
}