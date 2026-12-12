import { Html, OrbitControls, Stars } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatMs } from "../format.js";
import { useReducedMotion } from "../hooks/useReducedMotion.js";
import { STATE_LABELS } from "./StatusBadge.jsx";

// The scope panel stays dark in both themes, so these are fixed.
const COLORS = { up: "#5EE6B8", down: "#FF6B6B", paused: "#7C86A8", pending: "#8B9DFF" };
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Orbit radius grows with latency on a log scale: slow services sit farther out. */
function radiusFor(avgMs, index) {
  const ms = Math.min(Math.max(avgMs ?? 200, 20), 4000);
  const t = Math.log(ms / 20) / Math.log(4000 / 20);
  return 1.9 + t * 2.6 + (index % 3) * 0.16;
}

function Core({ animate }) {
  const shell = useRef();
  useFrame((_, dt) => {
    if (!animate) return;
    shell.current.rotation.y += dt * 0.12;
    shell.current.rotation.x += dt * 0.05;
  });
  return (
    <group>
      <mesh ref={shell}>
        <icosahedronGeometry args={[0.95, 1]} />
        <meshBasicMaterial color="#8B9DFF" wireframe transparent opacity={0.45} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.58, 48, 48]} />
        <meshStandardMaterial color="#202a66" emissive="#3a4bb8" emissiveIntensity={0.7} roughness={0.35} />
      </mesh>
    </group>
  );
}

function SatelliteBody({ state }) {
  switch (state) {
    case "up":
      return <sphereGeometry args={[0.2, 32, 32]} />;
    case "down":
      return <icosahedronGeometry args={[0.27, 0]} />;
    case "paused":
      return <torusGeometry args={[0.17, 0.06, 12, 36]} />;
    default:
      return <octahedronGeometry args={[0.22, 0]} />;
  }
}

function Satellite({ sat, index, animate, interactive, active, onHover, onSelect }) {
  const radius = radiusFor(sat.avgMs, index);
  const phase = index * GOLDEN_ANGLE;
  const tilt = ((index % 5) - 2) * 0.09;
  const speed = 0.55 / Math.sqrt(radius);
  const color = COLORS[sat.state] ?? COLORS.pending;
  const holder = useRef();
  const body = useRef();
  const angle = useRef(phase);

  useFrame((state, dt) => {
    if (!animate) return;
    if (sat.state !== "paused") angle.current += dt * speed;
    holder.current.position.set(Math.cos(angle.current) * radius, 0, Math.sin(angle.current) * radius);
    body.current.rotation.x += dt * 0.7;
    body.current.rotation.y += dt * 0.9;
    if (sat.state === "down") body.current.scale.setScalar(1 + Math.sin(state.clock.elapsedTime * 5 + index) * 0.14);
  });

  const handlers = interactive
    ? {
        onPointerOver: (e) => {
          e.stopPropagation();
          onHover(sat.id);
        },
        onPointerOut: () => onHover(null),
        onClick: (e) => {
          e.stopPropagation();
          onSelect?.(sat.id);
        },
      }
    : {};

  return (
    <group rotation={[tilt, 0, tilt / 2]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[radius, 0.006, 6, 180]} />
        <meshBasicMaterial color={color} transparent opacity={active ? 0.7 : 0.18} />
      </mesh>
      <group ref={holder} position={[Math.cos(phase) * radius, 0, Math.sin(phase) * radius]}>
        <mesh ref={body} scale={active ? 1.35 : 1} {...handlers}>
          <SatelliteBody state={sat.state} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={sat.state === "paused" ? 0.15 : 0.55}
            wireframe={sat.state === "pending"}
            flatShading={sat.state === "down"}
            roughness={0.3}
          />
        </mesh>
        {active && (
          <Html center position={[0, 0.55, 0]} className="orbit-label" zIndexRange={[20, 0]}>
            <strong>{sat.name}</strong>
            <span>
              {STATE_LABELS[sat.state]}
              {sat.avgMs != null && `, ${formatMs(sat.avgMs)} avg`}
            </span>
          </Html>
        )}
      </group>
    </group>
  );
}

function hasWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * 3D view of monitors as satellites around a core. Shape encodes state (sphere up,
 * faceted shard down, ring paused, wire octahedron pending) and orbit radius encodes
 * average latency. Purely a visual summary: every monitor is also listed as text.
 */
export default function Orbit({ satellites, onSelect, interactive = true, className = "" }) {
  const reducedMotion = useReducedMotion();
  const [hovered, setHovered] = useState(null);
  const webgl = useMemo(() => hasWebGL(), []);
  const animate = !reducedMotion;

  useEffect(() => {
    document.body.style.cursor = hovered ? "pointer" : "";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hovered]);

  if (!webgl) return <div className={`orbit orbit-fallback ${className}`}>3D view needs WebGL, which this browser has turned off.</div>;

  return (
    <div className={`orbit ${className}`} aria-hidden="true">
      <Canvas
        camera={{ position: [0, 3.6, 8.6], fov: 46 }}
        dpr={[1, 2]}
        frameloop={animate ? "always" : "demand"}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={0.35} />
        <pointLight position={[0, 0, 0]} intensity={18} color="#8B9DFF" distance={12} />
        <directionalLight position={[5, 8, 4]} intensity={1.1} />
        <Stars radius={40} depth={20} count={900} factor={2.2} saturation={0} fade speed={animate ? 0.4 : 0} />
        <Core animate={animate} />
        {satellites.map((sat, index) => (
          <Satellite
            key={sat.id}
            sat={sat}
            index={index}
            animate={animate}
            interactive={interactive}
            active={hovered === sat.id}
            onHover={setHovered}
            onSelect={onSelect}
          />
        ))}
        <OrbitControls
          enablePan={false}
          enableZoom={false}
          autoRotate={animate}
          autoRotateSpeed={0.35}
          minPolarAngle={0.5}
          maxPolarAngle={1.45}
        />
      </Canvas>
    </div>
  );
}
