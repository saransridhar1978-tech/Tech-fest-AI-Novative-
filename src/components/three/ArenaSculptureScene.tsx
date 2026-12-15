"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { SculptureVariant } from "./ArenaSculptureFallback";

function readIsLightTheme(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.dataset.theme === "light";
}

function buildSculptureRig(
  variant: SculptureVariant,
  isLight: boolean,
  lowPower: boolean
): {
  root: THREE.Group;
  rings: THREE.Object3D[];
  satellites: THREE.Object3D[];
  wireOverlays: THREE.Object3D[];
  lights: THREE.Light[];
  primaryMesh: THREE.Mesh;
} {
  const root = new THREE.Group();
  const rings: THREE.Object3D[] = [];
  const satellites: THREE.Object3D[] = [];
  const wireOverlays: THREE.Object3D[] = [];
  const lights: THREE.Light[] = [];

  const segMain = lowPower ? 72 : 136;
  const segTube = lowPower ? 16 : 30;

  const ambient = new THREE.AmbientLight(isLight ? 0xf5f3ff : 0x2e1065, isLight ? 1.55 : 1.15);
  const keyLight = new THREE.DirectionalLight(isLight ? 0x7c3aed : 0xc084fc, isLight ? 2.4 : 2.9);
  keyLight.position.set(4, 5, 5);
  const cyanRim = new THREE.PointLight(isLight ? 0x0284c7 : 0x22d3ee, isLight ? 18 : 26, 18);
  cyanRim.position.set(-4.2, -2.5, 3.6);
  const warmAccent = new THREE.PointLight(
    variant === "trophy_podium" || variant === "meme_prism" ? 0xfbbf24 : 0xe879f9,
    variant === "trophy_podium" ? 26 : 16,
    18
  );
  warmAccent.position.set(3.5, -3.2, -2.5);

  lights.push(ambient, keyLight, cyanRim, warmAccent);

  const glassColor = isLight ? 0x5b21b6 : 0x4c1d95;
  const emissiveCore =
    variant === "trophy_podium"
      ? 0xd97706
      : variant === "movie_reel"
      ? 0x0e7490
      : variant === "meme_prism"
      ? 0x9333ea
      : isLight
      ? 0x6d28d9
      : 0x7c3aed;

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: variant === "trophy_podium" ? 0xf59e0b : glassColor,
    emissive: emissiveCore,
    emissiveIntensity: isLight ? 0.28 : 0.42,
    metalness: variant === "admin_command" || variant === "trophy_podium" ? 0.68 : 0.35,
    roughness: 0.16,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    iridescence: 0.85,
    iridescenceIOR: 1.35,
  });

  const wireMat = new THREE.MeshBasicMaterial({
    color: variant === "trophy_podium" ? 0xfde047 : isLight ? 0x4f46e5 : 0x38bdf8,
    wireframe: true,
    transparent: true,
    opacity: isLight ? 0.32 : 0.24,
  });

  const ringMat = new THREE.MeshStandardMaterial({
    color: isLight ? 0x4338ca : 0xa855f7,
    emissive: isLight ? 0x3730a3 : 0x6d28d9,
    emissiveIntensity: 0.4,
    metalness: 0.78,
    roughness: 0.22,
    transparent: true,
    opacity: 0.85,
  });

  const cyanRingMat = new THREE.MeshStandardMaterial({
    color: isLight ? 0x0284c7 : 0x22d3ee,
    emissive: isLight ? 0x0369a1 : 0x06b6d4,
    emissiveIntensity: 0.5,
    metalness: 0.75,
    roughness: 0.2,
    transparent: true,
    opacity: 0.8,
  });

  let primaryGeom: THREE.BufferGeometry;

  if (variant === "organic_torus") {
    primaryGeom = new THREE.TorusKnotGeometry(1.05, 0.34, segMain, segTube, 2, 3);
  } else if (variant === "image_sculpture") {
    primaryGeom = new THREE.TorusKnotGeometry(0.98, 0.26, segMain, segTube, 3, 5);
  } else if (variant === "participant_crystal") {
    primaryGeom = new THREE.IcosahedronGeometry(1.22, lowPower ? 0 : 1);
  } else if (variant === "admin_command") {
    primaryGeom = new THREE.OctahedronGeometry(1.16, 1);
  } else if (variant === "meme_prism") {
    primaryGeom = new THREE.DodecahedronGeometry(1.05, 0);
  } else if (variant === "movie_reel") {
    primaryGeom = new THREE.TorusGeometry(1.08, 0.28, 22, lowPower ? 48 : 84);
  } else {
    // trophy_podium faceted championship crystal
    primaryGeom = new THREE.OctahedronGeometry(1.12, 0);
  }

  const primaryMesh = new THREE.Mesh(primaryGeom, primaryMat);
  if (variant === "trophy_podium") {
    primaryMesh.scale.set(0.95, 1.38, 0.95);
  }
  root.add(primaryMesh);

  const wireMesh = new THREE.Mesh(primaryGeom, wireMat);
  wireMesh.scale.copy(primaryMesh.scale).multiplyScalar(1.07);
  root.add(wireMesh);
  wireOverlays.push(wireMesh);

  // Variant-specific concentric rings & secondary geometries
  const ringGeom1 = new THREE.TorusGeometry(1.82, 0.032, 12, lowPower ? 48 : 84);
  const ring1 = new THREE.Mesh(ringGeom1, ringMat);
  ring1.rotation.set(Math.PI / 3, 0.3, 0);
  root.add(ring1);
  rings.push(ring1);

  const ringGeom2 = new THREE.TorusGeometry(2.12, 0.022, 12, lowPower ? 48 : 84);
  const ring2 = new THREE.Mesh(ringGeom2, cyanRingMat);
  ring2.rotation.set(-Math.PI / 3.4, -0.45, 0.2);
  root.add(ring2);
  rings.push(ring2);

  if (variant === "admin_command" || variant === "movie_reel") {
    const ringGeom3 = new THREE.TorusGeometry(1.5, 0.028, 12, lowPower ? 40 : 72);
    const ring3 = new THREE.Mesh(ringGeom3, ringMat);
    ring3.rotation.set(0.25, Math.PI / 2.2, 0.4);
    root.add(ring3);
    rings.push(ring3);
  }

  if (variant === "movie_reel") {
    const lensRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.62, 0.24, 24, 1, true),
      cyanRingMat
    );
    lensRing.rotation.x = Math.PI / 2;
    root.add(lensRing);
    rings.push(lensRing);
  }

  // Orbiting glossy glass/crystal satellites
  const satGeom =
    variant === "meme_prism"
      ? new THREE.BoxGeometry(0.32, 0.32, 0.32)
      : variant === "trophy_podium"
      ? new THREE.OctahedronGeometry(0.22, 0)
      : new THREE.SphereGeometry(0.18, 16, 16);

  const satMat = new THREE.MeshPhysicalMaterial({
    color: isLight ? 0x0ea5e9 : 0x67e8f9,
    emissive: variant === "trophy_podium" ? 0xf59e0b : 0x7c3aed,
    emissiveIntensity: 0.45,
    metalness: 0.4,
    roughness: 0.12,
    clearcoat: 1,
  });

  const satCount = lowPower ? 3 : 5;
  for (let i = 0; i < satCount; i++) {
    const pivot = new THREE.Group();
    const m = new THREE.Mesh(satGeom, satMat);
    const angle = (i / satCount) * Math.PI * 2;
    const radius = 1.9 + (i % 2) * 0.32;
    m.position.set(Math.cos(angle) * radius, ((i % 3) - 1) * 0.42, Math.sin(angle) * radius);
    pivot.add(m);
    pivot.rotation.z = (i - 1.5) * 0.25;
    root.add(pivot);
    satellites.push(pivot);
  }

  // Floating subtle holographic dust particles
  const pCount = lowPower ? 36 : 84;
  const positions = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const rad = 2.1 + Math.random() * 1.6;
    positions[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = rad * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = rad * Math.cos(phi);
  }
  const particleGeom = new THREE.BufferGeometry();
  particleGeom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const particleMat = new THREE.PointsMaterial({
    color: isLight ? 0x6d28d9 : 0xd8b4fe,
    size: lowPower ? 0.05 : 0.042,
    transparent: true,
    opacity: isLight ? 0.55 : 0.72,
  });
  const particles = new THREE.Points(particleGeom, particleMat);
  root.add(particles);
  rings.push(particles);

  return { root, rings, satellites, wireOverlays, lights, primaryMesh };
}

/** Lazy-loaded WebGL Three.js sculpture scene with automatic theme sync, viewport pause, and full GPU disposal. */
export default function ArenaSculptureScene({
  variant = "organic_torus",
  className = "",
  interactive = true,
}: {
  variant?: SculptureVariant;
  className?: string;
  interactive?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isLowPower =
      window.innerWidth < 768 ||
      (typeof navigator.hardwareConcurrency === "number" &&
        navigator.hardwareConcurrency <= 4);

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isLowPower,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    const dpr = isLowPower ? 1 : Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(dpr);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const width = Math.max(180, container.clientWidth);
    const height = Math.max(180, container.clientHeight);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 40);
    camera.position.set(0, 0.1, 6.2);

    let isLight = readIsLightTheme();
    const rig = buildSculptureRig(variant, isLight, isLowPower);
    scene.add(rig.root);
    for (const l of rig.lights) scene.add(l);

    // Subtle pointer parallax target
    let targetPtrX = 0;
    let targetPtrY = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (!interactive) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      targetPtrX = Math.max(-1, Math.min(1, nx));
      targetPtrY = Math.max(-1, Math.min(1, ny));
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const onResize = () => {
      if (!renderer || !container) return;
      const w = Math.max(160, container.clientWidth);
      const h = Math.max(160, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    // Pause automatically when off-screen or tab hidden to protect 50-100 participant devices
    let isVisibleInViewport = true;
    let isTabVisible = document.visibilityState === "visible";
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisibleInViewport = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(container);

    const onVisibilityChange = () => {
      isTabVisible = document.visibilityState === "visible";
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    // Theme observer updates material/lighting tint dynamically on Dark <-> Light toggle
    const themeObserver = new MutationObserver(() => {
      const nextLight = readIsLightTheme();
      if (nextLight === isLight) return;
      isLight = nextLight;
      const primMat = rig.primaryMesh.material as THREE.MeshPhysicalMaterial;
      if (variant !== "trophy_podium") {
        primMat.color.setHex(isLight ? 0x5b21b6 : 0x4c1d95);
      }
      primMat.emissiveIntensity = isLight ? 0.28 : 0.42;
      for (const l of rig.lights) {
        if (l instanceof THREE.AmbientLight) {
          l.color.setHex(isLight ? 0xf5f3ff : 0x2e1065);
          l.intensity = isLight ? 1.55 : 1.15;
        }
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!isVisibleInViewport || !isTabVisible || !renderer) return;

      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      // Smooth organic rotation & gentle vertical float
      rig.primaryMesh.rotation.y += dt * 0.36;
      rig.primaryMesh.rotation.x = Math.sin(t * 0.5) * 0.22;
      for (const wo of rig.wireOverlays) {
        wo.rotation.copy(rig.primaryMesh.rotation);
      }

      rig.root.position.y = Math.sin(t * 1.15) * 0.14;
      rig.root.rotation.y += (targetPtrX * 0.28 - rig.root.rotation.y) * 0.04;
      rig.root.rotation.x += (-targetPtrY * 0.18 - rig.root.rotation.x) * 0.04;

      rig.rings.forEach((ring, idx) => {
        ring.rotation.z += dt * (0.14 + idx * 0.06) * (idx % 2 === 0 ? 1 : -1);
        ring.rotation.y += dt * 0.08 * (idx % 2 === 0 ? -1 : 1);
      });

      rig.satellites.forEach((sat, idx) => {
        sat.rotation.y += dt * (0.38 + idx * 0.07);
      });

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      themeObserver.disconnect();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });

      renderer?.dispose();
      if (renderer?.domElement && renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [variant, interactive]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`h-full w-full ${className}`}
    />
  );
}
