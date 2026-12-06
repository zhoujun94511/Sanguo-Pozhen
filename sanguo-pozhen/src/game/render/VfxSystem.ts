// AAA Three Kingdoms 3D Object-Pooled VFX System:
// - Smooth crescent weapon slash ribbon shader (hot white-gold cutting edge + hero-accent crescent fade)
// - Velocity-aligned razor hit sparks + instant crossed Hit-Flash impact starbursts (zero chunky diamonds)
// - Soft-feathered procedural shockwave / Musou sigil decals + rising silk-aura Musou energy pillars
// - Authentic Dynasty Warriors–inspired bamboo steamer + lotus leaf + glazed pleated meat bun pickups
// - Boss telegraph decals & zero hot-loop allocations.
import * as THREE from 'three';
import { on } from '../sim/core/events.js';
import { ground } from '../sim/world/map.js';
import type { SimGameState } from '../types/simContracts';

interface SparkItem {
  active: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  color: THREE.Color;
}

interface HitFlashItem {
  active: boolean;
  age: number;
  life: number;
  s0: number;
  s1: number;
  group: THREE.Group;
  mat: THREE.MeshBasicMaterial;
}

interface RingItem {
  active: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  r0: number;
  r1: number;
  spin: number;
  baseOpacity: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

interface BoltItem {
  active: boolean;
  age: number;
  life: number;
  baseRadius: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

const TRAIL_SEGMENTS = 16;
const MAX_SPARKS = 160;
const MAX_HIT_FLASHES = 20;
const MAX_RINGS = 22;
const MAX_BOLTS = 10;
const MAX_ARROWS = 64;
const MAX_WAVES = 16;
const MAX_BUNS = 14;

const _m4 = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _basePos = new THREE.Vector3();
const _tipPos = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _white = new THREE.Color(0xffffff);

/** Procedural soft-feathered shockwave + martial wind-streak ring texture (256x256). */
function createShockwaveTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Soft outer-sharp / inner-feathered shockwave halo
  const grad = ctx.createRadialGradient(half, half, half * 0.36, half, half, half * 0.98);
  grad.addColorStop(0.0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.45, 'rgba(255,244,210,0.06)');
  grad.addColorStop(0.72, 'rgba(255,248,225,0.42)');
  grad.addColorStop(0.84, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.91, 'rgba(255,235,195,0.55)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(half, half, half * 0.98, 0, Math.PI * 2);
  ctx.fill();

  // Crisp radial wind-blade streaks radiating from the shockwave ridge
  ctx.save();
  ctx.translate(half, half);
  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2;
    const innerR = half * (i % 2 === 0 ? 0.56 : 0.66);
    const outerR = half * (i % 3 === 0 ? 0.95 : 0.88);
    ctx.rotate(ang);
    const sg = ctx.createLinearGradient(innerR, 0, outerR, 0);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.65, 'rgba(255,255,255,0.55)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = sg;
    ctx.lineWidth = i % 3 === 0 ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(innerR, 0);
    ctx.lineTo(outerR, 0);
    ctx.stroke();
    ctx.rotate(-ang);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural crisp 4-point martial hit-flash starburst texture (128x128). */
function createHitFlashTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Hot glowing core
  const core = ctx.createRadialGradient(half, half, 0, half, half, half * 0.55);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(0.28, 'rgba(255,244,205,0.82)');
  core.addColorStop(0.65, 'rgba(255,205,120,0.22)');
  core.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // Razor horizontal & vertical slash flares
  const drawBeam = (rot: number, len: number, width: number, alpha: number) => {
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(rot);
    const bg = ctx.createLinearGradient(-len, 0, len, 0);
    bg.addColorStop(0, 'rgba(255,255,255,0)');
    bg.addColorStop(0.35, `rgba(255,246,215,${alpha * 0.65})`);
    bg.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    bg.addColorStop(0.65, `rgba(255,246,215,${alpha * 0.65})`);
    bg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(0, 0, len, width, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawBeam(0, half * 0.96, 5.5, 1.0);
  drawBeam(Math.PI * 0.5, half * 0.92, 4.5, 0.92);
  drawBeam(Math.PI * 0.25, half * 0.54, 2.4, 0.55);
  drawBeam(-Math.PI * 0.25, half * 0.54, 2.4, 0.55);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural rising silk-aura Musou energy pillar texture (256x256). */
function createMusouPillarTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Vertical soft fade (bright near ground impact, silk-feathered toward top)
  const vGrad = ctx.createLinearGradient(0, h, 0, 0);
  vGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
  vGrad.addColorStop(0.12, 'rgba(255,248,220,0.85)');
  vGrad.addColorStop(0.42, 'rgba(255,240,195,0.52)');
  vGrad.addColorStop(0.8, 'rgba(255,228,175,0.16)');
  vGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  // Rising diagonal energy ribbons
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 16; i++) {
    const x = (i / 16) * w;
    const rg = ctx.createLinearGradient(x, h, x + 28, 0);
    rg.addColorStop(0, 'rgba(255,255,255,0)');
    rg.addColorStop(0.2, 'rgba(255,250,225,0.45)');
    rg.addColorStop(0.6, 'rgba(255,235,190,0.22)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = rg;
    ctx.lineWidth = i % 3 === 0 ? 7 : 3.5;
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.quadraticCurveTo(x + 18, h * 0.5, x + 36, 0);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural soft radial pickup aura texture (128x128). */
function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, half * 0.1, half, half, half * 0.98);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.35)');
  grad.addColorStop(0.45, 'rgba(150,255,190,0.48)');
  grad.addColorStop(0.72, 'rgba(120,248,175,0.68)');
  grad.addColorStop(0.84, 'rgba(95,235,155,0.25)');
  grad.addColorStop(1.0, 'rgba(80,220,140,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural glazed Three Kingdoms steamed meat-bun dough texture (256x256). */
function createBunTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Warm ivory-gold freshly steamed wheat dough gradient (top slightly glazed golden-warm)
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0.0, '#f3d9a4');
  g.addColorStop(0.22, '#faf0d6');
  g.addColorStop(0.65, '#f4e4bf');
  g.addColorStop(1.0, '#d8be8a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical hand-pinched pleat shading bands matching 12-pleat UV azimuth
  for (let i = 0; i < 12; i++) {
    const x = (i / 12) * size;
    const pg = ctx.createLinearGradient(x, 0, x + size / 12, 0);
    pg.addColorStop(0.0, 'rgba(155, 112, 58, 0.22)');
    pg.addColorStop(0.35, 'rgba(255, 252, 240, 0.14)');
    pg.addColorStop(0.75, 'rgba(175, 134, 78, 0.08)');
    pg.addColorStop(1.0, 'rgba(145, 102, 50, 0.22)');
    ctx.fillStyle = pg;
    ctx.fillRect(x, 0, size / 12 + 1, size * 0.62);
  }

  // Traditional festive crimson/amber savoury meat-bun crown stamp near the top pole
  const topG = ctx.createLinearGradient(0, 0, 0, size * 0.14);
  topG.addColorStop(0.0, 'rgba(196, 86, 42, 0.58)');
  topG.addColorStop(0.65, 'rgba(214, 132, 68, 0.18)');
  topG.addColorStop(1.0, 'rgba(255, 240, 210, 0)');
  ctx.fillStyle = topG;
  ctx.fillRect(0, 0, size, size * 0.14);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural woven bamboo steamer basket texture (256x128). */
function createSteamerTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#c49a5c';
  ctx.fillRect(0, 0, w, h);

  // Horizontal bamboo slats
  for (let y = 0; y < h; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? 'rgba(115, 76, 32, 0.28)' : 'rgba(248, 224, 170, 0.16)';
    ctx.fillRect(0, y, w, 12);
    ctx.fillStyle = 'rgba(72, 44, 16, 0.36)';
    ctx.fillRect(0, y + 12, w, 4);
  }
  // Vertical rattan binding lashings
  for (let x = 0; x < w; x += 32) {
    ctx.fillStyle = 'rgba(92, 56, 22, 0.55)';
    ctx.fillRect(x, 0, 6, h);
    ctx.fillStyle = 'rgba(240, 208, 148, 0.35)';
    ctx.fillRect(x + 6, 0, 2, h);
  }
  // Top & bottom reinforced bamboo rim hoops
  ctx.fillStyle = '#8b5e2e';
  ctx.fillRect(0, 0, w, 12);
  ctx.fillRect(0, h - 12, w, 12);
  ctx.fillStyle = '#ddb97c';
  ctx.fillRect(0, 12, w, 3);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export class VfxSystem {
  readonly root = new THREE.Group();

  private trailGeo: THREE.BufferGeometry;
  private trailMat: THREE.ShaderMaterial;
  private trailMesh: THREE.Mesh;
  private trailBasePts: THREE.Vector3[] = [];
  private trailTipPts: THREE.Vector3[] = [];
  private trailActive = false;

  private sparkBatch: THREE.InstancedMesh;
  private sparks: SparkItem[] = [];
  private hitFlashes: HitFlashItem[] = [];
  private hitFlashGeo: THREE.BufferGeometry;
  private rings: RingItem[] = [];
  private bolts: BoltItem[] = [];

  private arrowBatch: THREE.InstancedMesh;
  private enemyArrows: Array<{
    active: boolean;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    age: number;
    life: number;
    big: boolean;
  }> = [];
  private waveBatch: THREE.InstancedMesh;
  private bunBatch: THREE.InstancedMesh;
  private bunLeafBatch: THREE.InstancedMesh;
  private bunSteamerBatch: THREE.InstancedMesh;
  private bunRingBatch: THREE.InstancedMesh;

  // Shared procedural textures (disposed cleanly on teardown)
  private shockwaveTex: THREE.CanvasTexture;
  private hitFlashTex: THREE.CanvasTexture;
  private musouPillarTex: THREE.CanvasTexture;
  private softGlowTex: THREE.CanvasTexture;
  private bunTex: THREE.CanvasTexture;
  private steamerTex: THREE.CanvasTexture;

  // Boss telegraph ground decals (circle / lane)
  private telegraphCircle: THREE.Mesh;
  private telegraphLane: THREE.Mesh;

  private accentColor = new THREE.Color(0x52e0e8);
  private unsubs: Array<() => void> = [];
  private disposed = false;

  constructor() {
    this.root.name = 'vfx_system';

    this.shockwaveTex = createShockwaveTexture();
    this.hitFlashTex = createHitFlashTexture();
    this.musouPillarTex = createMusouPillarTexture();
    this.softGlowTex = createSoftGlowTexture();
    this.bunTex = createBunTexture();
    this.steamerTex = createSteamerTexture();

    // 1. Continuous smooth ribbon trail along hero weapon
    const verts = new Float32Array(TRAIL_SEGMENTS * 2 * 3);
    const uvs = new Float32Array(TRAIL_SEGMENTS * 2 * 2);
    const indices: number[] = [];
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      const u = i / (TRAIL_SEGMENTS - 1);
      uvs[i * 4] = u;
      uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = u;
      uvs[i * 4 + 3] = 1;
      if (i < TRAIL_SEGMENTS - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
      this.trailBasePts.push(new THREE.Vector3());
      this.trailTipPts.push(new THREE.Vector3());
    }
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    this.trailGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.trailGeo.setIndex(indices);
    // Crescent blade slash ribbon shader: bright white-gold cutting edge + smooth hero-accent crescent fade
    this.trailMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0x7ef0ff) },
        uEdgeColor: { value: new THREE.Color(0xfff6dc) },
        uOpacity: { value: 0.72 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uEdgeColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          // vUv.x: 0 = leading blade edge, 1 = fading tail; vUv.y: 0 = grip, 1 = weapon tip
          float tailFade = pow(1.0 - vUv.x, 1.75);
          float leadSoft = smoothstep(0.0, 0.08, vUv.x) * 0.35 + 0.65;
          float tipMask = smoothstep(0.08, 0.72, vUv.y);
          float hotEdge = smoothstep(0.68, 1.0, vUv.y) * pow(1.0 - vUv.x, 0.85);
          vec3 col = mix(uColor, uEdgeColor, hotEdge * 0.88);
          float alpha = tailFade * leadSoft * tipMask * uOpacity;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.trailMesh = new THREE.Mesh(this.trailGeo, this.trailMat);
    this.trailMesh.frustumCulled = false;
    this.trailMesh.visible = false;
    this.root.add(this.trailMesh);

    // 2. Pooled velocity-aligned razor hit sparks (stretched strictly along +Y so quaternion alignment needles along velocity!)
    const sparkGeo = new THREE.OctahedronGeometry(0.048, 0);
    sparkGeo.scale(0.28, 3.6, 0.28);
    this.sparkBatch = new THREE.InstancedMesh(
      sparkGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      MAX_SPARKS
    );
    this.sparkBatch.count = 0;
    this.sparkBatch.frustumCulled = false;
    this.root.add(this.sparkBatch);
    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparks.push({
        active: false,
        age: 0,
        life: 0.24,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 1,
        color: new THREE.Color(0xffd27a),
      });
    }

    // 2b. Pooled crossed Hit-Flash impact starbursts (instant crisp white-gold slash cross at impact point)
    this.hitFlashGeo = new THREE.PlaneGeometry(1.0, 1.0);
    for (let i = 0; i < MAX_HIT_FLASHES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfff0c8,
        map: this.hitFlashTex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const grp = new THREE.Group();
      const p1 = new THREE.Mesh(this.hitFlashGeo, mat);
      const p2 = new THREE.Mesh(this.hitFlashGeo, mat);
      p2.rotation.y = Math.PI * 0.5;
      const p3 = new THREE.Mesh(this.hitFlashGeo, mat);
      p3.rotation.x = Math.PI * 0.5;
      grp.add(p1, p2, p3);
      grp.visible = false;
      this.root.add(grp);
      this.hitFlashes.push({ active: false, age: 0, life: 0.14, s0: 0.5, s1: 1.5, group: grp, mat });
    }

    // 3. Pooled soft-feathered shockwave / Musou sigil ground decals (replaces harsh solid RingGeometry!)
    const ringGeo = new THREE.PlaneGeometry(2.0, 2.0);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < MAX_RINGS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd27a,
        map: this.shockwaveTex,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.rings.push({
        active: false,
        age: 0,
        life: 0.45,
        x: 0,
        y: 0,
        z: 0,
        r0: 0.6,
        r1: 4.5,
        spin: 1.4,
        baseOpacity: 0.78,
        mesh,
        mat,
      });
    }

    // 4. Pooled rising silk-aura Musou energy pillars & Zhuge Liang lightning strikes
    const boltGeo = new THREE.CylinderGeometry(0.9, 0.55, 8.5, 32, 1, true);
    boltGeo.translate(0, 4.25, 0);
    for (let i = 0; i < MAX_BOLTS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd478,
        map: this.musouPillarTex,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(boltGeo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.bolts.push({ active: false, age: 0, life: 0.42, baseRadius: 1.0, mesh, mat });
    }

    // 5. Huang Zhong arrows batch
    const arrowGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.9, 5);
    arrowGeo.rotateX(Math.PI / 2);
    this.arrowBatch = new THREE.InstancedMesh(
      arrowGeo,
      new THREE.MeshBasicMaterial({ color: 0xffd978 }),
      MAX_ARROWS
    );
    this.arrowBatch.count = 0;
    this.arrowBatch.frustumCulled = false;
    this.root.add(this.arrowBatch);

    // 6. Musou / C-move crescent wave projectiles
    const waveGeo = new THREE.TorusGeometry(1.1, 0.12, 8, 22, Math.PI * 0.9);
    waveGeo.rotateX(Math.PI / 2);
    this.waveBatch = new THREE.InstancedMesh(
      waveGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffc857,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      MAX_WAVES
    );
    this.waveBatch.count = 0;
    this.waveBatch.frustumCulled = false;
    this.root.add(this.waveBatch);

    // 7. Dynasty Warriors–inspired steamed meat bun in woven bamboo steamer (竹笼荷叶大肉包):
    //    - Plump 12-pleat glazed meat bun with warm crimson crown stamp
    //    - Lush lotus leaf liner tucked neatly inside
    //    - Authentic woven bamboo steamer rim
    //    - Soft feathered emerald healing aura beneath
    const bunGeo = new THREE.SphereGeometry(0.185, 24, 16);
    const bp = bunGeo.getAttribute('position');
    for (let i = 0; i < bp.count; i++) {
      let bx = bp.getX(i);
      let by = bp.getY(i);
      let bz = bp.getZ(i);
      const r = Math.hypot(bx, bz);
      const ang = Math.atan2(bz, bx);
      if (by < 0) {
        by *= 0.36;
      } else {
        const crown = by / 0.185;
        const pleat = Math.sin(ang * 12 + crown * 2.4) * 0.0095 * Math.sin(crown * Math.PI);
        const topPinch = crown > 0.76 ? (crown - 0.76) * 0.048 : 0;
        const radScale = 1.08 + pleat * 3.8;
        bx *= radScale;
        bz *= radScale;
        by = by * 0.74 + topPinch + pleat * 0.65;
      }
      if (r < 0.025 && by > 0.09) by += 0.014;
      bp.setXYZ(i, bx, by + 0.145, bz);
    }
    bunGeo.computeVertexNormals();
    this.bunBatch = new THREE.InstancedMesh(
      bunGeo,
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.bunTex,
        roughness: 0.42,
        metalness: 0.02,
        emissive: 0x483010,
        emissiveIntensity: 0.18,
      }),
      MAX_BUNS
    );
    this.bunBatch.count = 0;
    this.bunBatch.frustumCulled = false;

    // Fresh lotus-leaf liner nestled inside the bamboo steamer basket
    const leafGeo = new THREE.CylinderGeometry(0.245, 0.21, 0.018, 18, 1);
    const lp = leafGeo.getAttribute('position');
    for (let i = 0; i < lp.count; i++) {
      const lx = lp.getX(i);
      const ly = lp.getY(i);
      const lz = lp.getZ(i);
      const ang = Math.atan2(lz, lx);
      const r = Math.hypot(lx, lz);
      const scallop = r > 0.14 ? Math.sin(ang * 8) * 0.009 + (r - 0.14) * 0.18 : 0;
      lp.setY(i, ly + scallop + 0.085);
    }
    leafGeo.computeVertexNormals();
    this.bunLeafBatch = new THREE.InstancedMesh(
      leafGeo,
      new THREE.MeshStandardMaterial({
        color: 0x35884a,
        roughness: 0.52,
        metalness: 0.04,
        emissive: 0x0c3416,
        emissiveIntensity: 0.24,
      }),
      MAX_BUNS
    );
    this.bunLeafBatch.count = 0;
    this.bunLeafBatch.frustumCulled = false;

    // Woven bamboo dim-sum steamer basket cradling the lotus leaf and bun
    const steamerGeo = new THREE.CylinderGeometry(0.275, 0.258, 0.125, 20, 1, false);
    steamerGeo.translate(0, 0.068, 0);
    this.bunSteamerBatch = new THREE.InstancedMesh(
      steamerGeo,
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.steamerTex,
        roughness: 0.68,
        metalness: 0.04,
        emissive: 0x2a1c0a,
        emissiveIntensity: 0.16,
      }),
      MAX_BUNS
    );
    this.bunSteamerBatch.count = 0;
    this.bunSteamerBatch.frustumCulled = false;

    // Soft feathered emerald healing aura beneath the bamboo steamer (zero harsh flat ring!)
    const bunRingGeo = new THREE.PlaneGeometry(0.95, 0.95);
    bunRingGeo.rotateX(-Math.PI / 2);
    this.bunRingBatch = new THREE.InstancedMesh(
      bunRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x62f29a,
        map: this.softGlowTex,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      MAX_BUNS
    );
    this.bunRingBatch.count = 0;
    this.bunRingBatch.frustumCulled = false;
    this.root.add(this.bunSteamerBatch, this.bunLeafBatch, this.bunBatch, this.bunRingBatch);

    // 8. Boss attack ground telegraphs (smooth translucent red warning zones)
    const tcGeo = new THREE.PlaneGeometry(2, 2);
    tcGeo.rotateX(-Math.PI / 2);
    this.telegraphCircle = new THREE.Mesh(
      tcGeo,
      new THREE.MeshBasicMaterial({
        color: 0xff3224,
        map: this.shockwaveTex,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.telegraphCircle.visible = false;

    const tlGeo = new THREE.PlaneGeometry(1, 1);
    tlGeo.rotateX(-Math.PI / 2);
    tlGeo.translate(0, 0, 0.5);
    this.telegraphLane = new THREE.Mesh(
      tlGeo,
      new THREE.MeshBasicMaterial({
        color: 0xff2b20,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.telegraphLane.visible = false;
    this.root.add(this.telegraphCircle, this.telegraphLane);
  }

  setHeroAccent(hexCss: string): void {
    this.accentColor.set(hexCss);
    this.trailMat.uniforms.uColor.value.copy(this.accentColor).lerp(_white, 0.25);
    (this.waveBatch.material as THREE.MeshBasicMaterial).color.copy(this.accentColor);
  }

  bindEvents(): void {
    this.unbindEvents();
    this.unsubs.push(
      on('hit', (e: { x: number; y: number; z: number; heavy?: boolean; killed?: boolean }) => {
        const hy = ground(e.x, e.z) + (e.y || 1.05);
        const count = e.heavy || e.killed ? 7 : 3;
        const sparkCol = e.heavy ? 0xffc660 : 0xffe4a0;
        this.spawnSparks(e.x, hy, e.z, count, sparkCol, e.heavy ? 1.25 : 0.9);
        this.spawnHitFlash(e.x, hy, e.z, e.heavy || e.killed ? 0.55 : 0.35, e.heavy || e.killed ? 1.55 : 1.0, e.heavy ? 0xffd278 : 0xfff2cc);
      }),
      on('shield:block', (e: { x: number; y: number; z: number }) => {
        const hy = ground(e.x, e.z) + (e.y || 1.05);
        this.spawnSparks(e.x, hy, e.z, 8, 0x8ae6ff, 1.1);
        this.spawnHitFlash(e.x, hy, e.z, 0.45, 1.35, 0x9ef0ff);
        this.spawnRing(e.x, ground(e.x, e.z) + 0.14, e.z, 0.35, 1.85, 0x76dcff, 0.26, 0.65);
      }),
      on('captain:sweep', (e: { x: number; z: number }) => {
        this.spawnRing(e.x, ground(e.x, e.z) + 0.12, e.z, 0.7, 2.9, 0xff8c42, 0.32, 0.68);
      }),
      on('musou:start', (e: { x?: number; z?: number }) => {
        if (typeof e?.x === 'number' && typeof e?.z === 'number') {
          const gy = ground(e.x, e.z);
          // Ground shockwave & rising outer embers frame the dramatic closeup without obstructing the hero's face
          this.spawnRing(e.x, gy + 0.14, e.z, 0.6, 5.8, this.accentColor.getHex(), 0.48, 0.82);
          this.spawnSparks(e.x, gy + 0.5, e.z, 12, this.accentColor.getHex(), 1.15);
        }
      }),
      on('musou:burst', (e: { x: number; z: number }) => {
        const gy = ground(e.x, e.z);
        const col = this.accentColor.getHex();
        // Multi-layered Musou climax: rising silk energy pillar + dual shockwaves + starburst + ember storm
        this.spawnBolt(e.x, gy, e.z, col, 1.85, 0.52);
        this.spawnRing(e.x, gy + 0.14, e.z, 0.9, 9.2, col, 0.52, 0.88);
        this.spawnRing(e.x, gy + 0.18, e.z, 0.4, 5.4, 0xffe49c, 0.36, 0.78);
        this.spawnHitFlash(e.x, gy + 1.25, e.z, 1.1, 3.6, 0xfff0be);
        this.spawnSparks(e.x, gy + 1.15, e.z, 26, 0xffd27a, 1.45);
      }),
      on('musou:fx', (e: { kind?: string; r?: number; x: number; y?: number; z: number }) => {
        const gy = ground(e.x, e.z);
        const rad = e.r || 5.2;
        const col = this.accentColor.getHex();
        this.spawnRing(e.x, gy + 0.14, e.z, 0.65, rad, col, 0.46, 0.8);
        if (e.kind === 'bolt' || e.kind === 'rain' || e.kind === 'beam' || e.kind === 'roar') {
          this.spawnBolt(e.x, gy, e.z, col, e.kind === 'roar' ? 1.65 : 0.85, 0.36);
        }
        this.spawnHitFlash(e.x, gy + 1.0, e.z, 0.7, 2.2, col);
        this.spawnSparks(e.x, gy + 1.0, e.z, 12, 0xffdc8a, 1.2);
      }),
      on('actor:strike', (e: { x: number; z: number; r?: number; kind?: string }) => {
        const gy = ground(e.x, e.z);
        this.spawnRing(e.x, gy + 0.15, e.z, 0.75, Math.max(3.5, e.r || 4.8), 0xff4c2e, 0.46, 0.8);
        this.spawnHitFlash(e.x, gy + 0.95, e.z, 0.7, 2.3, 0xff8244);
        this.spawnSparks(e.x, gy + 0.9, e.z, 14, 0xff7038, 1.2);
      }),
      on('arrow:burst', (e: { x: number; z: number; r?: number; fire?: boolean }) => {
        const gy = ground(e.x, e.z);
        const col = e.fire ? 0xff7c24 : 0xffd466;
        this.spawnRing(e.x, gy + 0.14, e.z, 0.45, e.r || 3.4, col, 0.34, 0.72);
        this.spawnSparks(e.x, gy + 0.8, e.z, 9, col, 1.05);
      }),
      on('enemy:arrow', (e: { x: number; y?: number; z: number; tx: number; ty?: number; tz: number; speed?: number; big?: boolean }) => {
        this.spawnEnemyArrow(e.x, e.y ?? 1.35, e.z, e.tx, e.ty ?? 1.05, e.tz, e.speed ?? 28, !!e.big);
      }),
      on('land', (e: { x: number; z: number; hard?: boolean }) => {
        if (e.hard) {
          this.spawnRing(e.x, ground(e.x, e.z) + 0.08, e.z, 0.35, 2.2, 0xd8cdb8, 0.3, 0.48);
        }
      })
    );
  }

  unbindEvents(): void {
    for (const off of this.unsubs) off();
    this.unsubs.length = 0;
  }

  /** Reset all pooled visual effects between battles so stale decals/bolts never bleed into a new session. */
  reset(): void {
    this.trailActive = false;
    this.trailMesh.visible = false;
    for (const sp of this.sparks) sp.active = false;
    this.sparkBatch.count = 0;
    this.sparkBatch.instanceMatrix.needsUpdate = true;
    for (const hf of this.hitFlashes) {
      hf.active = false;
      hf.group.visible = false;
    }
    for (const r of this.rings) {
      r.active = false;
      r.mesh.visible = false;
    }
    for (const b of this.bolts) {
      b.active = false;
      b.mesh.visible = false;
    }
    for (const ea of this.enemyArrows) ea.active = false;
    this.arrowBatch.count = 0;
    this.arrowBatch.instanceMatrix.needsUpdate = true;
    this.waveBatch.count = 0;
    this.waveBatch.instanceMatrix.needsUpdate = true;
    this.bunBatch.count = 0;
    this.bunBatch.instanceMatrix.needsUpdate = true;
    this.bunLeafBatch.count = 0;
    this.bunLeafBatch.instanceMatrix.needsUpdate = true;
    this.bunSteamerBatch.count = 0;
    this.bunSteamerBatch.instanceMatrix.needsUpdate = true;
    this.bunRingBatch.count = 0;
    this.bunRingBatch.instanceMatrix.needsUpdate = true;
    this.telegraphCircle.visible = false;
    this.telegraphLane.visible = false;
  }

  private spawnEnemyArrow(
    x: number,
    y: number,
    z: number,
    tx: number,
    ty: number,
    tz: number,
    speed: number,
    big: boolean
  ): void {
    const dx = tx - x;
    const dz = tz - z;
    const dist = Math.hypot(dx, dz) || 1;
    const travel = Math.min(0.75, Math.max(0.18, dist / Math.max(12, speed)));
    const vx = dx / travel;
    const vz = dz / travel;
    const vy = (ty - y) / travel + 0.5 * 4.5 * travel;
    let slot = this.enemyArrows.find((ea) => !ea.active);
    if (!slot && this.enemyArrows.length < 32) {
      slot = { active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0.4, big: false };
      this.enemyArrows.push(slot);
    }
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.age = 0;
    slot.life = travel + 0.08;
    slot.big = big;
  }

  private spawnSparks(x: number, y: number, z: number, count: number, colorHex: number, speedMul = 1): void {
    let spawned = 0;
    for (let i = 0; i < this.sparks.length && spawned < count; i++) {
      const sp = this.sparks[i];
      if (sp.active) continue;
      sp.active = true;
      sp.age = 0;
      sp.life = 0.18 + (i % 5) * 0.032;
      sp.x = x;
      sp.y = y;
      sp.z = z;
      const a = (spawned / Math.max(1, count)) * Math.PI * 2 + i * 0.73;
      const speed = (4.2 + (i % 4) * 1.8) * speedMul;
      sp.vx = Math.cos(a) * speed;
      sp.vy = (2.1 + (i % 3) * 1.7) * speedMul;
      sp.vz = Math.sin(a) * speed;
      sp.scale = (0.75 + (i % 3) * 0.25) * Math.min(1.3, speedMul);
      sp.color.setHex(colorHex);
      if (spawned % 2 === 0) sp.color.lerp(_white, 0.35);
      spawned++;
    }
  }

  private spawnHitFlash(x: number, y: number, z: number, s0: number, s1: number, colorHex: number): void {
    for (const hf of this.hitFlashes) {
      if (hf.active) continue;
      hf.active = true;
      hf.age = 0;
      hf.life = 0.14;
      hf.s0 = s0;
      hf.s1 = s1;
      hf.mat.color.setHex(colorHex);
      hf.mat.opacity = 0.95;
      hf.group.position.set(x, y, z);
      hf.group.rotation.set(Math.random() * 0.5, Math.random() * Math.PI, Math.random() * 0.5);
      hf.group.scale.setScalar(s0);
      hf.group.visible = true;
      return;
    }
  }

  private spawnRing(
    x: number,
    y: number,
    z: number,
    r0: number,
    r1: number,
    colorHex: number,
    life = 0.42,
    opacity = 0.78
  ): void {
    for (const r of this.rings) {
      if (r.active) continue;
      r.active = true;
      r.age = 0;
      r.life = life;
      r.x = x;
      r.y = y;
      r.z = z;
      r.r0 = r0;
      r.r1 = r1;
      r.spin = (Math.random() > 0.5 ? 1 : -1) * (1.2 + Math.random() * 1.0);
      r.baseOpacity = opacity;
      r.mat.color.setHex(colorHex);
      r.mesh.position.set(x, y, z);
      r.mesh.rotation.y = Math.random() * Math.PI * 2;
      r.mesh.visible = true;
      return;
    }
  }

  private spawnBolt(x: number, y: number, z: number, colorHex: number, radius = 1.0, life = 0.36): void {
    for (const b of this.bolts) {
      if (b.active) continue;
      b.active = true;
      b.age = 0;
      b.life = life;
      b.baseRadius = radius;
      b.mat.color.setHex(colorHex);
      b.mesh.position.set(x, y, z);
      b.mesh.rotation.y = Math.random() * Math.PI * 2;
      b.mesh.visible = true;
      return;
    }
  }

  update(game: SimGameState, heroView: { getWeaponSegment(a: THREE.Vector3, b: THREE.Vector3): boolean } | null, dt: number): void {
    if (this.disposed) return;
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    const h = game.hero;

    // 1. Update continuous crescent weapon ribbon trail (guard against sudden large jumps/teleports)
    const swinging = h.state === 'attack' || h.state === 'musou';
    if (swinging && heroView && heroView.getWeaponSegment(_basePos, _tipPos)) {
      if (this.trailActive && this.trailBasePts[0].distanceToSquared(_basePos) > 9) {
        this.trailActive = false;
      }
      if (!this.trailActive) {
        for (let i = 0; i < TRAIL_SEGMENTS; i++) {
          this.trailBasePts[i].copy(_basePos);
          this.trailTipPts[i].copy(_tipPos);
        }
        this.trailActive = true;
      } else {
        for (let i = TRAIL_SEGMENTS - 1; i > 0; i--) {
          this.trailBasePts[i].copy(this.trailBasePts[i - 1]);
          this.trailTipPts[i].copy(this.trailTipPts[i - 1]);
        }
        this.trailBasePts[0].copy(_basePos);
        this.trailTipPts[0].copy(_tipPos);
      }
      const attr = this.trailGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < TRAIL_SEGMENTS; i++) {
        const b = this.trailBasePts[i];
        const t = this.trailTipPts[i];
        attr.setXYZ(i * 2, b.x, b.y, b.z);
        attr.setXYZ(i * 2 + 1, t.x, t.y, t.z);
      }
      attr.needsUpdate = true;
      this.trailMat.uniforms.uOpacity.value = h.state === 'musou' ? 0.92 : 0.76;
      this.trailMesh.visible = true;
    } else {
      this.trailActive = false;
      this.trailMesh.visible = false;
    }

    // 2. Step velocity-aligned razor sparks pool
    let sparkCount = 0;
    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i];
      if (!sp.active) continue;
      sp.age += clampedDt;
      if (sp.age >= sp.life) {
        sp.active = false;
        continue;
      }
      sp.vy -= 13 * clampedDt;
      sp.vx *= 0.94;
      sp.vz *= 0.94;
      sp.x += sp.vx * clampedDt;
      sp.y += sp.vy * clampedDt;
      sp.z += sp.vz * clampedDt;
      const u = 1 - sp.age / sp.life;
      _p.set(sp.x, sp.y, sp.z);
      _s.set(sp.vx, sp.vy, sp.vz);
      const lenSq = _s.lengthSq();
      if (lenSq > 1e-6) {
        _s.multiplyScalar(1 / Math.sqrt(lenSq));
        _q.setFromUnitVectors(_up, _s);
      } else {
        _q.identity();
      }
      const speedStretch = Math.min(1.6, 0.65 + Math.sqrt(lenSq) * 0.1);
      _s.set(sp.scale * u, sp.scale * u * speedStretch, sp.scale * u);
      _m4.compose(_p, _q, _s);
      this.sparkBatch.setMatrixAt(sparkCount, _m4);
      this.sparkBatch.setColorAt(sparkCount, sp.color);
      sparkCount++;
    }
    this.sparkBatch.count = sparkCount;
    this.sparkBatch.instanceMatrix.needsUpdate = true;
    if (this.sparkBatch.instanceColor) this.sparkBatch.instanceColor.needsUpdate = true;

    // 2b. Step crossed Hit-Flash starbursts
    for (const hf of this.hitFlashes) {
      if (!hf.active) continue;
      hf.age += clampedDt;
      if (hf.age >= hf.life) {
        hf.active = false;
        hf.group.visible = false;
        continue;
      }
      const u = hf.age / hf.life;
      const easeOut = 1 - (1 - u) * (1 - u);
      hf.group.scale.setScalar(THREE.MathUtils.lerp(hf.s0, hf.s1, easeOut));
      hf.mat.opacity = (1 - u) * (1 - u) * 0.95;
    }

    // 3. Step soft-feathered shockwave rings
    for (const r of this.rings) {
      if (!r.active) continue;
      r.age += clampedDt;
      if (r.age >= r.life) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const u = r.age / r.life;
      const rad = THREE.MathUtils.lerp(r.r0, r.r1, 1 - (1 - u) * (1 - u));
      r.mesh.scale.setScalar(rad);
      r.mesh.rotation.y += r.spin * clampedDt;
      r.mat.opacity = (1 - u) * (1 - u) * r.baseOpacity;
    }

    // 4. Step rising silk-aura Musou energy pillars
    for (const b of this.bolts) {
      if (!b.active) continue;
      b.age += clampedDt;
      if (b.age >= b.life) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
      const u = b.age / b.life;
      const radScale = b.baseRadius * (0.75 + u * 0.85);
      b.mesh.scale.set(radScale, 0.8 + u * 0.45, radScale);
      b.mesh.rotation.y += clampedDt * 2.8;
      b.mat.opacity = (1 - u) * (1 - u) * 0.82;
    }

    // 5. Sync Huang Zhong arrows if active
    let arrowN = 0;
    const proj = game.musou?.proj;
    if (proj && proj.st) {
      const cap = proj.st.length;
      for (let i = 0; i < cap && arrowN < MAX_ARROWS; i++) {
        if (!proj.st[i]) continue;
        const ax = proj.x[i] as number;
        const az = proj.z[i] as number;
        const ay = ground(ax, az) + (proj.y[i] as number);
        _p.set(ax, ay, az);
        const yaw = Math.atan2(proj.vx[i], proj.vz[i]);
        const horiz = Math.hypot(proj.vx[i], proj.vz[i]) || 1;
        const pitch = -Math.atan2(proj.vy[i], horiz);
        _e.set(pitch, yaw, 0, 'YXZ');
        _q.setFromEuler(_e);
        _s.setScalar(proj.big?.[i] ? 1.8 : 1.0);
        _m4.compose(_p, _q, _s);
        this.arrowBatch.setMatrixAt(arrowN++, _m4);
      }
    }
    // 5b. Sync visual enemy arrows (Table 2 archers + Xiahou Yuan piercing volleys)
    for (let i = 0; i < this.enemyArrows.length; i++) {
      const ea = this.enemyArrows[i];
      if (!ea.active) continue;
      ea.age += dt;
      if (ea.age >= ea.life) {
        ea.active = false;
        continue;
      }
      ea.x += ea.vx * dt;
      ea.y += ea.vy * dt;
      ea.z += ea.vz * dt;
      ea.vy -= 4.5 * dt;
      if (arrowN < MAX_ARROWS) {
        const ay = ground(ea.x, ea.z) + Math.max(0.25, ea.y);
        _p.set(ea.x, ay, ea.z);
        const yaw = Math.atan2(ea.vx, ea.vz);
        const horiz = Math.hypot(ea.vx, ea.vz) || 1;
        const pitch = -Math.atan2(ea.vy, horiz);
        _e.set(pitch, yaw, 0, 'YXZ');
        _q.setFromEuler(_e);
        _s.setScalar(ea.big ? 1.55 : 1.05);
        _m4.compose(_p, _q, _s);
        this.arrowBatch.setMatrixAt(arrowN++, _m4);
      }
    }
    this.arrowBatch.count = arrowN;
    this.arrowBatch.instanceMatrix.needsUpdate = true;

    // 6. Sync wave projectiles from scripted Musou / C-moves
    let waveN = 0;
    const waves = game.musou?.waves;
    if (Array.isArray(waves)) {
      for (let i = 0; i < waves.length && waveN < MAX_WAVES; i++) {
        const w = waves[i];
        if (!w || w.t >= w.life) continue;
        _p.set(w.x, ground(w.x, w.z) + 1.1, w.z);
        _e.set(0, w.yaw || 0, 0);
        _q.setFromEuler(_e);
        _s.setScalar(Math.max(1, (w.r || 2.2) * 0.7));
        _m4.compose(_p, _q, _s);
        this.waveBatch.setMatrixAt(waveN++, _m4);
      }
    }
    this.waveBatch.count = waveN;
    this.waveBatch.instanceMatrix.needsUpdate = true;

    // 7. Sync Dynasty Warriors–style bamboo steamer + lotus leaf + glazed steamed meat bun pickups
    let bunN = 0;
    const buns = game.pickups?.list;
    if (Array.isArray(buns)) {
      for (let i = 0; i < buns.length && bunN < MAX_BUNS; i++) {
        const b = buns[i];
        const gy = ground(b.x, b.z);
        const hover = 0.06 + Math.sin(b.t * 0.1) * 0.04;
        const sc = b.big ? 1.24 : 1.0;
        _p.set(b.x, gy + hover, b.z);
        _e.set(0, b.t * 0.028, 0);
        _q.setFromEuler(_e);
        _s.setScalar(sc);
        _m4.compose(_p, _q, _s);
        this.bunSteamerBatch.setMatrixAt(bunN, _m4);
        this.bunLeafBatch.setMatrixAt(bunN, _m4);
        this.bunBatch.setMatrixAt(bunN, _m4);

        const ringPulse = sc * (0.9 + 0.14 * Math.sin(b.t * 0.15));
        _p.set(b.x, gy + 0.04, b.z);
        _e.set(0, -b.t * 0.02, 0);
        _q.setFromEuler(_e);
        _s.set(ringPulse, 1, ringPulse);
        _m4.compose(_p, _q, _s);
        this.bunRingBatch.setMatrixAt(bunN, _m4);
        bunN++;
      }
    }
    this.bunSteamerBatch.count = bunN;
    this.bunSteamerBatch.instanceMatrix.needsUpdate = true;
    this.bunLeafBatch.count = bunN;
    this.bunLeafBatch.instanceMatrix.needsUpdate = true;
    this.bunBatch.count = bunN;
    this.bunBatch.instanceMatrix.needsUpdate = true;
    this.bunRingBatch.count = bunN;
    this.bunRingBatch.instanceMatrix.needsUpdate = true;

    // 8. Sync Boss telegraph ground warning decals
    let showCircle = false;
    let showLane = false;
    for (const a of game.actors?.list || []) {
      if (!game.actors.foe(a) || a.state !== 'attack' || !a.atk) continue;
      const k = a.atk;
      if (k.t > k.w + k.a) continue;
      const D = k.A;
      const pulse = 0.36 + 0.2 * Math.sin(k.t * 0.45);
      if (D.shape === 'lane') {
        showLane = true;
        this.telegraphLane.position.set(k.x, ground(k.x, k.z) + 0.09, k.z);
        this.telegraphLane.rotation.set(0, k.yaw, 0);
        this.telegraphLane.scale.set(D.w || 2.4, 1, D.len || 8.5);
        (this.telegraphLane.material as THREE.MeshBasicMaterial).opacity = pulse;
      } else {
        showCircle = true;
        const ox = D.shape === 'leap' ? k.tx : k.x;
        const oz = D.shape === 'leap' ? k.tz : k.z;
        this.telegraphCircle.position.set(ox, ground(ox, oz) + 0.09, oz);
        this.telegraphCircle.scale.setScalar(D.r || 4.5);
        (this.telegraphCircle.material as THREE.MeshBasicMaterial).opacity = pulse;
      }
      break;
    }
    this.telegraphCircle.visible = showCircle;
    this.telegraphLane.visible = showLane;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unbindEvents();
    this.trailGeo.dispose();
    this.trailMat.dispose();
    this.sparkBatch.geometry.dispose();
    (this.sparkBatch.material as THREE.Material).dispose();
    this.sparkBatch.dispose();
    this.hitFlashGeo.dispose();
    for (const hf of this.hitFlashes) {
      hf.mat.dispose();
    }
    for (const r of this.rings) {
      r.mat.dispose();
    }
    if (this.rings[0]) this.rings[0].mesh.geometry.dispose();
    for (const b of this.bolts) {
      b.mat.dispose();
    }
    if (this.bolts[0]) this.bolts[0].mesh.geometry.dispose();
    this.arrowBatch.geometry.dispose();
    (this.arrowBatch.material as THREE.Material).dispose();
    this.arrowBatch.dispose();
    this.waveBatch.geometry.dispose();
    (this.waveBatch.material as THREE.Material).dispose();
    this.waveBatch.dispose();
    this.bunBatch.geometry.dispose();
    (this.bunBatch.material as THREE.Material).dispose();
    this.bunBatch.dispose();
    this.bunLeafBatch.geometry.dispose();
    (this.bunLeafBatch.material as THREE.Material).dispose();
    this.bunLeafBatch.dispose();
    this.bunSteamerBatch.geometry.dispose();
    (this.bunSteamerBatch.material as THREE.Material).dispose();
    this.bunSteamerBatch.dispose();
    this.bunRingBatch.geometry.dispose();
    (this.bunRingBatch.material as THREE.Material).dispose();
    this.bunRingBatch.dispose();
    this.telegraphCircle.geometry.dispose();
    (this.telegraphCircle.material as THREE.Material).dispose();
    this.telegraphLane.geometry.dispose();
    (this.telegraphLane.material as THREE.Material).dispose();
    this.shockwaveTex.dispose();
    this.hitFlashTex.dispose();
    this.musouPillarTex.dispose();
    this.softGlowTex.dispose();
    this.bunTex.dispose();
    this.steamerTex.dispose();
    this.root.removeFromParent();
  }
}
