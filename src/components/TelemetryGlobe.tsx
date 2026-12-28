import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Crosshair, RotateCcw } from 'lucide-react';
import type { TelemetryNode } from '../types/telemetry';

interface TelemetryGlobeProps {
  nodes: TelemetryNode[];
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  onInvestigateNode: (nodeId: string) => void;
  theme: 'dark' | 'light';
}

const GLOBE_RADIUS = 1.65;

// Pre-allocated math helpers for zero GC inside render loop
const _tmpVec = new THREE.Vector3();

function latLonToVec3(lat: number, lon: number, radius: number, out = new THREE.Vector3()): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(90 - lat);
  const theta = THREE.MathUtils.degToRad(lon + 180);
  out.x = -radius * Math.sin(phi) * Math.cos(theta);
  out.z = radius * Math.sin(phi) * Math.sin(theta);
  out.y = radius * Math.cos(phi);
  return out;
}

// Simplified vector world landmass silhouettes (lon, lat polygons) — 100% procedural, zero external files
const CONTINENT_POLYS: Array<Array<[number, number]>> = [
  // North America
  [[-168, 65], [-140, 70], [-115, 70], [-95, 64], [-78, 62], [-64, 58], [-55, 50], [-67, 45], [-75, 36], [-81, 25], [-84, 30], [-94, 29], [-98, 22], [-89, 20], [-83, 9], [-79, 8], [-86, 12], [-96, 16], [-108, 24], [-117, 32], [-125, 42], [-128, 52], [-142, 60], [-162, 58]],
  // Greenland
  [[-55, 60], [-42, 62], [-20, 72], [-18, 81], [-45, 83], [-68, 76], [-56, 68]],
  // South America
  [[-79, 9], [-72, 12], [-60, 7], [-50, 0], [-35, -6], [-38, -16], [-42, -23], [-53, -34], [-63, -42], [-68, -55], [-75, -48], [-72, -32], [-71, -18], [-81, -4], [-79, 4]],
  // Europe
  [[-10, 36], [-9, 43], [-2, 48], [6, 54], [10, 58], [5, 62], [18, 70], [32, 69], [42, 66], [48, 55], [40, 46], [28, 42], [24, 36], [16, 40], [10, 44], [2, 42], [-6, 36]],
  // Africa
  [[-17, 15], [-16, 28], [-6, 36], [10, 37], [22, 32], [33, 31], [43, 12], [51, 12], [41, -3], [40, -15], [33, -27], [26, -34], [18, -34], [14, -22], [11, -6], [8, 4], [-5, 5], [-14, 9]],
  // Asia
  [[28, 42], [42, 66], [68, 72], [105, 74], [145, 72], [176, 66], [160, 56], [140, 48], [130, 38], [122, 30], [114, 22], [105, 18], [104, 1], [96, 16], [88, 22], [80, 8], [72, 22], [62, 25], [52, 28], [44, 14], [34, 30], [28, 36]],
  // Australia
  [[114, -22], [128, -14], [142, -11], [153, -27], [148, -38], [134, -34], [116, -35], [113, -28]],
  // Japan / UK / Indonesia accents
  [[130, 31], [136, 34], [141, 39], [145, 44], [140, 42], [134, 36]],
  [[-6, 50], [2, 51], [0, 58], [-6, 57]],
  [[96, 5], [108, -6], [126, -7], [120, -2], [104, 2]],
];

function createGlobeTexture(isDark: boolean): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Base ocean
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  if (isDark) {
    grad.addColorStop(0, '#071226');
    grad.addColorStop(0.5, '#0B1A33');
    grad.addColorStop(1, '#071122');
  } else {
    grad.addColorStop(0, '#DCE7F3');
    grad.addColorStop(0.5, '#EBF2F9');
    grad.addColorStop(1, '#DCE7F3');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle lat/lon graticule grid
  ctx.strokeStyle = isDark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(30, 64, 175, 0.12)';
  ctx.lineWidth = 1;
  for (let lon = -180; lon <= 180; lon += 30) {
    const x = ((lon + 180) / 360) * width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = ((90 - lat) / 180) * height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Draw landmass silhouettes
  ctx.fillStyle = isDark ? '#16294A' : '#B7CAE0';
  ctx.strokeStyle = isDark ? 'rgba(56, 189, 248, 0.45)' : 'rgba(37, 99, 235, 0.4)';
  ctx.lineWidth = 1.25;

  for (const poly of CONTINENT_POLYS) {
    ctx.beginPath();
    poly.forEach(([lon, lat], idx) => {
      const x = ((lon + 180) / 360) * width;
      const y = ((90 - lat) / 180) * height;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Subtle dot grid across landmasses for precision enterprise telemetry aesthetic
  ctx.fillStyle = isDark ? 'rgba(103, 232, 249, 0.18)' : 'rgba(37, 99, 235, 0.18)';
  for (let y = 16; y < height; y += 16) {
    for (let x = 16; x < width; x += 16) {
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getStatusColor(status: TelemetryNode['status']): number {
  if (status === 'CRITICAL') return 0xef4444;
  if (status === 'DEGRADED') return 0xf59e0b;
  return 0x06b6d4;
}

export function TelemetryGlobe({
  nodes,
  selectedNodeId,
  onSelectNode,
  onInvestigateNode,
  theme,
}: TelemetryGlobeProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const nodesRef = useRef<TelemetryNode[]>(nodes);
  const selectedIdRef = useRef<string>(selectedNodeId);
  const onSelectRef = useRef(onSelectNode);
  const resetCamRef = useRef<(() => void) | null>(null);
  const [hoveredName, setHoveredName] = useState<string | null>(null);

  nodesRef.current = nodes;
  selectedIdRef.current = selectedNodeId;
  onSelectRef.current = onSelectNode;

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 360;

    const scene = new THREE.Scene();
    const isDark = theme === 'dark';
    scene.background = new THREE.Color(isDark ? 0x0a101e : 0xf8fafc);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    camera.position.set(0.9, 1.55, 4.35);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isDark ? 1.15 : 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Studio environment reflection for metallic node bezels and orbital rings
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm/cool 3-point lighting rig
    const hemi = new THREE.HemisphereLight(isDark ? 0x7dd3fc : 0xffffff, isDark ? 0x0f172a : 0xcbd5e1, isDark ? 0.9 : 1.1);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, isDark ? 1.45 : 1.25);
    keyLight.position.set(5, 4, 5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, isDark ? 0.95 : 0.55);
    rimLight.position.set(-5, -2, -4);
    scene.add(rimLight);

    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    // Primary Globe Sphere with procedural crisp texture
    const globeTex = createGlobeTexture(isDark);
    globeTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const globeGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 48, 36);
    const globeMat = new THREE.MeshStandardMaterial({
      map: globeTex,
      roughness: 0.72,
      metalness: 0.14,
    });
    const globeMesh = new THREE.Mesh(globeGeo, globeMat);
    globeGroup.add(globeMesh);

    // Subtle outer atmospheric rim shell
    const atmosGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.035, 36, 28);
    const atmosMat = new THREE.MeshBasicMaterial({
      color: isDark ? 0x38bdf8 : 0x2563eb,
      transparent: true,
      opacity: isDark ? 0.08 : 0.06,
      depthWrite: false,
      side: THREE.BackSide,
    });
    globeGroup.add(new THREE.Mesh(atmosGeo, atmosMat));

    // Metallic tilted telemetry orbital rings (composite framing)
    const ringGeo1 = new THREE.TorusGeometry(GLOBE_RADIUS * 1.24, 0.008, 12, 96);
    const ringMat1 = new THREE.MeshStandardMaterial({
      color: isDark ? 0x3b82f6 : 0x64748b,
      roughness: 0.25,
      metalness: 0.85,
      transparent: true,
      opacity: 0.42,
    });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.x = Math.PI * 0.44;
    ring1.rotation.y = Math.PI * 0.12;
    globeGroup.add(ring1);

    const ringGeo2 = new THREE.TorusGeometry(GLOBE_RADIUS * 1.38, 0.005, 10, 96);
    const ringMat2 = new THREE.MeshStandardMaterial({
      color: isDark ? 0x8b5cf6 : 0x0891b2,
      roughness: 0.3,
      metalness: 0.8,
      transparent: true,
      opacity: 0.28,
    });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.x = Math.PI * 0.56;
    ring2.rotation.z = -Math.PI * 0.18;
    globeGroup.add(ring2);

    // Build clickable composite monitoring nodes (base collar + pin shaft + beacon cap)
    const nodeObjects = new Map<
      string,
      {
        group: THREE.Group;
        capMat: THREE.MeshStandardMaterial;
        ringMesh: THREE.Mesh;
        ringMat: THREE.MeshBasicMaterial;
        hitMesh: THREE.Mesh;
      }
    >();
    const clickableMeshes: THREE.Object3D[] = [];

    const collarGeo = new THREE.CylinderGeometry(0.052, 0.068, 0.025, 16);
    const pinGeo = new THREE.CylinderGeometry(0.012, 0.016, 0.16, 10);
    const capGeo = new THREE.SphereGeometry(0.044, 16, 12);
    const haloGeo = new THREE.RingGeometry(0.062, 0.088, 24);
    const hitGeo = new THREE.SphereGeometry(0.14, 10, 10);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const collarMat = new THREE.MeshStandardMaterial({ color: isDark ? 0x1e293b : 0x334155, roughness: 0.32, metalness: 0.88 });
    const pinMat = new THREE.MeshStandardMaterial({ color: isDark ? 0x94a3b8 : 0x475569, roughness: 0.28, metalness: 0.9 });

    const initialNodes = nodesRef.current;
    for (const node of initialNodes) {
      const pos = latLonToVec3(node.lat, node.lon, GLOBE_RADIUS);
      const normal = pos.clone().normalize();
      const group = new THREE.Group();
      group.position.copy(pos);
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);

      const collar = new THREE.Mesh(collarGeo, collarMat);
      collar.position.y = 0.012;
      group.add(collar);

      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.y = 0.09;
      group.add(pin);

      const colorHex = getStatusColor(node.status);
      const capMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.65,
        roughness: 0.2,
        metalness: 0.35,
      });
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = 0.18;
      group.add(cap);

      const ringMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      });
      const ringMesh = new THREE.Mesh(haloGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.028;
      group.add(ringMesh);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.y = 0.12;
      hitMesh.userData = { nodeId: node.id, nodeName: node.name };
      group.add(hitMesh);

      clickableMeshes.push(hitMesh);
      globeGroup.add(group);
      nodeObjects.set(node.id, { group, capMat, ringMesh, ringMat, hitMesh });
    }

    // Build curved orbital arcs between primary collector and regional nodes + moving telemetry packets
    const arcPackets: Array<{ curve: THREE.QuadraticBezierCurve3; mesh: THREE.Mesh; speed: number; offset: number }> = [];
    const packetGeo = new THREE.SphereGeometry(0.028, 10, 10);
    const hub = initialNodes[0];

    if (hub) {
      const startVec = latLonToVec3(hub.lat, hub.lon, GLOBE_RADIUS + 0.08);
      for (let i = 1; i < initialNodes.length; i++) {
        const target = initialNodes[i];
        const endVec = latLonToVec3(target.lat, target.lon, GLOBE_RADIUS + 0.08);
        const mid = startVec.clone().add(endVec).multiplyScalar(0.5);
        const dist = startVec.distanceTo(endVec);
        mid.normalize().multiplyScalar(GLOBE_RADIUS + 0.35 + dist * 0.28);

        const curve = new THREE.QuadraticBezierCurve3(startVec, mid, endVec);
        const pts = curve.getPoints(44);
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineBasicMaterial({
          color: i % 2 === 0 ? 0x3b82f6 : 0x06b6d4,
          transparent: true,
          opacity: isDark ? 0.45 : 0.55,
        });
        globeGroup.add(new THREE.Line(lineGeo, lineMat));

        const packetMat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x67e8f9 : 0x93c5fd });
        const packetMesh = new THREE.Mesh(packetGeo, packetMat);
        globeGroup.add(packetMesh);
        arcPackets.push({ curve, mesh: packetMesh, speed: 0.22 + (i % 3) * 0.07, offset: i * 0.19 });
      }
    }

    // Orbit Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.minDistance = 2.7;
    controls.maxDistance = 6.2;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.autoRotate = !isSoftwareGl;
    controls.autoRotateSpeed = 0.45;

    let userInteracting = false;
    controls.addEventListener('start', () => {
      userInteracting = true;
    });
    controls.addEventListener('end', () => {
      userInteracting = false;
    });

    resetCamRef.current = () => {
      camera.position.set(0.9, 1.55, 4.35);
      controls.target.set(0, 0, 0);
      controls.update();
    };

    // Raycasting for node selection & hover
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverCheck = 0;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 50) return;
      lastHoverCheck = now;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        renderer.domElement.style.cursor = 'pointer';
        setHoveredName(String(hits[0].object.userData.nodeName || ''));
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredName(null);
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      const moved = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (moved > 6) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const nodeId = String(hits[0].object.userData.nodeId || '');
        if (nodeId) onSelectRef.current(nodeId);
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Resize observer
    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    // Initial gentle rotation so North America / Europe / Asia arcs read immediately
    globeGroup.rotation.y = -0.35;

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync?.(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync?.(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    function tick() {
      if (disposed) return;
      const elapsed = clock.getElapsedTime();

      if (!userInteracting && !isSoftwareGl) {
        controls.update();
      } else if (isSoftwareGl) {
        globeGroup.rotation.y += 0.008;
      }

      // Sync live node statuses and active selection ring scale
      const currentNodes = nodesRef.current;
      const currentSelected = selectedIdRef.current;
      for (const n of currentNodes) {
        const entry = nodeObjects.get(n.id);
        if (!entry) continue;
        const hex = getStatusColor(n.status);
        entry.capMat.color.setHex(hex);
        entry.capMat.emissive.setHex(hex);
        entry.ringMat.color.setHex(hex);
        const isSelected = n.id === currentSelected;
        const targetScale = isSelected ? 1.55 : 1.0;
        entry.ringMesh.scale.setScalar(targetScale);
        entry.ringMat.opacity = isSelected ? 0.92 : 0.45;
      }

      // Advance animated telemetry packets along orbital Bezier arcs
      for (const p of arcPackets) {
        const t = (elapsed * p.speed + p.offset) % 1;
        p.curve.getPoint(t, _tmpVec);
        p.mesh.position.copy(_tmpVec);
      }

      ring1.rotation.z = elapsed * 0.08;
      ring2.rotation.y = -elapsed * 0.05;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      globeTex.dispose();
      globeGeo.dispose();
      globeMat.dispose();
      atmosGeo.dispose();
      atmosMat.dispose();
      ringGeo1.dispose();
      ringMat1.dispose();
      ringGeo2.dispose();
      ringMat2.dispose();
      collarGeo.dispose();
      pinGeo.dispose();
      capGeo.dispose();
      haloGeo.dispose();
      hitGeo.dispose();
      hitMat.dispose();
      collarMat.dispose();
      pinMat.dispose();
      packetGeo.dispose();
      renderer.dispose();
    };
  }, [theme]);

  return (
    <div className="flex flex-col h-full rounded-lg border border-slate-200 dark:border-[#1E2942] bg-white dark:bg-[#0E1525] overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-[#1E2942]">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
            Global Telemetry Orbit
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Click any monitoring node to inspect live metrics
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {hoveredName && (
            <span className="hidden sm:inline font-mono text-[11px] text-cyan-600 dark:text-cyan-400">
              {hoveredName}
            </span>
          )}
          <button
            type="button"
            onClick={() => resetCamRef.current?.()}
            className="flex h-7 items-center gap-1 rounded-md border border-slate-200 dark:border-[#24324D] px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#141D31] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3" />
            Reset View
          </button>
        </div>
      </div>

      {/* Isolated WebGL mount container */}
      <div className="relative h-[320px] sm:h-[360px] w-full bg-slate-50 dark:bg-[#0A101E]">
        <div ref={mountRef} className="absolute inset-0" />
      </div>

      {/* Selected node details bar */}
      {selectedNode && (
        <div className="border-t border-slate-200 dark:border-[#1E2942] px-4 py-3 bg-slate-50/70 dark:bg-[#0B1222]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2 text-xs min-w-0">
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                {selectedNode.name}
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
              <span className="text-slate-500 dark:text-slate-400 truncate">{selectedNode.region}</span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
              <span
                className={`font-mono text-[10px] font-semibold ${
                  selectedNode.provenance === 'LIVE DATA'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {selectedNode.provenance}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onInvestigateNode(selectedNode.id)}
              className="flex items-center gap-1.5 rounded-md bg-blue-600 hover:bg-blue-700 px-2.5 py-1 text-[11px] font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Crosshair className="h-3 w-3" />
              Investigate Node
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
            <div>
              <span className="block font-sans text-[11px] text-slate-500 dark:text-slate-400">CPU</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">{selectedNode.cpu.toFixed(1)}%</span>
            </div>
            <div>
              <span className="block font-sans text-[11px] text-slate-500 dark:text-slate-400">RAM</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">{selectedNode.ram.toFixed(1)}%</span>
            </div>
            <div>
              <span className="block font-sans text-[11px] text-slate-500 dark:text-slate-400">API p95</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">{selectedNode.latencyP95.toFixed(1)} ms</span>
            </div>
            <div>
              <span className="block font-sans text-[11px] text-slate-500 dark:text-slate-400">Net Loss</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">{selectedNode.networkLoss.toFixed(2)}%</span>
            </div>
          </div>

          {/* Quick node switcher buttons */}
          <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-[#1E2942] flex items-center gap-1.5 overflow-x-auto">
            {nodes.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onSelectNode(n.id)}
                className={`px-2 py-1 rounded text-[11px] font-mono whitespace-nowrap shrink-0 transition-colors ${
                  n.id === selectedNodeId
                    ? 'bg-blue-600/15 text-blue-700 dark:bg-cyan-500/20 dark:text-cyan-300 font-semibold'
                    : 'text-slate-500 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-[#141D31]'
                }`}
              >
                {n.id}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
