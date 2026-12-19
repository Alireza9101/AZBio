import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { SpeciesId } from '../engine';

interface Helix3DProps {
  speciesId: SpeciesId;
}

interface BuiltHelix {
  group: THREE.Group;
  dispose: () => void;
}

const RUNG_COLORS = ['#60a5fa', '#34d399', '#fbbf24', '#fb7185'];

function addRung(
  group: THREE.Group,
  a: THREE.Vector3,
  b: THREE.Vector3,
  material: THREE.Material,
  geometry: THREE.BufferGeometry,
): void {
  const direction = new THREE.Vector3().subVectors(b, a);
  const length = direction.length();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  mesh.scale.set(1, length, 1);
  group.add(mesh);
}

function makeMaterial(color: string, emissiveIntensity = 0.35): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    emissive: new THREE.Color(color),
    emissiveIntensity,
    roughness: 0.32,
    metalness: 0.28,
  });
}

/** مارپیچ خطی DNA برای یوکاریوت */
function buildLinearHelix(): BuiltHelix {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const turns = 2.6;
  const height = 7.4;
  const radius = 1.15;
  const segments = 220;

  const pointsA: THREE.Vector3[] = [];
  const pointsB: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = t * turns * Math.PI * 2;
    const y = (t - 0.5) * height;
    pointsA.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
    pointsB.push(
      new THREE.Vector3(Math.cos(angle + Math.PI) * radius, y, Math.sin(angle + Math.PI) * radius),
    );
  }

  const curveA = new THREE.CatmullRomCurve3(pointsA);
  const curveB = new THREE.CatmullRomCurve3(pointsB);
  const tubeA = new THREE.TubeGeometry(curveA, 260, 0.1, 8, false);
  const tubeB = new THREE.TubeGeometry(curveB, 260, 0.1, 8, false);
  const matA = makeMaterial('#2dd4bf', 0.55);
  const matB = makeMaterial('#f472b6', 0.5);
  geometries.push(tubeA, tubeB);
  materials.push(matA, matB);
  group.add(new THREE.Mesh(tubeA, matA), new THREE.Mesh(tubeB, matB));

  const rungGeometry = new THREE.CylinderGeometry(0.045, 0.045, 1, 6);
  geometries.push(rungGeometry);
  const rungMaterials = RUNG_COLORS.map((color) => makeMaterial(color, 0.25));
  materials.push(...rungMaterials);

  const rungCount = 46;
  for (let i = 0; i <= rungCount; i++) {
    const index = Math.round((i / rungCount) * segments);
    const a = pointsA[index];
    const b = pointsB[index];
    if (!a || !b) continue;
    addRung(group, a, b, rungMaterials[i % rungMaterials.length]!, rungGeometry);
  }

  group.rotation.set(0.18, 0.45, 0);
  return {
    group,
    dispose: () => {
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
    },
  };
}

/** مارپیچ حلقوی DNA برای پروکاریوت (کروموزوم حلقوی) */
function buildCircularHelix(): BuiltHelix {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const axisRadius = 2.45;
  const helixRadius = 0.78;
  const windings = 13;
  const segments = 420;

  const pointsA: THREE.Vector3[] = [];
  const pointsB: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const phi = theta * windings;
    const radialX = Math.cos(theta);
    const radialY = Math.sin(theta);
    const aRadius = axisRadius + helixRadius * Math.cos(phi);
    const bRadius = axisRadius + helixRadius * Math.cos(phi + Math.PI);
    pointsA.push(new THREE.Vector3(radialX * aRadius, radialY * aRadius, helixRadius * Math.sin(phi)));
    pointsB.push(
      new THREE.Vector3(
        radialX * bRadius,
        radialY * bRadius,
        helixRadius * Math.sin(phi + Math.PI),
      ),
    );
  }

  const curveA = new THREE.CatmullRomCurve3(pointsA, true);
  const curveB = new THREE.CatmullRomCurve3(pointsB, true);
  const tubeA = new THREE.TubeGeometry(curveA, 520, 0.085, 8, true);
  const tubeB = new THREE.TubeGeometry(curveB, 520, 0.085, 8, true);
  const matA = makeMaterial('#2dd4bf', 0.55);
  const matB = makeMaterial('#f472b6', 0.5);
  geometries.push(tubeA, tubeB);
  materials.push(matA, matB);
  group.add(new THREE.Mesh(tubeA, matA), new THREE.Mesh(tubeB, matB));

  const rungGeometry = new THREE.CylinderGeometry(0.04, 0.04, 1, 6);
  geometries.push(rungGeometry);
  const rungMaterials = RUNG_COLORS.map((color) => makeMaterial(color, 0.25));
  materials.push(...rungMaterials);

  const rungCount = 58;
  for (let i = 0; i < rungCount; i++) {
    const index = Math.floor((i / rungCount) * segments);
    const a = pointsA[index];
    const b = pointsB[index];
    if (!a || !b) continue;
    addRung(group, a, b, rungMaterials[i % rungMaterials.length]!, rungGeometry);
  }

  group.rotation.set(1.0, 0.2, 0.1);
  return {
    group,
    dispose: () => {
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
    },
  };
}

/** اینست سه‌بعدی تزئینی: مارپیچ DNA با چرخش نرم؛ خطی برای یوکاریوت و حلقوی برای پروکاریوت */
export function Helix3D({ speciesId }: Helix3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setFailed(true);
      return;
    }
    setFailed(false);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'helix3d-canvas';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
    camera.position.set(0, 0.35, 10.6);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0x93a4c4, 1.15));
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(4, 5, 6);
    const teal = new THREE.DirectionalLight(0x2dd4bf, 1.4);
    teal.position.set(-5, 2, 4);
    const pink = new THREE.DirectionalLight(0xf472b6, 1.25);
    pink.position.set(2, -4, 3);
    scene.add(key, teal, pink);

    const helix = speciesId === 'eukaryote' ? buildLinearHelix() : buildCircularHelix();
    scene.add(helix.group);

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(160, rect.width);
      const height = Math.max(160, rect.height || 230);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const startTime = performance.now();
    let raf = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const t = (performance.now() - startTime) / 1000;
      if (!reducedMotion) {
        if (speciesId === 'eukaryote') {
          helix.group.rotation.y = 0.45 + t * 0.55;
          helix.group.rotation.x = 0.18 + Math.sin(t * 0.6) * 0.08;
        } else {
          helix.group.rotation.y = 0.2 + t * 0.42;
          helix.group.rotation.z = 0.1 + Math.sin(t * 0.5) * 0.12;
        }
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      helix.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [speciesId]);

  if (failed) {
    return (
      <div className="helix3d-fallback" role="img" aria-label="نمای سه‌بعدی در دسترس نیست">
        نمایش سه‌بعدی در این مرورگر در دسترس نیست.
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="helix3d-mount"
      role="img"
      aria-label={
        speciesId === 'eukaryote'
          ? 'مارپیچ سه‌بعدی DNA خطی'
          : 'مارپیچ سه‌بعدی DNA حلقوی'
      }
    />
  );
}
