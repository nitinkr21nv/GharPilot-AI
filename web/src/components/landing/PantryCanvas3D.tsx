'use client';

import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { ProductThumb } from '@/components/ProductThumb';

export type PantryStageMode = 'pantry' | 'budget' | 'kirana';

function checkWebGLSupport(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

class CanvasErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function PantryScene({ stage, reducedMotion }: { stage: PantryStageMode; reducedMotion: boolean }) {
  const carouselRef = useRef<THREE.Group>(null);
  const trayRef = useRef<THREE.Mesh>(null);

  const materials = useMemo(
    () => ({
      basketDark: new THREE.MeshStandardMaterial({ color: '#1B5642', roughness: 0.48, metalness: 0.14 }),
      brassRim: new THREE.MeshStandardMaterial({ color: '#C87A19', roughness: 0.35, metalness: 0.65 }),
      creamPaper: new THREE.MeshStandardMaterial({ color: '#F5EFE3', roughness: 0.85, metalness: 0.02 }),
      herbSeal: new THREE.MeshStandardMaterial({ color: '#1E6B52', roughness: 0.5, metalness: 0.05 }),
      glassMilk: new THREE.MeshStandardMaterial({ color: '#EAF4EF', roughness: 0.25, metalness: 0.08 }),
      goldenOil: new THREE.MeshStandardMaterial({ color: '#D99B26', roughness: 0.28, metalness: 0.15 }),
      clayDal: new THREE.MeshStandardMaterial({ color: '#8F4F08', roughness: 0.65, metalness: 0.05 }),
    }),
    []
  );

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  useFrame((_, delta) => {
    if (!carouselRef.current) return;
    if (!reducedMotion) {
      const targetRotY = stage === 'pantry' ? carouselRef.current.rotation.y + delta * 0.28 : stage === 'budget' ? 2.1 : 4.2;
      if (stage === 'pantry') {
        carouselRef.current.rotation.y = targetRotY;
      } else {
        carouselRef.current.rotation.y = THREE.MathUtils.lerp(carouselRef.current.rotation.y, targetRotY, Math.min(1, delta * 3));
      }
    }
    if (trayRef.current) {
      const targetTilt = stage === 'budget' ? 0.06 : stage === 'kirana' ? -0.05 : 0;
      trayRef.current.rotation.z = THREE.MathUtils.lerp(trayRef.current.rotation.z, targetTilt, Math.min(1, delta * 4));
    }
  });

  return (
    <>
      <ambientLight intensity={1.15} />
      <directionalLight position={[4, 7, 6]} intensity={1.55} color="#FFFDF7" />
      <pointLight position={[-4, 3, 2]} intensity={0.7} color="#EAF6F0" />

      <group ref={carouselRef} position={[0, -0.25, 0]}>
        {/* Woven/Forest Pantry Tray Base */}
        <mesh ref={trayRef} position={[0, -0.55, 0]} material={materials.basketDark} receiveShadow>
          <cylinderGeometry args={[2.05, 1.72, 0.42, 36]} />
        </mesh>
        <mesh position={[0, -0.34, 0]} rotation={[Math.PI / 2, 0, 0]} material={materials.brassRim}>
          <torusGeometry args={[2.03, 0.055, 16, 48]} />
        </mesh>

        {/* Centerpiece: Chakki Atta Sack */}
        <Float speed={reducedMotion ? 0 : 1.4} rotationIntensity={0.08} floatIntensity={0.18}>
          <group position={[0, 0.35, -0.1]}>
            <RoundedBox args={[0.92, 1.25, 0.56]} radius={0.14} smoothness={4} material={materials.creamPaper} />
            <RoundedBox args={[0.96, 0.28, 0.59]} radius={0.06} smoothness={3} position={[0, 0.05, 0]} material={materials.herbSeal} />
            <mesh position={[0, 0.68, 0]} material={materials.brassRim}>
              <cylinderGeometry args={[0.26, 0.34, 0.18, 20]} />
            </mesh>
          </group>
        </Float>

        {/* Left: Glass Milk Bottle */}
        <Float speed={reducedMotion ? 0 : 1.8} rotationIntensity={0.1} floatIntensity={0.22}>
          <group position={[-1.08, 0.2, 0.52]}>
            <mesh material={materials.glassMilk}>
              <cylinderGeometry args={[0.28, 0.3, 0.95, 24]} />
            </mesh>
            <mesh position={[0, 0.62, 0]} material={materials.glassMilk}>
              <cylinderGeometry args={[0.14, 0.28, 0.3, 24]} />
            </mesh>
            <mesh position={[0, 0.82, 0]} material={materials.herbSeal}>
              <cylinderGeometry args={[0.16, 0.16, 0.12, 24]} />
            </mesh>
            <mesh position={[0, 0.02, 0]} material={materials.basketDark}>
              <cylinderGeometry args={[0.295, 0.295, 0.32, 24]} />
            </mesh>
          </group>
        </Float>

        {/* Right Front: Brass Ghee Jar */}
        <Float speed={reducedMotion ? 0 : 1.6} rotationIntensity={0.1} floatIntensity={0.2}>
          <group position={[1.05, 0.08, 0.45]}>
            <mesh material={materials.goldenOil}>
              <cylinderGeometry args={[0.36, 0.34, 0.72, 24]} />
            </mesh>
            <mesh position={[0, 0.42, 0]} material={materials.brassRim}>
              <cylinderGeometry args={[0.38, 0.38, 0.14, 24]} />
            </mesh>
            <mesh position={[0, 0, 0]} material={materials.creamPaper}>
              <cylinderGeometry args={[0.37, 0.37, 0.28, 24]} />
            </mesh>
          </group>
        </Float>

        {/* Back Right: Mustard Oil Carafe */}
        <Float speed={reducedMotion ? 0 : 1.5} rotationIntensity={0.08} floatIntensity={0.16}>
          <group position={[0.72, 0.32, -0.82]}>
            <mesh material={materials.goldenOil}>
              <cylinderGeometry args={[0.26, 0.32, 1.05, 24]} />
            </mesh>
            <mesh position={[0, 0.66, 0]} material={materials.basketDark}>
              <cylinderGeometry args={[0.13, 0.16, 0.2, 20]} />
            </mesh>
          </group>
        </Float>

        {/* Front Center/Left: Ceramic Toor Dal Canister */}
        <Float speed={reducedMotion ? 0 : 1.7} rotationIntensity={0.1} floatIntensity={0.18}>
          <group position={[-0.45, -0.02, 0.92]}>
            <mesh material={materials.clayDal}>
              <cylinderGeometry args={[0.34, 0.28, 0.56, 24]} />
            </mesh>
            <mesh position={[0, 0.31, 0]} material={materials.brassRim}>
              <cylinderGeometry args={[0.36, 0.36, 0.09, 24]} />
            </mesh>
          </group>
        </Float>
      </group>

      <OrbitControls
        enableZoom={false}
        enablePan={false}
        maxPolarAngle={Math.PI / 2.05}
        minPolarAngle={Math.PI / 3.4}
      />
    </>
  );
}

export function HeroPantryFallback({ stage }: { stage: PantryStageMode }) {
  const highlights: Record<PantryStageMode, { label: string; detail: string; badge: string }> = {
    pantry: {
      label: 'Consumption Radar Active',
      detail: 'Milk due every 2d · Whole Wheat Atta due every 12d · Toor Dal stocked 9d',
      badge: 'Zero barcode scanning',
    },
    budget: {
      label: 'Deterministic Budget Optimizer',
      detail: 'Swapped 1kg organic ghee to 500ml value pack · Saved ₹280.00 under cap',
      badge: 'Must-haves protected',
    },
    kirana: {
      label: 'Gupta Fresh & Staples (Simulated)',
      detail: 'Order GP-1042 confirmed · Packed for 07:00–09:00 morning slot',
      badge: 'Live Realtime Sync',
    },
  };

  const info = highlights[stage];

  return (
    <div className="flex h-full min-h-[340px] flex-col justify-between rounded-2xl border border-[var(--color-border)] bg-gradient-to-br from-[#EDF5F0] via-[#FAF8F3] to-[#F7EEDB] p-6">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-[#113D2F] px-3 py-1 text-xs font-medium text-white">
          {info.label}
        </span>
        <span className="rounded-full border border-[#CBE0D5] bg-white px-2.5 py-0.5 text-xs font-medium text-[#113D2F]">
          {info.badge}
        </span>
      </div>

      <div className="my-6 grid grid-cols-3 gap-3">
        {[
          { name: 'Chakki Atta 5kg', category: 'Atta & Flours', price: '₹289.00' },
          { name: 'Fresh Toned Milk 1L', category: 'Dairy', price: '₹54.00' },
          { name: 'Unpolished Toor Dal', category: 'Pulses & Dals', price: '₹195.00' },
        ].map((item) => (
          <div key={item.name} className="rounded-xl border border-[var(--color-border)] bg-white p-3 text-center">
            <div className="mx-auto flex justify-center">
              <ProductThumb name={item.name} category={item.category} size="md" />
            </div>
            <div className="mt-2 truncate text-xs font-semibold">{item.name}</div>
            <div className="tabular-ledger mt-0.5 text-xs font-bold text-[var(--color-primary)]">
              {item.price}
            </div>
          </div>
        ))}
      </div>

      <p className="rounded-xl border border-[var(--color-border)] bg-white/90 px-3.5 py-2.5 text-xs text-[var(--color-muted-foreground)]">
        {info.detail}
      </p>
    </div>
  );
}

export function PantryCanvas3D({ stage }: { stage: PantryStageMode }) {
  const [canRender3D, setCanRender3D] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(motionMq.matches);
    setCanRender3D(!motionMq.matches && checkWebGLSupport());

    const onMotion = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
      if (e.matches) setCanRender3D(false);
    };
    motionMq.addEventListener('change', onMotion);
    return () => motionMq.removeEventListener('change', onMotion);
  }, []);

  if (!canRender3D) {
    return <HeroPantryFallback stage={stage} />;
  }

  return (
    <CanvasErrorBoundary fallback={<HeroPantryFallback stage={stage} />}>
      <div
        aria-hidden="true"
        className="relative h-[350px] w-full overflow-hidden rounded-2xl border border-[var(--color-border)] bg-gradient-to-b from-[#EDF4F0] via-[#FAF8F3] to-[#F3ECDD] sm:h-[400px]"
      >
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 1.85, 4.75], fov: 38 }}
          gl={{ antialias: true, powerPreference: 'low-power' }}
        >
          <PantryScene stage={stage} reducedMotion={reducedMotion} />
        </Canvas>
      </div>
    </CanvasErrorBoundary>
  );
}
