// Application-level BattleRuntime: owns the SINGLE WebGLRenderer, single RAF loop, GameClock,
// WorldRenderer, CameraRig, VfxSystem, CrowdView, OfficerViews, PortraitRenderer, AudioSystem, InputAdapter,
// and isolated BattleSession instances with strict session-ID ownership and atomic scene handoffs.
import * as THREE from 'three';
import { GameClock } from './GameClock';
import { BattleSession } from '../session/BattleSession';
import { WorldRenderer } from '../world/WorldRenderer';
import { pbrTextures } from '../world/ProceduralPbrTextures';
import { CameraRig } from '../render/CameraRig';
import { OfficerView } from '../render/OfficerView';
import { CrowdView } from '../render/CrowdView';
import { VfxSystem } from '../render/VfxSystem';
import { PortraitRenderer } from '../render/PortraitRenderer';
import { AudioSystem } from '../audio/AudioSystem';
import { InputAdapter } from '../input/InputAdapter';
import { FloatingCombatCanvas, HitStopController } from '../effects/GameFeel';
import { assetManager } from '../assets/AssetManager';
import { disposeWeaponSharedMaterials } from '../assets/weaponFactory';
import { disposeAccessorySharedMaterials } from '../assets/accessories';
import {
  QUALITY_PRESETS,
  detectDefaultPowerSave,
  isMobileDevice,
  resolveEffectiveDpr,
  type QualityPreset,
} from '../config/qualityConfig';
import { CROWD_ALLY_SLOTS, CROWD_GRUNT_SLOTS, CROWD_OFFICER_SLOTS, HUD_SNAPSHOT_HZ } from '../config/renderConstants';
import { CHARS } from '../sim/chars/index.js';
import { ground } from '../sim/world/map.js';
import { chapter as getChapter } from '../sim/story/chapters.js';
import { on } from '../sim/core/events.js';
import { tText } from '../i18n/i18n';
import type {
  BattleEvent,
  BattleStartRequest,
  CharacterId,
  HudSnapshot,
  Locale,
  QualityTier,
} from '../types/contracts';

export interface RuntimeListeners {
  onHudSnapshot: (snap: HudSnapshot) => void;
  onEvent: (ev: BattleEvent) => void;
  onPortraitReady?: (id: string, url: string) => void;
}

export class BattleRuntime {
  readonly input = new InputAdapter();
  readonly audio = new AudioSystem();

  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private clock = new GameClock();
  private world: WorldRenderer;
  private cameraRig: CameraRig;
  private vfx = new VfxSystem();
  private portraits = new PortraitRenderer();
  private hitStop = new HitStopController();
  private combatOverlay: FloatingCombatCanvas;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private listeners: RuntimeListeners;
  private quality: QualityPreset;

  // Stage preview scene (used on Title / Select / Result screens; never overlaps with active battle hero)
  private previewScene = new THREE.Scene();
  private previewCamera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 100);
  private previewKeyLight: THREE.DirectionalLight | null = null;
  private previewRimLight: THREE.DirectionalLight | null = null;
  private previewRimTargetColor = new THREE.Color(0x6ec8ff);
  private readonly previewRimBlendBase = new THREE.Color(0x9ed8ff);
  private readonly heroSimScratch = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    state: 'idle',
    move: null as string | null | undefined,
    moveSeq: 0 as number | undefined,
    speed: 0 as number | undefined,
    dead: false as boolean | undefined,
    aimCharge: 0,
  };
  private readonly actorSimScratch = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    state: 'idle',
    move: null as string | null | undefined,
    moveT: 0 as number | undefined,
    speed: 0 as number | undefined,
    dead: false as boolean | undefined,
    flash: 0 as number | undefined,
  };
  private needsStaticRender = true;
  private previewFireLights: THREE.PointLight[] = [];
  private previewFlames: Array<{ sprite: THREE.Sprite; baseY: number; baseScaleX: number; baseScaleY: number; phase: number; speed: number }> = [];
  private previewBanners: Array<{ geo: THREE.PlaneGeometry; basePos: Float32Array; phase: number }> = [];
  private previewEmbers: {
    points: THREE.Points;
    positions: Float32Array;
    speeds: Float32Array;
    phases: Float32Array;
    radii: Float32Array;
    origins: Float32Array;
  } | null = null;
  private previewStageTime = 0;
  private previewDisposables: Array<{ dispose(): void }> = [];
  private previewView: OfficerView | null = null;
  private previewIdentityId: string | null = null;
  private previewYaw = 0.24;
  private previewSwayTime = 0;
  private previewMode: 'none' | 'title' | 'select' | 'result' = 'title';
  private previewLoadSeq = 0;

  // Active battle state (strictly bound to activeSessionId)
  private activeSessionId = 0;
  private session: BattleSession | null = null;
  private heroView: OfficerView | null = null;
  private crowdView: CrowdView | null = null;
  private actorViews = new Map<string, OfficerView>();
  private loadingActors = new Set<string>();
  private actorRetryState = new Map<string, { attempts: number; nextAfterMs: number }>();
  private readonly activeActorKeys = new Set<string>();
  private battleEventUnsubs: Array<() => void> = [];

  private modeState: 'preview' | 'loading' | 'prologue' | 'battle' | 'paused' | 'result_loading' | 'result' = 'preview';
  private resultWon = true;
  private rafId: number | null = null;
  private hudAcc = 0;
  private fpsAvg = 60;
  private lastPerfTime = 0;
  private readonly frameRing = new Float64Array(180);
  private frameRingIdx = 0;
  private frameRingCount = 0;
  private coldStartMs = 0;
  private disposed = false;
  private locale: Locale = 'zh';
  private contextLost = false;
  private readonly isMobile = isMobileDevice();
  private powerSaveMode = detectDefaultPowerSave();
  private thermalDprScale = 1.0;
  private thermalHighLoadSec = 0;
  private thermalCoolSec = 0;
  private lastRenderTimeMs = 0;
  private lastResizeW = 1280;
  private lastResizeH = 720;

  setLocale(loc: Locale): void {
    this.locale = loc;
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.pause();
    this.listeners.onEvent({
      type: 'context-lost',
      message: tText(this.locale, 'contextLostMessage'),
    });
  };

  private handleContextRestored = () => {
    this.contextLost = false;
    try {
      this.envRenderTarget?.dispose();
      this.envRenderTarget = null;
      this.initProceduralIBL();
      this.portraits.dispose();
      this.portraits = new PortraitRenderer();
      this.renderer.shadowMap.needsUpdate = true;
      const markMaterialsDirty = (root: THREE.Object3D) => {
        root.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh && mesh.material) {
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) m.needsUpdate = true;
          }
        });
      };
      markMaterialsDirty(this.scene);
      markMaterialsDirty(this.previewScene);
    } catch {
      // Best-effort GPU state rebuild on context restore
    }
    this.listeners.onEvent({ type: 'context-restored' });
    this.needsStaticRender = true;
  };

  constructor(canvas: HTMLCanvasElement, qualityTier: QualityTier, listeners: RuntimeListeners) {
    this.canvas = canvas;
    this.listeners = listeners;
    this.quality = QUALITY_PRESETS[qualityTier] || QUALITY_PRESETS.medium;

    // Smooth non-pixelated WebGLRenderer: sRGB output + ACESFilmic tone mapping + calibrated exposure
    // On mobile tile GPUs, avoid heavy 4x MSAA and forced peak-clock high-performance mode to curb thermal throttling.
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isMobile && this.quality.antialias,
      powerPreference: this.isMobile ? 'default' : 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.03;
    this.renderer.shadowMap.enabled = this.quality.shadows && !this.powerSaveMode;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Skip synchronous gl.getProgramInfoLog() warnings (eliminates benign Windows ANGLE D3D11 HLSL X4122 logs & compile stalls)
    this.renderer.debug.checkShaderErrors = false;

    // Zero-CDN procedural HDR PMREM environment map for translucent armor shadow detail & metallic rim bounce
    this.initProceduralIBL();

    this.cameraRig = new CameraRig(Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight));
    this.world = new WorldRenderer(this.scene, this.quality);
    this.scene.add(this.vfx.root);
    this.combatOverlay = new FloatingCombatCanvas(canvas);

    this.setupPreviewStage();
    this.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);

    this.input.attach(canvas, {
      onPauseRequest: () => {
        if (this.modeState === 'battle') this.pause();
      },
      onUserGesture: () => this.audio.unlock(),
    });

    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.clock.resetBaseline();
    this.lastPerfTime = performance.now();
    this.startLoop();
  }

  /** Build a lightweight zero-CDN studio/sky-earth HDR cubemap via PMREMGenerator for crisp IBL reflections. */
  private initProceduralIBL(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x283244);

    // Sky hemisphere soft dome + warm overhead sun card + cool blue rim panel + warm earth bounce
    const skyGeo = new THREE.SphereGeometry(20, 16, 12);
    const skyMat = new THREE.MeshBasicMaterial({ color: 0x5c7ca8, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(skyGeo, skyMat));

    const sunCardGeo = new THREE.PlaneGeometry(14, 14);
    const sunCardMat = new THREE.MeshBasicMaterial({ color: 0xffe8c2, side: THREE.DoubleSide });
    const sunCard = new THREE.Mesh(sunCardGeo, sunCardMat);
    sunCard.position.set(10, 13, 10);
    sunCard.lookAt(0, 0, 0);
    envScene.add(sunCard);

    const rimCardGeo = new THREE.PlaneGeometry(16, 10);
    const rimCardMat = new THREE.MeshBasicMaterial({ color: 0x7cb8ff, side: THREE.DoubleSide });
    const rimCard = new THREE.Mesh(rimCardGeo, rimCardMat);
    rimCard.position.set(-12, 7, -11);
    rimCard.lookAt(0, 0, 0);
    envScene.add(rimCard);

    const groundCardGeo = new THREE.PlaneGeometry(24, 24);
    const groundCardMat = new THREE.MeshBasicMaterial({ color: 0x5c4632, side: THREE.DoubleSide });
    const groundCard = new THREE.Mesh(groundCardGeo, groundCardMat);
    groundCard.rotation.x = -Math.PI / 2;
    groundCard.position.set(0, -10, 0);
    envScene.add(groundCard);

    this.envRenderTarget = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.56;
    this.previewScene.environment = this.envRenderTarget.texture;
    this.previewScene.environmentIntensity = 0.62;

    skyGeo.dispose();
    skyMat.dispose();
    sunCardGeo.dispose();
    sunCardMat.dispose();
    rimCardGeo.dispose();
    rimCardMat.dispose();
    groundCardGeo.dispose();
    groundCardMat.dispose();
    pmrem.dispose();
  }

  /** Trigger visual animation hitstop (card-meat freeze) without altering 60 Hz deterministic simulation. */
  triggerHitStop(durationMs: number, slowScale = 0.05): void {
    this.hitStop.triggerHitStop(durationMs, slowScale);
  }

  private setupPreviewStage(): void {
    // Three Kingdoms Commander's War-Camp Dais ("点将台 · 烽火帅帐"):
    // Deep twilight war-camp atmosphere with sculpted multi-tier Han stone octagonal dais,
    // twin bronze fire braziers with live flickering flames & warm point lights, fluttering
    // war banners on lacquered pillars, rising golden embers, and misty mountain silhouettes.
    this.previewScene.background = new THREE.Color(0x111622);
    this.previewScene.fog = new THREE.FogExp2(0x131927, 0.036);

    // Sculpted cinematic 3-point + brazier lighting (prevents washed-out flat faces so pupils, brows,
    // skin contour, and scale-mail armor shine with crisp depth & contrast)
    const hemi = new THREE.HemisphereLight(0xa8c6f0, 0x3f2d20, 0.62);
    const key = new THREE.DirectionalLight(0xffeed6, 1.92);
    key.position.set(2.4, 3.9, 3.6);
    key.castShadow = this.quality.shadows;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.8;
    key.shadow.camera.far = 16.0;
    key.shadow.camera.left = -2.8;
    key.shadow.camera.right = 2.8;
    key.shadow.camera.top = 3.2;
    key.shadow.camera.bottom = -0.8;
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 2.8;
    key.shadow.intensity = 0.72;

    // Hero-themed crisp back rim light + subtle warm bronze kicker
    const rim = new THREE.DirectionalLight(0x6ec8ff, 1.38);
    rim.position.set(-3.1, 3.2, -3.5);
    const kicker = new THREE.DirectionalLight(0xffa458, 0.46);
    kicker.position.set(3.2, 1.4, -2.4);
    this.previewKeyLight = key;
    this.previewRimLight = rim;
    this.previewScene.add(hemi, key, key.target, rim, kicker);

    const stoneTex = pbrTextures.stone;
    const bronzeTex = pbrTextures.bronzeGold;

    const makeStoneMat = (hex: number, rough: number, normalScale: number) => {
      const m = new THREE.MeshStandardMaterial({
        color: hex,
        map: stoneTex.map,
        normalMap: stoneTex.normalMap,
        normalScale: new THREE.Vector2(normalScale, normalScale),
        roughnessMap: stoneTex.roughnessMap,
        roughness: rough,
        metalness: 0.14,
      });
      this.previewDisposables.push(m);
      return m;
    };

    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x7c623c,
      map: bronzeTex.map,
      normalMap: bronzeTex.normalMap,
      roughnessMap: bronzeTex.roughnessMap,
      roughness: 0.42,
      metalness: 0.82,
    });
    const darkTimberMat = new THREE.MeshStandardMaterial({
      color: 0x3b1d18,
      roughness: 0.72,
      metalness: 0.12,
    });
    const charcoalMat = new THREE.MeshStandardMaterial({
      color: 0x2a100a,
      emissive: new THREE.Color(0xff420a),
      emissiveIntensity: 1.85,
      roughness: 0.9,
      metalness: 0.05,
    });
    this.previewDisposables.push(bronzeMat, darkTimberMat, charcoalMat);

    // 1. Multi-tier Han octagonal carved stone Commander's Dais (NO floating golden ring!)
    const topDeckMat = makeStoneMat(0x525866, 0.76, 1.15);
    const midTierMat = makeStoneMat(0x3f4552, 0.82, 1.3);
    const baseTierMat = makeStoneMat(0x303642, 0.86, 1.2);

    const topDeckGeo = new THREE.CylinderGeometry(1.66, 1.78, 0.12, 8);
    topDeckGeo.rotateY(Math.PI / 8);
    const topDeck = new THREE.Mesh(topDeckGeo, topDeckMat);
    topDeck.position.y = -0.06;
    topDeck.receiveShadow = true;
    this.previewScene.add(topDeck);

    // Recessed subtle bronze edge trim tucked cleanly beneath the stone bevel (not a floating hoop)
    const trimGeo = new THREE.CylinderGeometry(1.79, 1.82, 0.035, 8);
    trimGeo.rotateY(Math.PI / 8);
    const trim = new THREE.Mesh(trimGeo, bronzeMat);
    trim.position.y = -0.125;
    this.previewScene.add(trim);

    const midTierGeo = new THREE.CylinderGeometry(2.16, 2.34, 0.16, 8);
    midTierGeo.rotateY(Math.PI / 8);
    const midTier = new THREE.Mesh(midTierGeo, midTierMat);
    midTier.position.y = -0.21;
    midTier.receiveShadow = true;
    this.previewScene.add(midTier);

    const baseTierGeo = new THREE.CylinderGeometry(2.74, 2.98, 0.2, 8);
    baseTierGeo.rotateY(Math.PI / 8);
    const baseTier = new THREE.Mesh(baseTierGeo, baseTierMat);
    baseTier.position.y = -0.39;
    baseTier.receiveShadow = true;
    this.previewScene.add(baseTier);

    // Front ceremonial stone steps leading up to the dais
    const step1Geo = new THREE.BoxGeometry(1.36, 0.13, 0.42);
    const step1 = new THREE.Mesh(step1Geo, midTierMat);
    step1.position.set(0, -0.195, 1.88);
    step1.receiveShadow = true;
    const step2Geo = new THREE.BoxGeometry(1.58, 0.14, 0.46);
    const step2 = new THREE.Mesh(step2Geo, baseTierMat);
    step2.position.set(0, -0.34, 2.26);
    step2.receiveShadow = true;
    this.previewScene.add(step1, step2);
    this.previewDisposables.push(topDeckGeo, trimGeo, midTierGeo, baseTierGeo, step1Geo, step2Geo);

    // 2. Courtyard stone floor with subtle distance fade into camp mist
    const floorGeo = new THREE.CircleGeometry(24, 36);
    const fUv = floorGeo.getAttribute('uv');
    for (let i = 0; i < fUv.count; i++) {
      fUv.setXY(i, fUv.getX(i) * 11, fUv.getY(i) * 11);
    }
    const floorMat = makeStoneMat(0x222835, 0.9, 0.85);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.49;
    floor.receiveShadow = true;
    this.previewScene.add(floor);
    this.previewDisposables.push(floorGeo);

    // 3. Twin Bronze Three-Legged War Braziers ("鎏金青铜烽火鼎") with painterly soft sprite flames & live firelight
    const createSoftFlameTexture = (): THREE.CanvasTexture => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 192;
      const g = c.getContext('2d');
      if (g) {
        // Layered tear-drop flame aura (outer ember crimson -> mid tangerine -> bright golden-white core)
        const outer = g.createRadialGradient(64, 134, 6, 64, 108, 62);
        outer.addColorStop(0.0, 'rgba(255, 245, 195, 0.96)');
        outer.addColorStop(0.24, 'rgba(255, 178, 56, 0.88)');
        outer.addColorStop(0.54, 'rgba(235, 76, 18, 0.48)');
        outer.addColorStop(0.82, 'rgba(155, 22, 6, 0.14)');
        outer.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
        g.fillStyle = outer;
        g.beginPath();
        g.moveTo(64, 10);
        g.bezierCurveTo(106, 64, 118, 128, 94, 170);
        g.quadraticCurveTo(64, 188, 34, 170);
        g.bezierCurveTo(10, 128, 22, 64, 64, 10);
        g.closePath();
        g.fill();

        const core = g.createRadialGradient(64, 144, 2, 64, 132, 34);
        core.addColorStop(0.0, 'rgba(255, 255, 238, 0.98)');
        core.addColorStop(0.45, 'rgba(255, 212, 102, 0.72)');
        core.addColorStop(1.0, 'rgba(255, 110, 20, 0)');
        g.fillStyle = core;
        g.fillRect(0, 0, 128, 192);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const createSoftGlowTexture = (): THREE.CanvasTexture => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const g = c.getContext('2d');
      if (g) {
        const grad = g.createRadialGradient(32, 32, 1, 32, 32, 30);
        grad.addColorStop(0.0, 'rgba(255, 240, 190, 1)');
        grad.addColorStop(0.32, 'rgba(255, 162, 58, 0.72)');
        grad.addColorStop(0.7, 'rgba(220, 72, 16, 0.2)');
        grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const createWarBannerTexture = (): THREE.CanvasTexture => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 512;
      const g = c.getContext('2d');
      if (g) {
        // Deep brocade crimson silk gradient
        const bg = g.createLinearGradient(0, 0, 0, 512);
        bg.addColorStop(0, '#5a1316');
        bg.addColorStop(0.45, '#7c1b1e');
        bg.addColorStop(1, '#3d0c0f');
        g.fillStyle = bg;
        g.fillRect(0, 0, 256, 512);

        // Subtle vertical woven silk grain
        g.fillStyle = 'rgba(0,0,0,0.08)';
        for (let x = 0; x < 256; x += 6) {
          g.fillRect(x, 0, 2, 512);
        }

        // Antique gold double brocade border
        g.strokeStyle = 'rgba(218, 174, 88, 0.78)';
        g.lineWidth = 6;
        g.strokeRect(14, 14, 228, 484);
        g.strokeStyle = 'rgba(218, 174, 88, 0.36)';
        g.lineWidth = 2;
        g.strokeRect(24, 24, 208, 464);

        // Decorative Han cloud-key fret bands top & bottom
        g.fillStyle = 'rgba(218, 174, 88, 0.45)';
        g.fillRect(24, 54, 208, 4);
        g.fillRect(24, 446, 208, 4);

        // Gold round medallion & ancient seal glyph ("汉")
        g.beginPath();
        g.arc(128, 220, 62, 0, Math.PI * 2);
        g.strokeStyle = 'rgba(224, 182, 96, 0.72)';
        g.lineWidth = 4;
        g.stroke();
        g.beginPath();
        g.arc(128, 220, 52, 0, Math.PI * 2);
        g.strokeStyle = 'rgba(224, 182, 96, 0.35)';
        g.lineWidth = 2;
        g.stroke();

        g.fillStyle = 'rgba(236, 198, 114, 0.84)';
        g.font = 'bold 64px "STKaiti", "KaiTi", "Noto Serif SC", serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('汉', 128, 224);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const flameTex = createSoftFlameTexture();
    const glowTex = createSoftGlowTexture();
    const bannerTex = createWarBannerTexture();
    this.previewDisposables.push(flameTex, glowTex, bannerTex);

    const bowlGeo = new THREE.CylinderGeometry(0.32, 0.2, 0.26, 14);
    const rimLipGeo = new THREE.TorusGeometry(0.32, 0.028, 8, 20);
    rimLipGeo.rotateX(Math.PI / 2);
    const legGeo = new THREE.CylinderGeometry(0.032, 0.024, 0.56, 8);
    const emberBedGeo = new THREE.SphereGeometry(0.24, 10, 6);
    emberBedGeo.scale(1, 0.32, 1);

    const flameMatA = new THREE.SpriteMaterial({
      map: flameTex,
      color: 0xffc688,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flameMatB = new THREE.SpriteMaterial({
      map: flameTex,
      color: 0xff7e30,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff7b28,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.previewDisposables.push(bowlGeo, rimLipGeo, legGeo, emberBedGeo, flameMatA, flameMatB, haloMat);

    const brazierPositions: Array<[number, number, number]> = [
      [-1.78, -0.29, -0.92],
      [1.78, -0.29, -0.92],
    ];
    brazierPositions.forEach(([bx, by, bz], idx) => {
      const grp = new THREE.Group();
      grp.position.set(bx, by, bz);

      const bowl = new THREE.Mesh(bowlGeo, bronzeMat);
      bowl.position.y = 0.54;
      bowl.castShadow = true;
      grp.add(bowl);

      const lip = new THREE.Mesh(rimLipGeo, bronzeMat);
      lip.position.y = 0.67;
      grp.add(lip);

      for (let l = 0; l < 3; l++) {
        const a = (l * Math.PI * 2) / 3 + idx * 0.4;
        const leg = new THREE.Mesh(legGeo, bronzeMat);
        leg.position.set(Math.cos(a) * 0.18, 0.27, Math.sin(a) * 0.18);
        leg.rotation.z = -Math.cos(a) * 0.14;
        leg.rotation.x = Math.sin(a) * 0.14;
        grp.add(leg);
      }

      const bed = new THREE.Mesh(emberBedGeo, charcoalMat);
      bed.position.y = 0.66;
      grp.add(bed);

      // Soft warm atmospheric halo + 3 overlapping animated organic fire tongues (zero hard-edge cone!)
      const halo = new THREE.Sprite(haloMat);
      halo.position.set(0, 0.88, 0);
      halo.scale.set(1.05, 1.05, 1);
      grp.add(halo);
      this.previewFlames.push({ sprite: halo, baseY: 0.88, baseScaleX: 1.05, baseScaleY: 1.05, phase: idx * 1.7, speed: 5.5 });

      const mainTongue = new THREE.Sprite(flameMatA);
      mainTongue.position.set(0, 0.93, 0);
      mainTongue.scale.set(0.5, 0.72, 1);
      grp.add(mainTongue);
      this.previewFlames.push({ sprite: mainTongue, baseY: 0.93, baseScaleX: 0.5, baseScaleY: 0.72, phase: idx * 2.3, speed: 9.8 });

      const sideTongueL = new THREE.Sprite(flameMatB);
      sideTongueL.position.set(-0.08, 0.86, 0.02);
      sideTongueL.scale.set(0.36, 0.52, 1);
      grp.add(sideTongueL);
      this.previewFlames.push({ sprite: sideTongueL, baseY: 0.86, baseScaleX: 0.36, baseScaleY: 0.52, phase: idx * 2.3 + 1.9, speed: 12.6 });

      const sideTongueR = new THREE.Sprite(flameMatB);
      sideTongueR.position.set(0.08, 0.88, -0.02);
      sideTongueR.scale.set(0.34, 0.5, 1);
      grp.add(sideTongueR);
      this.previewFlames.push({ sprite: sideTongueR, baseY: 0.88, baseScaleX: 0.34, baseScaleY: 0.5, phase: idx * 2.3 + 3.6, speed: 11.4 });

      const fireLight = new THREE.PointLight(0xff8432, 3.1, 7.2, 1.7);
      fireLight.position.set(bx, by + 1.15, bz + 0.18);
      this.previewFireLights.push(fireLight);
      this.previewScene.add(grp, fireLight);
    });

    // 4. War-camp lacquered commander pillars & brocade wind-rippled Han banners in midground
    const pillarGeo = new THREE.CylinderGeometry(0.11, 0.13, 4.4, 12);
    const pillarBaseGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.24, 8);
    const crossbarGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.95, 8);
    crossbarGeo.rotateZ(Math.PI / 2);
    const bannerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bannerTex,
      roughness: 0.8,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    this.previewDisposables.push(pillarGeo, pillarBaseGeo, crossbarGeo, bannerMat);

    const pillarCoords: Array<[number, number, number]> = [
      [-2.75, -0.49, -2.85],
      [2.75, -0.49, -2.85],
    ];
    pillarCoords.forEach(([px, py, pz], idx) => {
      const pGrp = new THREE.Group();
      pGrp.position.set(px, py, pz);

      const pBase = new THREE.Mesh(pillarBaseGeo, midTierMat);
      pBase.position.y = 0.12;
      const pShaft = new THREE.Mesh(pillarGeo, darkTimberMat);
      pShaft.position.y = 2.2;
      const bar = new THREE.Mesh(crossbarGeo, bronzeMat);
      bar.position.set(idx === 0 ? 0.36 : -0.36, 3.55, 0.08);
      pGrp.add(pBase, pShaft, bar);

      const bGeo = new THREE.PlaneGeometry(0.68, 2.1, 6, 12);
      const bPos = bGeo.getAttribute('position') as THREE.BufferAttribute;
      const basePos = new Float32Array(bPos.array as Float32Array);
      const banner = new THREE.Mesh(bGeo, bannerMat);
      banner.position.set(idx === 0 ? 0.42 : -0.42, 2.48, 0.12);
      pGrp.add(banner);
      this.previewBanners.push({ geo: bGeo, basePos, phase: idx * 1.9 });
      this.previewDisposables.push(bGeo);

      this.previewScene.add(pGrp);
    });

    // 5. Rolling Chinese ink-wash distant mountain ranges (smooth multi-segment organic ridgelines — NO pyramid cones!)
    const addMountainRange = (zPos: number, baseH: number, amp: number, colorHex: number, seed: number) => {
      const segs = 48;
      const width = 46;
      const geo = new THREE.PlaneGeometry(width, 6.5, segs, 1);
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i <= segs; i++) {
        const x = pos.getX(i);
        const h =
          baseH +
          Math.sin(x * 0.24 + seed) * amp * 0.55 +
          Math.sin(x * 0.53 + seed * 1.7) * amp * 0.28 +
          Math.cos(x * 0.13 - seed * 0.6) * amp * 0.42;
        pos.setY(i, Math.max(0.2, h));
        // Bottom row stays anchored below floor horizon
        pos.setY(i + segs + 1, -1.8);
      }
      geo.computeVertexNormals();
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, fog: true, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, 0, zPos);
      this.previewScene.add(mesh);
      this.previewDisposables.push(geo, mat);
    };
    addMountainRange(-12.8, 1.55, 1.45, 0x172030, 0.9);
    addMountainRange(-17.5, 2.65, 2.15, 0x1b2638, 2.7);

    // 6. Floating soft circular glowing fire embers (56 smooth glowing sparks rising from the twin braziers)
    const emberCount = 56;
    const positions = new Float32Array(emberCount * 3);
    const origins = new Float32Array(emberCount * 3);
    const speeds = new Float32Array(emberCount);
    const phases = new Float32Array(emberCount);
    const radii = new Float32Array(emberCount);
    for (let i = 0; i < emberCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const isAmbient = i >= 40;
      const ox = isAmbient ? (Math.random() - 0.5) * 5.2 : side * 1.78 + (Math.random() - 0.5) * 0.34;
      const oy = isAmbient ? -0.1 + Math.random() * 2.4 : 0.42 + Math.random() * 2.3;
      const oz = isAmbient ? -1.8 - Math.random() * 2.4 : -0.92 + (Math.random() - 0.5) * 0.34;
      origins[i * 3] = ox;
      origins[i * 3 + 1] = isAmbient ? -0.2 : 0.38;
      origins[i * 3 + 2] = oz;
      positions[i * 3] = ox;
      positions[i * 3 + 1] = oy;
      positions[i * 3 + 2] = oz;
      speeds[i] = 0.28 + Math.random() * 0.42;
      phases[i] = Math.random() * Math.PI * 2;
      radii[i] = 0.08 + Math.random() * 0.18;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const emberMat = new THREE.PointsMaterial({
      color: 0xffb85c,
      map: glowTex,
      size: 0.125,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const emberPoints = new THREE.Points(emberGeo, emberMat);
    this.previewScene.add(emberPoints);
    this.previewDisposables.push(emberGeo, emberMat);
    this.previewEmbers = { points: emberPoints, positions, speeds, phases, radii, origins };
  }

  /** Animate war-camp braziers, flames, fluttering banners, embers, and hero-themed rim color. */
  private updatePreviewStage(dt: number): void {
    this.previewStageTime += dt;
    const t = this.previewStageTime;

    if (this.previewRimLight) {
      this.previewRimLight.color.lerp(this.previewRimTargetColor, Math.min(1, dt * 4.5));
    }

    for (let i = 0; i < this.previewFireLights.length; i++) {
      const fl = this.previewFireLights[i];
      const wave =
        Math.sin(t * 7.4 + i * 2.1) * 0.24 +
        Math.sin(t * 13.8 + i * 1.3) * 0.14 +
        Math.cos(t * 4.2 + i * 0.8) * 0.1;
      fl.intensity = 2.95 + wave;
    }

    for (const f of this.previewFlames) {
      const flick =
        Math.sin(t * f.speed + f.phase) * 0.11 +
        Math.sin(t * (f.speed * 1.63) + f.phase * 1.4) * 0.055;
      const sx = f.baseScaleX * (1.0 - flick * 0.35);
      const sy = f.baseScaleY * (1.0 + flick);
      f.sprite.scale.set(sx, sy, 1);
      f.sprite.position.y = f.baseY + flick * 0.075;
    }

    for (const b of this.previewBanners) {
      const pos = b.geo.getAttribute('position') as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const base = b.basePos;
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        // Top edge (by ~ +1.025) stays pinned to crossbar; bottom billows freely in night breeze
        const weight = Math.max(0, (1.025 - by) / 2.05);
        const w2 = weight * weight;
        arr[i * 3] = bx + Math.sin(t * 2.1 + by * 1.8 + b.phase) * 0.045 * w2;
        arr[i * 3 + 2] = base[i * 3 + 2] + Math.sin(t * 2.8 + by * 2.4 + bx * 2.0 + b.phase) * 0.095 * w2;
      }
      pos.needsUpdate = true;
    }

    if (this.previewEmbers) {
      const { points, positions, speeds, phases, radii, origins } = this.previewEmbers;
      const count = speeds.length;
      for (let i = 0; i < count; i++) {
        let y = positions[i * 3 + 1] + speeds[i] * dt;
        const maxY = origins[i * 3 + 1] + 2.75;
        if (y > maxY) {
          y = origins[i * 3 + 1];
        }
        const hNorm = (y - origins[i * 3 + 1]) / 2.75;
        const swirl = t * 1.35 + phases[i] + hNorm * 3.4;
        positions[i * 3] = origins[i * 3] + Math.cos(swirl) * radii[i] * (0.4 + hNorm);
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = origins[i * 3 + 2] + Math.sin(swirl) * radii[i] * (0.4 + hNorm);
      }
      (points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  resize(width: number, height: number): void {
    if (this.disposed) return;
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.lastResizeW = w;
    this.lastResizeH = h;
    const dpr = resolveEffectiveDpr({
      deviceDpr: window.devicePixelRatio || 1,
      preset: this.quality,
      mobile: this.isMobile,
      powerSave: this.powerSaveMode,
      thermalScale: this.thermalDprScale,
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.cameraRig.resize(w, h);
    this.combatOverlay.resize(w, h, dpr);
    this.previewCamera.aspect = w / h;
    this.previewCamera.updateProjectionMatrix();
    this.updatePreviewCameraFraming();
    this.needsStaticRender = true;
  }

  setQuality(tier: QualityTier): void {
    this.quality = QUALITY_PRESETS[tier] || QUALITY_PRESETS.medium;
    const shadowsActive = this.quality.shadows && !this.powerSaveMode;
    this.renderer.shadowMap.enabled = shadowsActive;
    if (this.previewKeyLight) {
      this.previewKeyLight.castShadow = shadowsActive && !this.isMobile;
    }
    this.world.applyQuality(this.quality);
    this.crowdView?.setQuality(this.quality);
    this.resize(this.canvas.clientWidth || this.lastResizeW, this.canvas.clientHeight || this.lastResizeH);
  }

  setPowerSaveMode(enabled: boolean): void {
    this.powerSaveMode = enabled;
    this.thermalDprScale = 1.0;
    this.thermalHighLoadSec = 0;
    this.thermalCoolSec = 0;
    const shadowsActive = this.quality.shadows && !this.powerSaveMode;
    this.renderer.shadowMap.enabled = shadowsActive;
    if (this.previewKeyLight) {
      this.previewKeyLight.castShadow = shadowsActive && !this.isMobile;
    }
    this.resize(this.canvas.clientWidth || this.lastResizeW, this.canvas.clientHeight || this.lastResizeH);
  }

  private updateThermalScaling(workMs: number, dtSec: number): void {
    if (!this.isMobile && !this.powerSaveMode) return;
    const highThreshold = this.powerSaveMode ? 17 : 13;
    const coolThreshold = this.powerSaveMode ? 9 : 7.5;
    if (workMs > highThreshold) {
      this.thermalHighLoadSec += dtSec;
      this.thermalCoolSec = 0;
      if (this.thermalHighLoadSec >= 2.5 && this.thermalDprScale > 0.75) {
        this.thermalHighLoadSec = 0;
        this.thermalDprScale = Math.max(0.75, Number((this.thermalDprScale - 0.12).toFixed(2)));
        this.resize(this.lastResizeW, this.lastResizeH);
      }
    } else if (workMs < coolThreshold) {
      this.thermalCoolSec += dtSec;
      this.thermalHighLoadSec = Math.max(0, this.thermalHighLoadSec - dtSec * 0.5);
      if (this.thermalCoolSec >= 6.0 && this.thermalDprScale < 1.0) {
        this.thermalCoolSec = 0;
        this.thermalDprScale = Math.min(1.0, Number((this.thermalDprScale + 0.08).toFixed(2)));
        this.resize(this.lastResizeW, this.lastResizeH);
      }
    }
  }

  rotatePreview(deltaYaw: number): void {
    this.previewYaw += deltaYaw;
  }

  /** Switch preview stage to pure atmospheric Three Kingdoms war-camp panorama (Title screen: NO hero model). */
  showTitleStage(): void {
    this.previewLoadSeq++;
    this.previewMode = 'title';
    this.cleanupBattleSession();
    this.modeState = 'preview';
    this.audio.setBgmMode('menu');
    this.previewRimTargetColor.set(0x6ec8ff);
    if (this.previewView) {
      this.previewView.root.visible = false;
    }
    this.updatePreviewCameraFraming();
  }

  /** Show a real 3D GLB officer in the Select / Result turntable stage. */
  async showPreviewOfficer(identityId: string, stageKind: 'title' | 'select' | 'result' = 'select'): Promise<void> {
    if (stageKind === 'title') {
      this.showTitleStage();
      return;
    }
    this.previewMode = stageKind;
    // Update subtle hero-themed war-camp rim light tint
    const charMap = CHARS as Record<string, { accent?: string } | undefined>;
    const accentHex = charMap[identityId]?.accent || '#58c8ff';
    this.previewRimTargetColor.set(accentHex).lerp(this.previewRimBlendBase, 0.35);

    if (stageKind !== 'result') {
      // Exiting battle into menu releases battle views
      this.cleanupBattleSession();
      this.modeState = 'preview';
      this.audio.setBgmMode('menu');
    }
    if (this.previewIdentityId === identityId && this.previewView) {
      this.previewView.root.visible = true;
      this.updatePreviewCameraFraming();
      return;
    }

    const seq = ++this.previewLoadSeq;
    try {
      const nextView = await OfficerView.create(identityId);
      if (this.disposed || seq !== this.previewLoadSeq) {
        nextView.dispose();
        return;
      }
      // Atomic swap on same scene commit
      if (this.previewView) {
        this.previewView.dispose();
      }
      this.previewView = nextView;
      this.previewIdentityId = identityId;
      this.previewYaw = stageKind === 'result' ? 0.14 : 0.24;
      this.previewSwayTime = 0;
      this.previewView.root.visible = true;
      this.previewScene.add(nextView.root);
      this.updatePreviewCameraFraming();

      // Also warm offscreen 3D portrait in background
      void this.ensurePortrait(identityId);
    } catch (err) {
      console.warn(`Preview load failed for ${identityId}:`, err);
    }
  }

  private updatePreviewCameraFraming(): void {
    const aspect = this.previewCamera.aspect || 1.6;
    const isPortrait = aspect < 1.0;
    if (this.previewMode === 'title') {
      // Symmetrical centered war-camp panorama framing twin braziers, Han banners, dais & mountain horizon
      const t = this.previewStageTime;
      const dist = isPortrait ? 6.6 : 5.35;
      const camX = Math.sin(t * 0.22) * 0.18;
      const camY = (isPortrait ? 1.55 : 1.48) + Math.cos(t * 0.18) * 0.04;
      const lookY = isPortrait ? 0.92 : 1.02;
      this.previewCamera.position.set(camX, camY, dist);
      this.previewCamera.lookAt(0, lookY, -0.6);
      return;
    }
    const baseHeight = this.previewView ? 1.85 * this.previewView.recipe.scale : 1.9;
    const baseDist = (isPortrait ? 5.2 : 4.35) * Math.max(0.95, baseHeight / 1.95);
    const dist = this.previewMode === 'result' ? baseDist * 1.12 : baseDist;
    // Gentle camera shift left (-X) in desktop Select/Result so hero + full weapon frame cleanly beside left panels
    const offsetX =
      !isPortrait && this.previewMode === 'result'
        ? -0.52
        : !isPortrait && this.previewMode === 'select'
          ? -0.24
          : 0;
    // Lift hero into the upper viewport on portrait mobile so bottom menu sheets never obscure the face & weapon
    const lookY = isPortrait ? baseHeight * 0.34 : baseHeight * 0.52;
    const camY = isPortrait ? baseHeight * 0.56 : baseHeight * 0.62;
    this.previewCamera.position.set(offsetX, camY, dist);
    this.previewCamera.lookAt(offsetX, lookY, 0);
  }

  async ensurePortrait(identityId: string): Promise<string | null> {
    if (this.disposed) return null;
    try {
      const url = await this.portraits.renderPortrait(this.renderer, identityId);
      if (!this.disposed) {
        this.listeners.onPortraitReady?.(identityId, url);
      }
      return url;
    } catch {
      return null;
    }
  }

  /**
   * BattleRuntime.start(request):
   * Assigns a new sessionId, enters 'loading', loads & warms required GLBs/shaders/terrain,
   * creates the authoritative BattleSession, pre-renders 1 frame while sim is paused,
   * verifies sessionId hasn't been superseded, then transitions to 'prologue' or 'battle'.
   */
  async start(request: BattleStartRequest): Promise<void> {
    const t0 = performance.now();
    this.audio.unlock();
    this.cleanupBattleSession();

    const sessionId = ++this.activeSessionId;
    this.modeState = 'loading';
    this.input.setBattleActive(false);

    const emitLoad = (progress: number, stage: string, stageEn?: string) => {
      if (this.disposed || sessionId !== this.activeSessionId) return;
      this.listeners.onEvent({ type: 'loading', sessionId, progress, stage, stageEn });
    };

    try {
      emitLoad(12, '初始化战场与模拟会话...', 'Initializing battle simulation...');

      // Build authoritative headless BattleSession first (loads map terrain grid & army)
      const session = new BattleSession(sessionId, request, {
        onResult: (summary) => {
          if (sessionId !== this.activeSessionId) return;
          void this.handleBattleResult(sessionId, summary);
        },
        onWorldSet: (setId) => {
          if (sessionId !== this.activeSessionId) return;
          this.world.triggerStorySet(setId);
        },
        onDialogue: (line) => {
          if (sessionId !== this.activeSessionId) return;
          this.listeners.onEvent({ type: 'dialogue', sessionId, line });
          if (line?.speakerKey) {
            void this.ensurePortrait(line.speakerKey);
          }
        },
      });

      if (this.disposed || sessionId !== this.activeSessionId) {
        session.dispose();
        return;
      }

      emitLoad(32, '加载武将与群兵 3D 资产...', 'Loading 3D hero & battalion assets...');
      const [heroView, crowdView] = await Promise.all([
        OfficerView.create(request.charId),
        CrowdView.create(CROWD_GRUNT_SLOTS + CROWD_OFFICER_SLOTS + CROWD_ALLY_SLOTS, this.quality),
      ]);

      if (this.disposed || sessionId !== this.activeSessionId) {
        heroView.dispose();
        crowdView.dispose();
        session.dispose();
        return;
      }

      emitLoad(64, '构建三维立体战场地形...', 'Building 3D battlefield terrain...');
      this.world.loadMap(this.scene, session.mapId);
      crowdView.setArmyPalette(session.game.army);

      const charEntry = CHARS[request.charId];
      this.vfx.setHeroAccent(charEntry?.accent || '#3fb8b0');
      this.vfx.bindEvents();
      this.audio.bindBattleEvents();

      // Bind camera shaker, hitstop freeze, floating damage canvas & boss actor view spawn
      this.battleEventUnsubs.push(
        on('hits', (e: { heavy?: boolean; count?: number }) => {
          const n = e?.count || 0;
          if (e?.heavy) {
            this.cameraRig.triggerKick(1.45);
            this.triggerHitStop(n >= 3 ? 90 : 72);
          } else if (n >= 3) {
            this.cameraRig.triggerKick(0.75);
            this.triggerHitStop(55);
          } else if (n >= 1) {
            this.cameraRig.triggerKick(0.42);
          }
        }),
        on('hit', (e: { x: number; y?: number; z: number; heavy?: boolean; killed?: boolean; officer?: boolean; actor?: string; dmg?: number }) => {
          const gy = ground(e.x, e.z);
          const wy = gy + (e.y || 1.15);
          const isBossHit = !!e.actor || !!e.officer;
          const fallbackDmg = e.heavy ? (isBossHit ? 148 : 96) : isBossHit ? 64 : 42;
          const displayDmg =
            typeof e.dmg === 'number' && Number.isFinite(e.dmg) && e.dmg > 0
              ? Math.max(1, Math.round(e.dmg))
              : Math.round((Math.sin(e.x * 7.3 + e.z * 5.1) * 0.12 + 1) * fallbackDmg);
          if (e.heavy && isBossHit) {
            this.combatOverlay.spawn(e.x, wy, e.z, `${displayDmg}!`, 'crit');
          } else if (e.heavy) {
            this.combatOverlay.spawn(e.x, wy, e.z, `${displayDmg}`, 'heavy');
          } else {
            this.combatOverlay.spawn(e.x, wy, e.z, `${displayDmg}`, 'normal');
          }
        }),
        on('shield:block', (e: { x: number; y?: number; z: number }) => {
          this.combatOverlay.spawn(
            e.x,
            ground(e.x, e.z) + (e.y || 1.25),
            e.z,
            tText(this.locale, 'combatBlock'),
            'block'
          );
        }),
        on('ko', (e: { x: number; y?: number; z: number; officer?: boolean }) => {
          if (e.officer) {
            this.combatOverlay.spawn(
              e.x,
              ground(e.x, e.z) + (e.y || 1.5),
              e.z,
              tText(this.locale, 'combatOfficerKo'),
              'ko'
            );
            this.triggerHitStop(95);
            this.cameraRig.triggerKick(1.35);
          }
        }),
        on('hero:hurt', () => {
          this.cameraRig.triggerKick(1.1);
          this.heroView?.triggerHitFlash(0.08);
        }),
        on('musou:burst', () => {
          this.cameraRig.triggerKick(1.85);
          this.triggerHitStop(105);
        }),
        on('actor:spawn', (e: { key: string }) => {
          if (sessionId === this.activeSessionId && e?.key) {
            void this.spawnActorView(sessionId, e.key);
          }
        })
      );

      this.session = session;
      this.heroView = heroView;
      this.crowdView = crowdView;
      this.scene.add(heroView.root, crowdView.root);

      // Hide preview hero on same commit so only one hero exists visually
      if (this.previewView) {
        this.previewView.root.visible = false;
      }

      // Position hero & camera on initial spawn before prewarm render
      const h = session.game.hero;
      const gy = ground(h.x, h.z);
      heroView.syncFromSim(h, gy, 0.016, 1);
      crowdView.sync(session.game.crowd, h.x, h.z, 0.016);
      this.world.update(h.x, h.z, 0.016);
      this.cameraRig.reset(h.x, gy + h.y, h.z, session.game.cam.yaw);
      this.cameraRig.update(session.game, 0.016);

      // Section 3.2: Shader compileAsync + 1 warm-up frame while sim remains paused
      emitLoad(86, '预热材质与着色器管线...', 'Warming shaders & materials...');
      if (typeof this.renderer.compileAsync === 'function') {
        await this.renderer.compileAsync(this.scene, this.cameraRig.camera);
      } else {
        this.renderer.compile(this.scene, this.cameraRig.camera);
      }
      if (this.disposed || sessionId !== this.activeSessionId) {
        this.cleanupBattleSession();
        return;
      }
      this.renderer.render(this.scene, this.cameraRig.camera);

      // Warm active hero portrait during loading screen so mid-battle dialogue never stalls a frame
      await this.ensurePortrait(request.charId);
      if (this.disposed || sessionId !== this.activeSessionId) {
        this.cleanupBattleSession();
        return;
      }

      this.coldStartMs = performance.now() - t0;
      emitLoad(100, '准备就绪', 'Ready for Battle');
      this.clock.resetBaseline();
      this.input.clearAllState();

      // Decide whether to show story ink-map prologue before battle
      type PrologueCard = {
        cols?: string[];
        zh?: string;
        text?: string;
        en?: string;
        [charKey: string]: unknown;
      };
      const chMod = (request.mode === 'story' ? getChapter(request.stageId) : null) as {
        CH?: { title: { zh: string; en: string } };
        PROLOGUE?: PrologueCard[] | { cards?: PrologueCard[] };
      } | null;
      const rawCards: PrologueCard[] = Array.isArray(chMod?.PROLOGUE)
        ? chMod.PROLOGUE
        : Array.isArray(chMod?.PROLOGUE?.cards)
          ? chMod.PROLOGUE.cards
          : [];
      if (request.mode === 'story' && !request.skipPrologue && chMod?.CH && rawCards.length > 0) {
        this.modeState = 'prologue';
        this.needsStaticRender = true;
        const lines: string[] = [];
        const linesEn: string[] = [];
        for (const raw of rawCards) {
          const branch = raw[request.charId] as PrologueCard | undefined;
          const card = branch && typeof branch === 'object' ? branch : raw;
          const zhLine = Array.isArray(card.cols)
            ? card.cols.join('，')
            : card.zh || card.text || '';
          const enLine = card.en || '';
          if (zhLine) lines.push(zhLine);
          if (enLine) linesEn.push(enLine);
        }
        this.listeners.onEvent({
          type: 'prologue',
          sessionId,
          stageId: request.stageId,
          charId: request.charId,
          titleZh: chMod.CH.title.zh,
          titleEn: chMod.CH.title.en,
          lines,
          linesEn,
          mapId: session.mapId,
        });
      } else {
        this.beginActiveCombat(sessionId);
      }
    } catch (err) {
      if (this.disposed || sessionId !== this.activeSessionId) return;
      this.cleanupBattleSession();
      this.modeState = 'preview';
      const msg = err instanceof Error ? err.message : String(err);
      this.listeners.onEvent({
        type: 'loading-error',
        sessionId,
        assetId: request.charId,
        message: `${tText(this.locale, 'loadingFailedPrefix')}${msg}`,
      });
    }
  }

  confirmPrologue(): void {
    if (this.modeState !== 'prologue' || !this.session) return;
    this.beginActiveCombat(this.session.sessionId);
  }

  private beginActiveCombat(sessionId: number): void {
    if (this.disposed || sessionId !== this.activeSessionId || !this.session) return;
    this.modeState = 'battle';
    this.clock.resetBaseline();
    this.input.clearAllState();
    this.input.setBattleActive(true);
    this.audio.setBgmMode('battle');
    this.listeners.onEvent({ type: 'ready', sessionId });
    this.listeners.onHudSnapshot(this.session.getHudSnapshot(this.fpsAvg, this.renderer.info.render.calls, this.crowdView?.getVisibleCount() ?? 0));
  }

  private async spawnActorView(sessionId: number, actorKey: string): Promise<void> {
    if (this.actorViews.has(actorKey) || this.loadingActors.has(actorKey) || !this.session) return;
    const retry = this.actorRetryState.get(actorKey);
    const now = performance.now();
    if (retry && (retry.attempts >= 2 || now < retry.nextAfterMs)) return;

    const actor = this.session.game.actors.get(actorKey);
    if (!actor) return;
    const identityId = actor.char?.id || actorKey;
    this.loadingActors.add(actorKey);
    try {
      const view = await OfficerView.create(identityId);
      this.loadingActors.delete(actorKey);
      if (this.disposed || sessionId !== this.activeSessionId || !this.session) {
        view.dispose();
        return;
      }
      this.actorRetryState.delete(actorKey);
      this.actorViews.set(actorKey, view);
      this.scene.add(view.root);
    } catch {
      this.loadingActors.delete(actorKey);
      const prevAttempts = retry?.attempts ?? 0;
      this.actorRetryState.set(actorKey, {
        attempts: prevAttempts + 1,
        nextAfterMs: performance.now() + 1500,
      });
    }
  }

  private async handleBattleResult(sessionId: number, summary: import('../types/contracts').BattleResultSummary): Promise<void> {
    if (this.disposed || sessionId !== this.activeSessionId) return;
    // Immediately freeze battle simulation & input before async OfficerView creation
    this.modeState = 'result_loading';
    this.resultWon = summary.win;
    this.needsStaticRender = true;
    this.input.setBattleActive(false);

    // Section 1.1 atomic handoff: prepare result view off-stage, then swap visibility in a single commit
    const seq = ++this.previewLoadSeq;
    let nextPreview: OfficerView | null = null;
    try {
      nextPreview = await OfficerView.create(summary.charId);
    } catch {
      nextPreview = null;
    }
    if (this.disposed || sessionId !== this.activeSessionId || seq !== this.previewLoadSeq) {
      nextPreview?.dispose();
      return;
    }

    // Single-commit handoff: hide battle hero, mount result officer, switch mode to 'result'
    if (this.heroView) this.heroView.root.visible = false;
    if (nextPreview) {
      if (this.previewView) this.previewView.dispose();
      this.previewView = nextPreview;
      this.previewIdentityId = summary.charId;
      this.previewMode = 'result';
      this.previewYaw = 0.12;
      this.previewView.root.visible = true;
      this.previewView.stepPreview(0.02, summary.win ? 'victory' : 'hurt');
      this.previewScene.add(nextPreview.root);
      this.updatePreviewCameraFraming();
    }
    this.modeState = 'result';
    this.audio.setBgmMode('none');
    this.audio.playResultFanfare(summary.win);
    this.listeners.onEvent({ type: 'result', sessionId, summary });
  }

  pause(): void {
    if (this.modeState !== 'battle' || !this.session) return;
    this.modeState = 'paused';
    this.needsStaticRender = true;
    this.input.setBattleActive(false);
    this.audio.suspend();
    this.listeners.onEvent({ type: 'paused', sessionId: this.session.sessionId, paused: true });
  }

  resume(): void {
    if (this.modeState !== 'paused' || !this.session) return;
    this.modeState = 'battle';
    this.clock.resetBaseline();
    this.input.clearAllState();
    this.input.setBattleActive(true);
    this.audio.resume();
    this.listeners.onEvent({ type: 'paused', sessionId: this.session.sessionId, paused: false });
  }

  returnToMenu(previewChar: CharacterId = 'zhaoyun', stageKind: 'title' | 'select' = 'title'): void {
    this.activeSessionId++;
    this.cleanupBattleSession();
    this.audio.resume();
    this.modeState = 'preview';
    if (stageKind === 'title') {
      this.showTitleStage();
    } else {
      if (this.previewView) this.previewView.root.visible = true;
      void this.showPreviewOfficer(previewChar, stageKind);
    }
  }

  getPerfMetrics() {
    const sorted = Array.from(this.frameRing.subarray(0, this.frameRingCount)).sort((a, b) => a - b);
    const pct = (p: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 16.6);
    return {
      fps: Math.round(this.fpsAvg),
      coldStartMs: Math.round(this.coldStartMs),
      p50Ms: Number(pct(0.5).toFixed(2)),
      p95Ms: Number(pct(0.95).toFixed(2)),
      p99Ms: Number(pct(0.99).toFixed(2)),
      drawCalls: this.renderer.info.render.calls,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      visibleSoldiers: this.crowdView?.getVisibleCount() ?? 0,
      heroVisibleCount: (this.heroView?.root.visible ? 1 : 0) + (this.modeState === 'battle' && this.previewView?.root.visible ? 1 : 0),
    };
  }

  private cleanupBattleSession(): void {
    this.input.setBattleActive(false);
    this.hitStop.reset();
    this.combatOverlay.clear();
    this.vfx.unbindEvents();
    this.vfx.reset();
    this.audio.unbindBattleEvents();
    for (const off of this.battleEventUnsubs) off();
    this.battleEventUnsubs.length = 0;

    if (this.heroView) {
      this.heroView.dispose();
      this.heroView = null;
    }
    if (this.crowdView) {
      this.crowdView.dispose();
      this.crowdView = null;
    }
    for (const v of this.actorViews.values()) {
      v.dispose();
    }
    this.actorViews.clear();
    this.loadingActors.clear();
    this.actorRetryState.clear();
    this.activeActorKeys.clear();

    if (this.session) {
      this.session.dispose();
      this.session = null;
    }
  }

  private startLoop(): void {
    const tick = (nowMs: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);
      if (this.contextLost) return;
      if (typeof document !== 'undefined' && document.hidden) return;

      // Mobile / Power-Save GPU frame pacing: caps battle rendering at ~30 FPS (while keeping
      // 60 Hz deterministic physics via GameClock fixed-step catchup) and menus at ~24-30 FPS.
      const isMenuMode = this.modeState === 'preview' || this.modeState === 'result';
      const minRenderIntervalMs = this.powerSaveMode
        ? isMenuMode
          ? 40
          : 32.5
        : this.isMobile && isMenuMode
          ? 32.5
          : 0;
      if (minRenderIntervalMs > 0 && nowMs - this.lastRenderTimeMs < minRenderIntervalMs) {
        return;
      }
      this.lastRenderTimeMs = nowMs;

      const workStart = performance.now();
      const frameMs = Math.max(0.1, nowMs - this.lastPerfTime);
      this.lastPerfTime = nowMs;
      this.frameRing[this.frameRingIdx] = frameMs;
      this.frameRingIdx = (this.frameRingIdx + 1) % this.frameRing.length;
      if (this.frameRingCount < this.frameRing.length) this.frameRingCount++;
      this.fpsAvg += (1000 / frameMs - this.fpsAvg) * 0.08;

      if (this.modeState === 'battle' && this.session) {
        const ts = this.session.game.timeScale ?? 1;
        const { steps, alpha, renderDt } = this.clock.tick(nowMs, ts);
        for (let s = 0; s < steps; s++) {
          if (this.modeState !== 'battle' || !this.session) break;
          const inp = this.input.sampleFrame();
          this.session.step(inp);
        }
        if (this.session && this.modeState === 'battle') {
          this.syncBattleViews(renderDt, alpha);
          this.renderer.render(this.scene, this.cameraRig.camera);
          this.updateThermalScaling(performance.now() - workStart, Math.min(0.1, frameMs / 1000));

          this.hudAcc += renderDt;
          if (this.hudAcc >= 1 / HUD_SNAPSHOT_HZ) {
            this.hudAcc = 0;
            this.listeners.onHudSnapshot(
              this.session.getHudSnapshot(
                this.fpsAvg,
                this.renderer.info.render.calls,
                this.crowdView?.getVisibleCount() ?? 0
              )
            );
          }
        }
      } else if (this.modeState === 'paused' || this.modeState === 'prologue' || this.modeState === 'result_loading') {
        if (this.modeState === 'paused' && this.input.pollGamepadPauseEdge()) {
          this.resume();
          return;
        }
        // Render once on entering static overlay / resize / quality change; skip idle GPU re-renders at 60 FPS
        if (this.needsStaticRender) {
          this.renderer.render(this.scene, this.cameraRig.camera);
          this.needsStaticRender = false;
        }
      } else if (this.modeState === 'preview' || this.modeState === 'result') {
        const dt = Math.min(0.05, frameMs / 1000);
        this.updatePreviewStage(dt);
        if (this.previewMode === 'title') {
          // Gentle atmospheric breathing drift across the empty war-camp dais
          this.updatePreviewCameraFraming();
        } else if (this.previewView && this.previewView.root.visible) {
          // Keep the officer heroically facing the camera with gentle breathing sway (never turning their back to the player);
          // dragging freely rotates `previewYaw` 360° and rests wherever the player releases.
          this.previewSwayTime += dt;
          const sway = Math.sin(this.previewSwayTime * 0.72) * 0.048;
          this.previewView.root.rotation.y = this.previewYaw + sway;
          this.previewView.stepPreview(
            dt,
            this.modeState === 'result' ? (this.resultWon ? 'victory' : 'hurt') : 'idle'
          );
        }
        this.renderer.render(this.previewScene, this.previewCamera);
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private syncBattleViews(dt: number, alpha: number): void {
    const s = this.session;
    if (!s) return;
    const g = s.game;
    const h = g.hero;
    const gy = ground(h.x, h.z);

    const animTimeScale = this.hitStop.step(dt);

    if (this.heroView) {
      const hs = this.heroSimScratch;
      hs.x = h.x;
      hs.y = h.y;
      hs.z = h.z;
      hs.yaw = h.yaw;
      hs.state = h.state;
      hs.move = h.move;
      hs.moveSeq = h.moveSeq;
      hs.speed = h.speed;
      hs.dead = h.dead;
      hs.aimCharge = g.musou?.aim?.d ?? 0;
      this.heroView.syncFromSim(hs, gy, dt, alpha, animTimeScale);
    }

    // Sync active hero-model actors (bosses & sworn-brother allies) without per-frame Set/object allocation
    const activeKeys = this.activeActorKeys;
    activeKeys.clear();
    let hasActiveBoss = false;
    const as = this.actorSimScratch;
    for (const a of g.actors.list) {
      if (a.state === 'gone') continue;
      if (a.isFoe && !a.dead) hasActiveBoss = true;
      activeKeys.add(a.key);
      const view = this.actorViews.get(a.key);
      if (view) {
        as.x = a.x;
        as.y = a.y;
        as.z = a.z;
        as.yaw = a.yaw;
        as.state = a.state;
        as.move = a.atk?.A?.id || a.move;
        as.moveT = a.atk ? a.atk.t : a.moveT;
        as.speed = a.speed;
        as.dead = a.dead;
        as.flash = a.flash;
        view.syncFromSim(as, ground(a.x, a.z), dt, alpha, animTimeScale);
      } else {
        void this.spawnActorView(s.sessionId, a.key);
      }
    }
    for (const [key, view] of this.actorViews.entries()) {
      if (!activeKeys.has(key)) {
        view.dispose();
        this.actorViews.delete(key);
      }
    }

    // Dynamic BGM intensity escalation during boss encounters or Musou rampage
    const wantBgm = hasActiveBoss || h.state === 'musou' ? 'boss' : 'battle';
    if (this.audio.getBgmMode() !== wantBgm) {
      this.audio.setBgmMode(wantBgm);
    }

    this.crowdView?.sync(g.crowd, h.x, h.z, dt, animTimeScale);
    this.vfx.update(g, this.heroView, dt);
    this.world.update(h.x, h.z, dt);
    this.cameraRig.update(g, dt);
    this.combatOverlay.updateAndRender(this.cameraRig.camera, dt);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.activeSessionId++;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.input.detach();
    this.cleanupBattleSession();
    if (this.previewView) {
      this.previewView.dispose();
      this.previewView = null;
    }
    this.previewKeyLight?.shadow.map?.dispose();
    this.previewKeyLight = null;
    this.previewRimLight = null;
    this.previewFireLights.length = 0;
    this.previewFlames.length = 0;
    this.previewBanners.length = 0;
    this.previewEmbers = null;
    for (const d of this.previewDisposables) {
      d.dispose();
    }
    this.previewDisposables.length = 0;
    this.combatOverlay.dispose();
    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
    this.vfx.dispose();
    this.world.dispose();
    this.portraits.dispose();
    this.audio.dispose();
    assetManager.disposeAll();
    disposeWeaponSharedMaterials();
    disposeAccessorySharedMaterials();
    pbrTextures.disposeAll();
    this.renderer.dispose();
  }
}
