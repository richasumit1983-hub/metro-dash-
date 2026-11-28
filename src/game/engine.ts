import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { createMaterialLibrary, type MaterialLibrary } from './materials';
import {
  buildCoinMesh,
  buildInspectorRig,
  buildObstacle,
  buildPowerupMesh,
  buildRunnerRig,
  buildTrackSegment,
  buildTrainCar,
  LANE_POSITIONS,
  TRAIN_HEIGHT,
  type InspectorRig,
  type ObstacleKind,
  type RunnerRig,
} from './models';
import {
  RUNNER_STYLES,
  type ActivePowerUp,
  type GamePhase,
  type HudSnapshot,
  type PowerUpType,
  type RunnerStyle,
} from './types';

// Reusable pre-allocated math helpers (Zero GC in tick loop)
const _vec3 = new THREE.Vector3();
const _vec3B = new THREE.Vector3();

interface TrackChunk {
  group: THREE.Group;
  z: number;
}

interface TrainEntity {
  group: THREE.Group;
  lane: number;
  z: number;
  length: number;
  hasRamp: boolean;
  isMoving: boolean;
  extraSpeed: number;
  active: boolean;
}

interface ObstacleEntity {
  group: THREE.Group;
  kind: ObstacleKind;
  lane: number;
  z: number;
  active: boolean;
}

interface CoinEntity {
  group: THREE.Group;
  lane: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  magnetized: boolean;
  phase: number;
}

interface PowerUpEntity {
  group: THREE.Group;
  type: PowerUpType | 'hoverboard';
  lane: number;
  y: number;
  z: number;
  collected: boolean;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  active: boolean;
}

const TRACK_SEGMENT_LENGTH = 36;
const TRACK_SEGMENT_COUNT = 7;
const SPAWN_Z_START = -175;
const DESPAWN_Z = 22;

const STORAGE_HIGHSCORE = 'metrodash_highscore_v1';
const STORAGE_COINS = 'metrodash_totalcoins_v1';

export class SubwayGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private mats: MaterialLibrary;
  private sound = new SoundEngine();
  private isSoftwareGl: boolean;

  private runner: RunnerRig;
  private inspector: InspectorRig;
  private currentStyle: RunnerStyle = RUNNER_STYLES[0];

  private chunks: TrackChunk[] = [];
  private trains: TrainEntity[] = [];
  private obstacles: ObstacleEntity[] = [];
  private coins: CoinEntity[] = [];
  private powerUps: PowerUpEntity[] = [];
  private particles: Particle[] = [];

  // Shared geometries for particles
  private particleGeo: THREE.BoxGeometry;
  private particleMats: Record<string, THREE.MeshBasicMaterial>;

  // Loop management
  private frameId = 0;
  private lastTime = 0;
  private disposed = false;
  private elapsed = 0;

  // Game state
  private phase: GamePhase = 'title';
  private baseSpeed = 20;
  private currentSpeed = 20;
  private distance = 0;
  private score = 0;
  private runCoins = 0;
  private totalCoins = 0;
  private highScore = 0;
  private isNewBest = false;
  private crashReason = '';

  // Player kinematics
  private targetLane = 1;
  private prevLane = 1;
  private playerX = 0;
  private playerY = 0;
  private playerVy = 0;
  private grounded = true;
  private coyoteTimer = 0;
  private rollTimer = 0;
  private invulnTimer = 0;
  private stumbleTimer = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private cameraTilt = 0;

  // Powerups & Hoverboard
  private hoverboards = 3;
  private hoverboardActiveRemaining = 0;
  private hoverboardCooldown = 0;
  private powerUpTimers: Record<PowerUpType, number> = {
    magnet: 0,
    jetpack: 0,
    sneakers: 0,
    multiplier: 0,
  };
  private powerUpDurations: Record<PowerUpType, number> = {
    magnet: 10,
    jetpack: 7.5,
    sneakers: 12,
    multiplier: 12,
  };
  private jetpackCoinTimer = 0;
  private nextSpawnDistance = 24;
  private patternIndex = 0;

  // Input buffering & pointer swipe
  private bufferedAction: { type: 'left' | 'right' | 'jump' | 'roll'; ttl: number } | null = null;
  private pointerStart: { x: number; y: number; time: number } | null = null;
  private pointerSwiped = false;

  // HUD callback throttler
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private hudEmitTimer = 0;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    // Load persisted stats
    try {
      this.highScore = Number(localStorage.getItem(STORAGE_HIGHSCORE) || '0') || 0;
      this.totalCoins = Number(localStorage.getItem(STORAGE_COINS) || '0') || 0;
    } catch {
      this.highScore = 0;
      this.totalCoins = 0;
    }

    // Software WebGL guard
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & horizon-matched daylight sky/fog
    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0x7dd3fc);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.Fog(0xbae6fd, 58, 168);

    // Camera
    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.2, 220);
    this.camera.position.set(0, 4.8, 7.6);
    this.camera.lookAt(0, 1.8, -14);

    // Procedural studio reflection environment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-Point Warm/Cool Outdoor Lighting
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.95);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    this.sunLight.position.set(18, 28, 14);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 85;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 24;
    this.sunLight.shadow.camera.bottom = -14;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.75);
    rimLight.position.set(-16, 12, -26);
    this.scene.add(rimLight);

    // Materials & Track Chunks
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.mats = createMaterialLibrary(maxAniso);

    for (let i = 0; i < TRACK_SEGMENT_COUNT; i++) {
      const seg = buildTrackSegment(this.mats, TRACK_SEGMENT_LENGTH, i);
      const z = 12 - i * TRACK_SEGMENT_LENGTH;
      seg.position.set(0, 0, z);
      this.scene.add(seg);
      this.chunks.push({ group: seg, z });
    }

    // Runner & Inspector
    this.runner = buildRunnerRig(this.mats, this.currentStyle);
    this.scene.add(this.runner.root);

    this.inspector = buildInspectorRig(this.mats);
    this.inspector.root.position.set(0, 0, 3.6);
    this.scene.add(this.inspector.root);

    // Pooled particle meshes
    this.particleGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    this.particleMats = {
      gold: new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
      cyan: new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
      flame: new THREE.MeshBasicMaterial({ color: 0xf97316 }),
      smoke: new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }),
      spark: new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    };
    for (let i = 0; i < 84; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, this.particleMats.gold);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        active: false,
      });
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('blur', this.handleWindowBlur);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private handleWindowBlur = (): void => {
    this.pointerStart = null;
    if (this.phase === 'playing') {
      this.pauseGame();
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing') this.pauseGame();
      else if (this.phase === 'paused') this.resumeGame();
      return;
    }

    if (this.phase === 'title' || this.phase === 'gameover') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.startRun();
      }
      return;
    }

    if (this.phase === 'paused') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.resumeGame();
      }
      return;
    }

    if (this.phase !== 'playing') return;

    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        this.queueAction('left');
        break;
      case 'ArrowRight':
      case 'KeyD':
        this.queueAction('right');
        break;
      case 'ArrowUp':
      case 'KeyW':
        e.preventDefault();
        this.queueAction('jump');
        break;
      case 'ArrowDown':
      case 'KeyS':
        e.preventDefault();
        this.queueAction('roll');
        break;
      case 'Space':
        e.preventDefault();
        this.activateHoverboard();
        break;
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    this.pointerStart = { x: e.clientX, y: e.clientY, time: performance.now() };
    this.pointerSwiped = false;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pointerStart || this.pointerSwiped || this.phase !== 'playing') return;
    const dx = e.clientX - this.pointerStart.x;
    const dy = e.clientY - this.pointerStart.y;
    const threshold = 28;
    if (Math.hypot(dx, dy) < threshold) return;

    this.pointerSwiped = true;
    if (Math.abs(dx) > Math.abs(dy)) {
      this.queueAction(dx < 0 ? 'left' : 'right');
    } else {
      this.queueAction(dy < 0 ? 'jump' : 'roll');
    }
  };

  private handlePointerUp = (): void => {
    this.pointerStart = null;
  };

  public triggerControl(action: 'left' | 'right' | 'jump' | 'roll' | 'hoverboard'): void {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    if (action === 'hoverboard') {
      this.activateHoverboard();
    } else {
      this.queueAction(action);
    }
  }

  private queueAction(type: 'left' | 'right' | 'jump' | 'roll'): void {
    if (!this.tryExecuteAction(type)) {
      this.bufferedAction = { type, ttl: 0.15 };
    }
  }

  private tryExecuteAction(type: 'left' | 'right' | 'jump' | 'roll'): boolean {
    if (type === 'left') {
      if (this.targetLane > 0) {
        this.prevLane = this.targetLane;
        this.targetLane -= 1;
        this.sound.playLaneSwitch();
        return true;
      }
      return false;
    }
    if (type === 'right') {
      if (this.targetLane < 2) {
        this.prevLane = this.targetLane;
        this.targetLane += 1;
        this.sound.playLaneSwitch();
        return true;
      }
      return false;
    }
    if (type === 'jump') {
      if (this.powerUpTimers.jetpack > 0) return false;
      if (this.grounded || this.coyoteTimer > 0) {
        const superJump = this.powerUpTimers.sneakers > 0;
        this.playerVy = superJump ? 20.8 : 15.0;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.rollTimer = 0;
        this.runner.bodyPivot.scale.set(0.84, 1.24, 0.84);
        this.spawnBurst(this.playerX, this.playerY + 0.1, 0, 'smoke', 7);
        this.sound.playJump(superJump);
        return true;
      }
      return false;
    }
    if (type === 'roll') {
      if (this.powerUpTimers.jetpack > 0) return false;
      if (!this.grounded) {
        // Fast-fall air slam directly into roll
        this.playerVy = Math.min(this.playerVy, -28);
      }
      this.rollTimer = 0.65;
      this.runner.bodyPivot.scale.set(1.22, 0.58, 1.18);
      this.spawnBurst(this.playerX, this.playerY + 0.15, 0, 'smoke', 6);
      this.sound.playRoll();
      return true;
    }
    return false;
  }

  public activateHoverboard(): void {
    if (this.phase !== 'playing') return;
    if (this.hoverboardActiveRemaining > 0 || this.hoverboardCooldown > 0 || this.hoverboards <= 0) return;
    if (this.powerUpTimers.jetpack > 0) return;

    this.hoverboards -= 1;
    this.hoverboardActiveRemaining = 16;
    this.runner.hoverboard.visible = true;
    this.spawnBurst(this.playerX, this.playerY + 0.3, 0, 'cyan', 16);
    this.sound.playHoverboardStart();
    this.emitHud();
  }

  public setRunnerStyle(style: RunnerStyle): void {
    this.currentStyle = style;
    this.runner.applyStyle(style);
  }

  public toggleMute(): boolean {
    const muted = this.sound.toggleMute();
    return muted;
  }

  public isMuted(): boolean {
    return this.sound.isMuted();
  }

  public startRun(): void {
    this.sound.unlock();
    this.clearEntities();

    this.phase = 'playing';
    this.baseSpeed = 20;
    this.currentSpeed = 20;
    this.distance = 0;
    this.score = 0;
    this.runCoins = 0;
    this.isNewBest = false;
    this.crashReason = '';

    this.targetLane = 1;
    this.prevLane = 1;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.grounded = true;
    this.coyoteTimer = 0;
    this.rollTimer = 0;
    this.invulnTimer = 0;
    this.stumbleTimer = 2.8; // Guard visible briefly at run start then falls back!
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.bufferedAction = null;

    this.hoverboards = 3;
    this.hoverboardActiveRemaining = 0;
    this.hoverboardCooldown = 0;
    this.powerUpTimers = { magnet: 0, jetpack: 0, sneakers: 0, multiplier: 0 };
    this.runner.hoverboard.visible = false;
    this.runner.jetpack.visible = false;
    this.runner.root.visible = true;
    this.runner.bodyPivot.scale.set(1, 1, 1);

    this.nextSpawnDistance = 16;
    this.patternIndex = 0;

    // Pre-populate opening straightaway coins & first patterns
    this.spawnCoinLine(1, -24, -44, 6, 0.75);
    this.spawnPatternAt(-76);
    this.spawnPatternAt(-114);
    this.spawnPatternAt(-152);

    this.emitHud();
  }

  public pauseGame(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.emitHud();
    }
  }

  public resumeGame(): void {
    if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTime = performance.now();
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.clearEntities();
    this.phase = 'title';
    this.targetLane = 1;
    this.playerX = 0;
    this.playerY = 0;
    this.rollTimer = 0;
    this.hoverboardActiveRemaining = 0;
    this.powerUpTimers = { magnet: 0, jetpack: 0, sneakers: 0, multiplier: 0 };
    this.runner.hoverboard.visible = false;
    this.runner.jetpack.visible = false;
    this.runner.bodyPivot.scale.set(1, 1, 1);
    this.emitHud();
  }

  private clearEntities(): void {
    for (const t of this.trains) this.scene.remove(t.group);
    for (const o of this.obstacles) this.scene.remove(o.group);
    for (const c of this.coins) this.scene.remove(c.group);
    for (const p of this.powerUps) this.scene.remove(p.group);
    this.trains = [];
    this.obstacles = [];
    this.coins = [];
    this.powerUps = [];
  }

  private spawnTrain(lane: number, z: number, schemeIdx: number, hasRamp: boolean, isMoving: boolean): void {
    const length = 14;
    const group = buildTrainCar(this.mats, schemeIdx, hasRamp, length);
    group.position.set(LANE_POSITIONS[lane], 0, z);
    this.scene.add(group);
    this.trains.push({
      group,
      lane,
      z,
      length,
      hasRamp,
      isMoving,
      extraSpeed: isMoving ? 11 + Math.min(8, this.distance * 0.005) : 0,
      active: true,
    });
  }

  private spawnObstacle(kind: ObstacleKind, lane: number, z: number): void {
    const group = buildObstacle(this.mats, kind);
    group.position.set(LANE_POSITIONS[lane], 0, z);
    this.scene.add(group);
    this.obstacles.push({ group, kind, lane, z, active: true });
  }

  private spawnCoin(lane: number, z: number, y = 0.75): void {
    const group = buildCoinMesh(this.mats);
    const x = LANE_POSITIONS[lane];
    group.position.set(x, y, z);
    this.scene.add(group);
    this.coins.push({
      group,
      lane,
      x,
      y,
      z,
      collected: false,
      magnetized: false,
      phase: z * 0.25,
    });
  }

  private spawnCoinLine(lane: number, startZ: number, endZ: number, count: number, y = 0.75): void {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1);
      const z = THREE.MathUtils.lerp(startZ, endZ, t);
      this.spawnCoin(lane, z, y);
    }
  }

  private spawnCoinArc(lane: number, centerZ: number, span = 7.5, peakY = 2.6, count = 5): void {
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1); // 0..1
      const z = centerZ + (0.5 - t) * span;
      const arch = 4 * t * (1 - t); // 0..1..0
      const y = 0.8 + arch * (peakY - 0.8);
      this.spawnCoin(lane, z, y);
    }
  }

  private spawnPowerUp(type: PowerUpType | 'hoverboard', lane: number, z: number, y = 1.05): void {
    const group = buildPowerupMesh(type);
    group.position.set(LANE_POSITIONS[lane], y, z);
    this.scene.add(group);
    this.powerUps.push({ group, type, lane, y, z, collected: false });
  }

  private spawnPatternAt(baseZ: number): void {
    const pattern = this.patternIndex % 6;
    this.patternIndex += 1;
    const schemeBase = this.patternIndex;

    if (pattern === 0) {
      // Train canyon: 1 ramp train + 1 oncoming train + 1 coin track with low barrier
      const rampLane = this.patternIndex % 3;
      const movingLane = (rampLane + 1) % 3;
      const openLane = (rampLane + 2) % 3;

      this.spawnTrain(rampLane, baseZ - 6, schemeBase, true, false);
      this.spawnCoinLine(rampLane, baseZ + 1, baseZ - 12, 6, TRAIN_HEIGHT + 0.85);

      this.spawnTrain(movingLane, baseZ - 26, schemeBase + 1, false, true);

      this.spawnObstacle('low_barrier', openLane, baseZ);
      this.spawnCoinArc(openLane, baseZ, 7, 2.5, 5);
    } else if (pattern === 1) {
      // Hurdle rhythm: alternating jump and roll across lanes
      const lA = (this.patternIndex + 0) % 3;
      const lB = (this.patternIndex + 1) % 3;
      const lC = (this.patternIndex + 2) % 3;

      this.spawnObstacle('low_barrier', lA, baseZ);
      this.spawnCoinArc(lA, baseZ, 7, 2.45, 5);

      this.spawnObstacle('high_arch', lB, baseZ);
      this.spawnCoinLine(lB, baseZ + 3, baseZ - 5, 4, 0.65);

      this.spawnObstacle('tall_barricade', lC, baseZ);
      this.spawnObstacle('high_arch', lA, baseZ - 15);
      this.spawnCoinLine(lA, baseZ - 12, baseZ - 19, 4, 0.65);
    } else if (pattern === 2) {
      // Twin parked trains with ramp & roof power-up
      const leftOrRight = this.patternIndex % 2 === 0 ? 0 : 2;
      const center = 1;
      const other = leftOrRight === 0 ? 2 : 0;

      this.spawnTrain(center, baseZ - 6, schemeBase + 2, true, false);
      this.spawnCoinLine(center, baseZ - 1, baseZ - 11, 5, TRAIN_HEIGHT + 0.85);
      this.spawnTrain(leftOrRight, baseZ - 6, schemeBase + 3, false, false);

      this.spawnObstacle('high_arch', other, baseZ - 4);
      this.spawnCoinLine(other, baseZ, baseZ - 12, 6, 0.65);

      const puList: Array<PowerUpType | 'hoverboard'> = ['magnet', 'jetpack', 'sneakers', 'multiplier', 'hoverboard'];
      const pu = puList[this.patternIndex % puList.length];
      this.spawnPowerUp(pu, center, baseZ - 13, TRAIN_HEIGHT + 1.05);
    } else if (pattern === 3) {
      // Express oncoming wave + clear weave
      const openLane = this.patternIndex % 3;
      const b1 = (openLane + 1) % 3;
      const b2 = (openLane + 2) % 3;

      this.spawnTrain(b1, baseZ - 24, schemeBase + 1, false, true);
      this.spawnObstacle('tall_barricade', b2, baseZ);
      this.spawnCoinLine(openLane, baseZ + 3, baseZ - 11, 6, 0.75);
      this.spawnObstacle('low_barrier', openLane, baseZ - 16);
      this.spawnCoinArc(openLane, baseZ - 16, 7, 2.45, 5);
    } else if (pattern === 4) {
      // Double ramp express station
      this.spawnTrain(0, baseZ - 7, schemeBase, true, false);
      this.spawnTrain(2, baseZ - 7, schemeBase + 2, true, false);
      this.spawnCoinLine(0, baseZ - 1, baseZ - 12, 5, TRAIN_HEIGHT + 0.85);
      this.spawnCoinLine(2, baseZ - 1, baseZ - 12, 5, TRAIN_HEIGHT + 0.85);

      this.spawnObstacle('high_arch', 1, baseZ - 4);
      this.spawnCoinLine(1, baseZ, baseZ - 10, 5, 0.65);
    } else {
      // Slalom barricades + ground power-up
      const laneA = this.patternIndex % 3;
      const laneB = (laneA + 1) % 3;
      const laneC = (laneA + 2) % 3;

      this.spawnObstacle('tall_barricade', laneA, baseZ);
      this.spawnObstacle('low_barrier', laneB, baseZ);
      this.spawnCoinLine(laneC, baseZ + 2, baseZ - 8, 5, 0.75);

      this.spawnObstacle('tall_barricade', laneC, baseZ - 14);
      this.spawnObstacle('high_arch', laneB, baseZ - 14);
      this.spawnCoinLine(laneA, baseZ - 11, baseZ - 19, 4, 0.75);

      if (this.patternIndex % 2 === 1) {
        const puList: Array<PowerUpType | 'hoverboard'> = ['magnet', 'sneakers', 'jetpack', 'multiplier'];
        this.spawnPowerUp(puList[this.patternIndex % puList.length], laneC, baseZ - 10, 1.05);
      }
    }
  }

  private spawnBurst(x: number, y: number, z: number, kind: keyof typeof this.particleMats, count: number): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.35 + Math.random() * 0.25;
      p.mesh.material = this.particleMats[kind];
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(0.8 + Math.random() * 0.8);
      p.mesh.visible = true;
      const angle = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 5.2;
      p.vx = Math.cos(angle) * spd;
      p.vy = 2.0 + Math.random() * 4.5;
      p.vz = Math.sin(angle) * spd;
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private getGroundHeightUnderPlayer(): number {
    let groundY = 0;
    for (const train of this.trains) {
      if (!train.active) continue;
      const laneX = LANE_POSITIONS[train.lane];
      if (Math.abs(this.playerX - laneX) > 1.32) continue;

      const zBack = train.z - train.length / 2;
      const zFront = train.z + train.length / 2;

      // On top of train roof
      if (0 >= zBack - 0.35 && 0 <= zFront + 0.35 && this.playerY >= TRAIN_HEIGHT - 0.85) {
        groundY = Math.max(groundY, TRAIN_HEIGHT);
      }

      // On sloped front ramp (+Z end)
      if (train.hasRamp) {
        const rampEndZ = zFront + 4.6;
        if (0 >= zFront - 0.2 && 0 <= rampEndZ + 0.25) {
          const t = THREE.MathUtils.clamp((rampEndZ - 0) / 4.6, 0, 1);
          const rampY = t * TRAIN_HEIGHT;
          if (this.playerY >= rampY - 0.95) {
            groundY = Math.max(groundY, rampY);
          }
        }
      }
    }
    return groundY;
  }

  private handleCollision(isSideGlance: boolean, targetBackLane: number, reason: string): void {
    if (this.invulnTimer > 0 || this.powerUpTimers.jetpack > 0) return;

    // Hoverboard shield absorbs any fatal or non-fatal hit
    if (this.hoverboardActiveRemaining > 0) {
      this.hoverboardActiveRemaining = 0;
      this.hoverboardCooldown = 1.5;
      this.runner.hoverboard.visible = false;
      this.invulnTimer = 1.6;
      this.hitstopTimer = 0.045;
      this.shakeIntensity = 0.55;
      this.spawnBurst(this.playerX, this.playerY + 0.8, -0.5, 'cyan', 26);
      this.sound.playShieldBreak();
      this.emitHud();
      return;
    }

    if (isSideGlance && this.stumbleTimer <= 0) {
      // Stumble recovery: push back to previous lane, guard closes in!
      this.targetLane = targetBackLane;
      this.stumbleTimer = 5.5;
      this.invulnTimer = 0.65;
      this.shakeIntensity = 0.35;
      this.spawnBurst(this.playerX, this.playerY + 0.8, 0, 'spark', 12);
      this.sound.playStumble();
      this.emitHud();
      return;
    }

    // Game over!
    this.phase = 'gameover';
    this.crashReason = reason;
    this.hitstopTimer = 0.065;
    this.shakeIntensity = 0.72;
    this.spawnBurst(this.playerX, this.playerY + 0.9, -0.4, 'spark', 28);
    this.sound.playCrash();

    const finalScore = Math.floor(this.score);
    if (finalScore > this.highScore) {
      this.highScore = finalScore;
      this.isNewBest = true;
      try {
        localStorage.setItem(STORAGE_HIGHSCORE, String(this.highScore));
      } catch {
        // Ignore storage errors
      }
    }
    try {
      localStorage.setItem(STORAGE_COINS, String(this.totalCoins));
    } catch {
      // Ignore storage errors
    }
    this.emitHud();
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsed += dt;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCamera(dt);
      this.renderer.render(this.scene, this.camera);
      this.scheduleNextTick();
      return;
    }

    if (this.phase === 'title') {
      this.updateTitleDemo(dt);
    } else if (this.phase === 'playing') {
      this.updateGameplay(dt);
    } else if (this.phase === 'gameover') {
      this.updateParticles(dt);
      this.updateCamera(dt);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  private updateTitleDemo(dt: number): void {
    const demoSpeed = 12;
    this.scrollTrackChunks(demoSpeed * dt);
    this.animateRunner(dt, demoSpeed, true, false, false, false);
    this.animateInspector(dt, 0.15);

    // Gentle orbital sway on title screen
    this.camera.position.set(
      Math.sin(this.elapsed * 0.45) * 1.6,
      4.1 + Math.sin(this.elapsed * 0.7) * 0.25,
      7.2,
    );
    this.camera.lookAt(0, 1.5, -16);
  }

  private updateGameplay(dt: number): void {
    // Speed ramp (starts 20 m/s, climbs smoothly to 42 m/s)
    this.baseSpeed = Math.min(42, 20 + this.distance * 0.0115);
    const jetBoost = this.powerUpTimers.jetpack > 0 ? 1.45 : 1.0;
    this.currentSpeed = this.baseSpeed * jetBoost;

    const dz = this.currentSpeed * dt;
    this.distance += dz;

    const mult = (1 + Math.floor(this.distance / 250)) * (this.powerUpTimers.multiplier > 0 ? 2 : 1);
    this.score += dz * 2.5 * mult;

    // Powerup & status timers
    if (this.hoverboardActiveRemaining > 0) {
      this.hoverboardActiveRemaining = Math.max(0, this.hoverboardActiveRemaining - dt);
      if (this.hoverboardActiveRemaining <= 0) {
        this.runner.hoverboard.visible = false;
      }
    }
    if (this.hoverboardCooldown > 0) this.hoverboardCooldown = Math.max(0, this.hoverboardCooldown - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    if (this.rollTimer > 0) this.rollTimer = Math.max(0, this.rollTimer - dt);

    (Object.keys(this.powerUpTimers) as PowerUpType[]).forEach((k) => {
      if (this.powerUpTimers[k] > 0) {
        this.powerUpTimers[k] = Math.max(0, this.powerUpTimers[k] - dt);
      }
    });

    const isJetpack = this.powerUpTimers.jetpack > 0;
    this.runner.jetpack.visible = isJetpack;

    const superGlow = this.powerUpTimers.sneakers > 0 ? 1.5 : 0;
    for (const s of this.runner.sneakerGlows) {
      (s.material as THREE.MeshStandardMaterial).emissiveIntensity = superGlow;
    }

    // Input buffer retry
    if (this.bufferedAction) {
      this.bufferedAction.ttl -= dt;
      if (this.tryExecuteAction(this.bufferedAction.type) || this.bufferedAction.ttl <= 0) {
        this.bufferedAction = null;
      }
    }

    // Horizontal lane damping
    const targetX = LANE_POSITIONS[this.targetLane];
    this.playerX = THREE.MathUtils.damp(this.playerX, targetX, 18, dt);
    const laneDiff = targetX - this.playerX;

    // Vertical physics
    const groundY = isJetpack ? 6.2 : this.getGroundHeightUnderPlayer();
    if (isJetpack) {
      this.playerY = THREE.MathUtils.damp(this.playerY, 6.2, 7.5, dt);
      this.playerVy = 0;
      this.grounded = false;
      this.jetpackCoinTimer += dt;
      if (this.jetpackCoinTimer >= 0.16) {
        this.jetpackCoinTimer = 0;
        const skyLane = Math.floor(Math.sin(this.elapsed * 1.4) * 1.2 + 1.5);
        this.spawnCoin(THREE.MathUtils.clamp(skyLane, 0, 2), -65, 6.3);
        this.spawnBurst(this.playerX - 0.15, this.playerY + 0.75, 0.35, 'flame', 2);
        this.spawnBurst(this.playerX + 0.15, this.playerY + 0.75, 0.35, 'flame', 2);
      }
    } else {
      if (this.grounded) {
        if (this.playerY > groundY + 0.12) {
          this.grounded = false;
          this.coyoteTimer = 0.1;
        } else {
          this.playerY = groundY;
          this.playerVy = 0;
          this.coyoteTimer = 0.1;
        }
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
        this.playerVy += -38 * dt;
        this.playerY += this.playerVy * dt;
        if (this.playerY <= groundY) {
          this.playerY = groundY;
          this.playerVy = 0;
          this.grounded = true;
          this.runner.bodyPivot.scale.set(1.16, 0.82, 1.12);
          this.spawnBurst(this.playerX, groundY + 0.08, 0, 'smoke', 5);
        }
      }
    }

    // Scroll track & spawn new patterns
    this.scrollTrackChunks(dz);
    this.nextSpawnDistance -= dz;
    if (this.nextSpawnDistance <= 0) {
      this.spawnPatternAt(SPAWN_Z_START);
      this.nextSpawnDistance = 30 + Math.min(12, this.currentSpeed * 0.25);
    }

    // Update trains & check collisions
    for (let i = this.trains.length - 1; i >= 0; i--) {
      const t = this.trains[i];
      const trainDz = (this.currentSpeed + (t.isMoving ? t.extraSpeed : 0)) * dt;
      t.z += trainDz;
      t.group.position.z = t.z;

      if (t.z > DESPAWN_Z + t.length) {
        this.scene.remove(t.group);
        this.trains.splice(i, 1);
        continue;
      }

      // Collision check against train hull (skip if on top or riding up ramp)
      const zBack = t.z - t.length / 2;
      const zFront = t.z + t.length / 2;
      const laneX = LANE_POSITIONS[t.lane];

      if (Math.abs(this.playerX - laneX) < 1.24 && 0 >= zBack - 0.3 && 0 <= zFront + 0.3) {
        let rampSafe = false;
        if (t.hasRamp && 0 >= zFront - 0.8) {
          rampSafe = true;
        }
        if (!rampSafe && this.playerY < TRAIN_HEIGHT - 0.55) {
          const nearFront = Math.abs(0 - zFront) < 1.45;
          const isGlancing = !nearFront && Math.abs(laneDiff) > 0.28;
          this.handleCollision(isGlancing, this.prevLane, t.isMoving ? 'Struck an oncoming express train' : 'Crashed into a parked metro coach');
        }
      }
    }

    // Update obstacles & check collisions
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      o.z += dz;
      o.group.position.z = o.z;

      if (o.z > DESPAWN_Z) {
        this.scene.remove(o.group);
        this.obstacles.splice(i, 1);
        continue;
      }

      if (!o.active) continue;
      const laneX = LANE_POSITIONS[o.lane];
      if (Math.abs(o.z) < 0.72 && Math.abs(this.playerX - laneX) < 1.02) {
        const isRolling = this.rollTimer > 0;
        let hit = false;
        let reason = 'Hit a track barrier';
        if (o.kind === 'low_barrier') {
          hit = this.playerY < 1.05;
          reason = 'Tripped over a low track barrier';
        } else if (o.kind === 'high_arch') {
          hit = !isRolling && this.playerY < 2.42 && this.playerY + 1.65 > 1.12;
          reason = 'Clipped an overhead signal beam';
        } else {
          hit = this.playerY < 2.55;
          reason = 'Smashed into a heavy barricade';
        }

        if (hit) {
          o.active = false;
          const isGlancing = Math.abs(laneDiff) > 0.45 && o.kind === 'tall_barricade';
          this.handleCollision(isGlancing, this.prevLane, reason);
        }
      }
    }

    // Update coins & magnet pull
    const magnetOn = this.powerUpTimers.magnet > 0;
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.z += dz;

      if (c.z > DESPAWN_Z) {
        this.scene.remove(c.group);
        this.coins.splice(i, 1);
        continue;
      }

      if (magnetOn && !c.collected && c.z > -24 && c.z < 3) {
        c.magnetized = true;
      }

      if (c.magnetized) {
        c.x = THREE.MathUtils.damp(c.x, this.playerX, 16, dt);
        c.y = THREE.MathUtils.damp(c.y, this.playerY + 0.9, 16, dt);
        c.z = THREE.MathUtils.damp(c.z, 0, 16, dt);
      }

      c.group.position.set(c.x, c.y + Math.sin(this.elapsed * 5 + c.phase) * 0.1, c.z);
      c.group.rotation.y = this.elapsed * 4.2 + c.phase;

      // Pickup distance check
      const dy = (this.playerY + 0.9) - c.y;
      const dx = this.playerX - c.x;
      if (dx * dx + dy * dy + c.z * c.z < 1.85) {
        this.runCoins += 1;
        this.totalCoins += 1;
        this.score += 15 * mult;
        this.spawnBurst(c.x, c.y, c.z, 'gold', 5);
        this.sound.playCoin();
        this.scene.remove(c.group);
        this.coins.splice(i, 1);
      }
    }

    // Update power-ups
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const p = this.powerUps[i];
      p.z += dz;
      p.group.position.set(
        LANE_POSITIONS[p.lane],
        p.y + Math.sin(this.elapsed * 3.5 + i) * 0.16,
        p.z,
      );
      p.group.rotation.y = this.elapsed * 2.4;

      if (p.z > DESPAWN_Z) {
        this.scene.remove(p.group);
        this.powerUps.splice(i, 1);
        continue;
      }

      const dx = this.playerX - LANE_POSITIONS[p.lane];
      const dy = (this.playerY + 0.95) - p.y;
      if (dx * dx + dy * dy + p.z * p.z < 2.2) {
        if (p.type === 'hoverboard') {
          this.hoverboards += 1;
          this.spawnBurst(this.playerX, p.y, 0, 'cyan', 14);
        } else {
          this.powerUpTimers[p.type] = this.powerUpDurations[p.type];
          this.spawnBurst(this.playerX, p.y, 0, 'gold', 14);
        }
        this.sound.playPowerUp();
        this.scene.remove(p.group);
        this.powerUps.splice(i, 1);
        this.emitHud();
      }
    }

    // Runner transform & animations
    this.runner.root.position.set(this.playerX, this.playerY, 0);
    this.runner.shadowPlane.position.y = -(this.playerY - groundY) + 0.025;
    const shadowScale = THREE.MathUtils.clamp(1 - (this.playerY - groundY) * 0.12, 0.35, 1);
    this.runner.shadowPlane.scale.setScalar(shadowScale);
    this.runner.bodyPivot.rotation.z = THREE.MathUtils.clamp(laneDiff * 0.14, -0.35, 0.35);

    // Invulnerability flicker
    this.runner.root.visible = this.invulnTimer <= 0 || Math.floor(this.elapsed * 18) % 2 === 0;

    this.animateRunner(
      dt,
      this.currentSpeed,
      this.grounded,
      this.rollTimer > 0,
      this.hoverboardActiveRemaining > 0,
      isJetpack,
    );

    // Inspector chase proximity
    const chaseTargetZ = this.stumbleTimer > 0 ? 2.6 : 11.5;
    this.animateInspector(dt, chaseTargetZ);

    // Footstep synth
    this.sound.tickFootstep(
      dt,
      this.currentSpeed,
      this.grounded,
      isJetpack,
      this.hoverboardActiveRemaining > 0,
    );

    this.updateParticles(dt);
    this.updateCamera(dt, laneDiff, isJetpack);

    // Throttled HUD updates (~20Hz)
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private scrollTrackChunks(dz: number): void {
    let minZ = Infinity;
    for (const c of this.chunks) {
      c.z += dz;
      if (c.z < minZ) minZ = c.z;
    }
    for (const c of this.chunks) {
      if (c.z > 44) {
        c.z = minZ - TRACK_SEGMENT_LENGTH;
        minZ = c.z;
      }
      c.group.position.z = c.z;
    }
  }

  private animateRunner(
    dt: number,
    speed: number,
    grounded: boolean,
    rolling: boolean,
    hoverboarding: boolean,
    jetpack: boolean,
  ): void {
    // Recover squash & stretch smoothly
    this.runner.bodyPivot.scale.x = THREE.MathUtils.damp(this.runner.bodyPivot.scale.x, 1, 12, dt);
    this.runner.bodyPivot.scale.y = THREE.MathUtils.damp(this.runner.bodyPivot.scale.y, rolling ? 0.56 : 1, 14, dt);
    this.runner.bodyPivot.scale.z = THREE.MathUtils.damp(this.runner.bodyPivot.scale.z, 1, 12, dt);

    if (rolling) {
      this.runner.torso.rotation.x = -0.85;
      this.runner.leftLeg.rotation.x = 0.7;
      this.runner.rightLeg.rotation.x = 0.7;
      this.runner.leftArm.rotation.x = -0.8;
      this.runner.rightArm.rotation.x = -0.8;
      return;
    }

    if (hoverboarding) {
      this.runner.torso.rotation.x = 0.14;
      this.runner.torso.rotation.y = Math.sin(this.elapsed * 3) * 0.12 + 0.35;
      this.runner.leftLeg.rotation.x = -0.25;
      this.runner.rightLeg.rotation.x = 0.25;
      this.runner.leftArm.rotation.z = -0.45;
      this.runner.rightArm.rotation.z = 0.45;
      this.runner.leftArm.rotation.x = 0;
      this.runner.rightArm.rotation.x = 0;
      return;
    }

    this.runner.torso.rotation.y = 0;
    this.runner.leftArm.rotation.z = 0;
    this.runner.rightArm.rotation.z = 0;

    if (jetpack) {
      this.runner.torso.rotation.x = -0.35;
      this.runner.leftLeg.rotation.x = 0.25 + Math.sin(this.elapsed * 8) * 0.08;
      this.runner.rightLeg.rotation.x = -0.15 + Math.cos(this.elapsed * 8) * 0.08;
      this.runner.leftArm.rotation.x = -0.6;
      this.runner.rightArm.rotation.x = -0.6;
      return;
    }

    if (!grounded) {
      this.runner.torso.rotation.x = 0.18;
      this.runner.leftLeg.rotation.x = 0.55;
      this.runner.rightLeg.rotation.x = -0.45;
      this.runner.leftArm.rotation.x = -0.75;
      this.runner.rightArm.rotation.x = 0.55;
      return;
    }

    // Pumping sprint cycle
    const freq = speed * 0.68;
    const phase = this.elapsed * freq;
    const swing = Math.sin(phase);
    this.runner.torso.rotation.x = 0.16;
    this.runner.torso.position.y = 0.88 + Math.abs(swing) * 0.07;
    this.runner.leftLeg.rotation.x = swing * 0.92;
    this.runner.rightLeg.rotation.x = -swing * 0.92;
    this.runner.leftArm.rotation.x = -swing * 0.85;
    this.runner.rightArm.rotation.x = swing * 0.85;
  }

  private animateInspector(dt: number, targetZ: number): void {
    const z = THREE.MathUtils.damp(this.inspector.root.position.z, targetZ, 4.5, dt);
    const x = THREE.MathUtils.damp(this.inspector.root.position.x, this.playerX * 0.85, 7, dt);
    this.inspector.root.position.set(x, 0, z);
    const swing = Math.sin(this.elapsed * 14);
    this.inspector.leftLeg.rotation.x = swing * 0.8;
    this.inspector.rightLeg.rotation.x = -swing * 0.8;
    this.inspector.leftArm.rotation.x = -swing * 0.7;
    this.inspector.rightArm.rotation.x = -0.9 + swing * 0.25;
    this.inspector.drone.position.y = 1.45 + Math.sin(this.elapsed * 6) * 0.16;
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 14 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const scale = Math.max(0.01, 1 - p.life / p.maxLife);
      p.mesh.scale.setScalar(scale);
    }
  }

  private updateCamera(dt: number, laneDiff = 0, isJetpack = false): void {
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.2);
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity * 0.55;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.45;

    const targetCamX = this.playerX * 0.62;
    const targetCamY = this.playerY + (isJetpack ? 3.8 : 4.2);
    const targetCamZ = isJetpack ? 8.8 : 7.4;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetCamX, 10, dt) + shakeX;
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetCamY, 8, dt) + shakeY;
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetCamZ, 6, dt);

    // Dynamic FOV widening with speed
    const targetFov = 62 + ((this.currentSpeed - 20) / 22) * 10;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();

    _vec3.set(this.playerX * 0.55, this.playerY + 1.65, -16);
    _vec3B.copy(this.camera.position);
    this.camera.lookAt(_vec3);

    this.cameraTilt = THREE.MathUtils.damp(this.cameraTilt, -laneDiff * 0.025, 10, dt);
    this.camera.rotation.z = this.cameraTilt;
  }

  private emitHud(): void {
    const activePowerUps: ActivePowerUp[] = [];
    (Object.keys(this.powerUpTimers) as PowerUpType[]).forEach((type) => {
      if (this.powerUpTimers[type] > 0) {
        activePowerUps.push({
          type,
          remaining: this.powerUpTimers[type],
          duration: this.powerUpDurations[type],
        });
      }
    });

    const mult = (1 + Math.floor(this.distance / 250)) * (this.powerUpTimers.multiplier > 0 ? 2 : 1);

    this.onHudUpdate({
      phase: this.phase,
      score: Math.floor(this.score),
      highScore: Math.max(this.highScore, Math.floor(this.score)),
      coins: this.runCoins,
      totalCoins: this.totalCoins,
      distance: Math.floor(this.distance),
      multiplier: mult,
      speedKmh: Math.round(this.currentSpeed * 3.2),
      hoverboards: this.hoverboards,
      hoverboardActiveRemaining: this.hoverboardActiveRemaining,
      hoverboardCooldown: this.hoverboardCooldown,
      activePowerUps,
      stumbleWarning: this.stumbleTimer > 0 && this.distance > 12,
      isNewBest: this.isNewBest,
      crashReason: this.crashReason,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
      }
    });
    this.particleGeo.dispose();
    Object.values(this.particleMats).forEach((m) => m.dispose());
    this.mats.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
