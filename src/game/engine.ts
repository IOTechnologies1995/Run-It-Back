import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ViewArms } from './viewArms';
import { SoundEngine } from './audio';
import { InputController } from './input';
import { createMaterialLibrary, MaterialLibrary } from './materials';
import {
  AnchorBeaconRig,
  animateRunnerRig,
  createAnchorBeacon,
  createRunnerRig,
  RunnerRig,
} from './models';
import { PlayerPhysics } from './physics';
import { ProceduralWorld } from './procedural';
import { loadHighScores, recordRunResult, triggerHaptic } from './storage';
import { TemporalSystem } from './temporal';
import {
  DeathCause,
  GameSettings,
  GameState,
  GraphicsQuality,
  HighScoreData,
  HudSnapshot,
  InputAction,
  PlayerSnapshot,
  SegmentKind,
  WORLD_CONSTANTS,
} from './types';
import { WorldVisualPool } from './worldPool';

interface BurstParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  active: boolean;
}

const _camTarget = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class RunItBackEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onHighScoreUpdate: (scores: HighScoreData) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envTexture: THREE.Texture;
  private mats: MaterialLibrary;

  private keyLight: THREE.DirectionalLight;
  private temporalLight: THREE.PointLight;
  private echoLight: THREE.PointLight;

  private world = new ProceduralWorld();
  private worldPool: WorldVisualPool;
  private physics = new PlayerPhysics();
  private temporal = new TemporalSystem();
  private audio = new SoundEngine();
  private input: InputController;

  private viewArms = new ViewArms();
  private playerRig: RunnerRig;
  private echoRig: RunnerRig;
  private anchorARig: AnchorBeaconRig;
  private anchorBRig: AnchorBeaconRig;

  // Pooled particle system (zero per-frame allocations)
  private particles: BurstParticle[] = [];
  private particleGeo: THREE.SphereGeometry;
  private goldPartMat: THREE.MeshBasicMaterial;
  private purplePartMat: THREE.MeshBasicMaterial;
  private amberPartMat: THREE.MeshBasicMaterial;
  private redPartMat: THREE.MeshBasicMaterial;

  // Game & runtime state
  private settings: GameSettings;
  private highScores: HighScoreData;
  private state: GameState = GameState.MENU;
  private deathCause: DeathCause = DeathCause.NONE;
  private isNewHighScore = false;
  private score = 0;
  private maxDistanceReached = 0;
  private coinsCollected = 0;
  private surgeEnergy = 0;
  private lastEnergyMilestone = 0;
  private surgeFlash = 0;
  private surgeFrom: PlayerSnapshot | null = null;
  private surgeTo: PlayerSnapshot | null = null;
  private surgeElapsed = 0;
  private cyanPartMat = new THREE.MeshBasicMaterial({color: '#67e8f9'});

  // Rewind interpolation state
  private rewindElapsed = 0;
  private rewindFrom: PlayerSnapshot | null = null;
  private rewindTo: PlayerSnapshot | null = null;

  // Camera & visual FX state
  private cameraShake = 0;
  private cameraRoll = 0;
  private menuCruiseZ = 0;
  private elapsedTime = 0;
  private lastTickMs = 0;
  private hudEmitAccum = 0;
  private echoTrailAccum = 0;
  private frameId = 0;
  private disposed = false;
  private lastIdleDraw = 0;

  constructor(
    container: HTMLElement,
    settings: GameSettings,
    onHudUpdate: (hud: HudSnapshot) => void,
    onHighScoreUpdate: (scores: HighScoreData) => void
  ) {
    this.container = container;
    this.settings = { ...settings };
    this.highScores = loadHighScores();
    this.onHudUpdate = onHudUpdate;
    this.onHighScoreUpdate = onHighScoreUpdate;

    this.isSoftwareGl = detectSoftwareWebGL();

    // Renderer configured for crisp futuristic PBR & mobile 60 FPS
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && settings.graphicsQuality !== GraphicsQuality.LOW,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = .85;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    // Scene with deep obsidian-cyan futuristic atmosphere & horizon-matched fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#020713');
    this.scene.fog = new THREE.FogExp2('#020713', 0.016);

    // Camera tuned for portrait mobile & landscape desktop alike
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(this.computeBaseFov(w, h), w / h, 0.2, 220);

    this.scene.add(this.camera);
    this.camera.add(this.viewArms.root);
    // Procedural Studio Environment Map for crisp metallic/gold PBR reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envTexture = pmrem.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.envTexture;
    roomEnv.dispose();
    pmrem.dispose();

    // Warm/Cool 3-Point Lighting Rig
    const hemi = new THREE.HemisphereLight('#67e8f9', '#080d18', 0.32);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight('#b5d9ff', .65);
    this.keyLight.position.set(12, 24, 14);
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 80;
    this.keyLight.shadow.camera.left = -18;
    this.keyLight.shadow.camera.right = 18;
    this.keyLight.shadow.camera.top = 18;
    this.keyLight.shadow.camera.bottom = -18;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rimLight = new THREE.DirectionalLight('#22d3ee', .45);
    rimLight.position.set(-14, 10, -24);
    this.scene.add(rimLight);

    this.temporalLight = new THREE.PointLight('#a855f7', 0, 26);
    this.scene.add(this.temporalLight);

    this.echoLight = new THREE.PointLight('#ff1e42', 0, 16);
    this.scene.add(this.echoLight);

    // Materials & pooled world
    this.mats = createMaterialLibrary(this.renderer);
    this.worldPool = new WorldVisualPool(this.mats);
    this.scene.add(this.worldPool.root);

    // Composite runner, Echo, and purple Anchor monuments
    this.playerRig = createRunnerRig(this.mats, false);
    this.scene.add(this.playerRig.root);

    this.echoRig = createRunnerRig(this.mats, true);
    this.echoRig.root.visible = false;
    this.scene.add(this.echoRig.root);

    this.anchorARig = createAnchorBeacon(this.mats, 'A');
    this.anchorBRig = createAnchorBeacon(this.mats, 'B');
    this.scene.add(this.anchorARig.root, this.anchorBRig.root);

    // Pre-allocated burst particle pool
    this.particleGeo = new THREE.SphereGeometry(.065,6,4);
    this.goldPartMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
    this.purplePartMat = new THREE.MeshBasicMaterial({ color: '#c084fc' });
    this.amberPartMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
    this.redPartMat = new THREE.MeshBasicMaterial({ color: '#ff2a4d' });
    for (let i = 0; i < 64; i++) {
      const m = new THREE.Mesh(this.particleGeo, this.goldPartMat);
      m.visible = false;
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
        active: false,
      });
    }

    // Input controller
    this.input = new InputController((action) => this.handleInput(action));
    this.input.attach(this.container);

    // Apply initial settings & size
    this.applySettings(this.settings);
    this.handleResize();

    // Populate initial showcase track for live main-menu background
    this.worldPool.syncWindow(0, this.world, 0);
    this.playerRig.root.position.set(0, 0, 0);

    // Pre-warm GPU shaders once (skip on software WebGL per skill directive)
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Lifecycle & WebGL context resilience listeners
    window.addEventListener('pointerdown', this.activateAudio, {passive:true});
    window.addEventListener('keydown', this.activateAudio);
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('blur', this.handleWindowBlur);
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.handleContextLost
    );
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored
    );

    this.emitHud();
    this.lastTickMs = performance.now();
    this.scheduleNextFrame();
  }

  private computeBaseFov(width: number, height: number): number {
    // Slightly wider vertical FOV in portrait mobile so all 3 lanes & side branches stay clearly framed
    const aspect = width / Math.max(1, height);
    if (aspect < 0.72) return 72;
    if (aspect < 1.0) return 66;
    return 60;
  }

  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    this.audio.configure(next.soundEnabled, next.soundVolume);
    this.audio.configureMusic(next.musicVolume);
    this.audio.configureMixer(next.masterVolume,next.ambienceVolume,next.echoVolume);
    this.input.setSensitivity(next.swipeSensitivity);
    this.input.configureMotion(next.motionEnabled,next.motionSensitivity,next.motionDeadZone);
    this.worldPool.setQuality(next.graphicsQuality);

    const dprCap = this.isSoftwareGl
      ? 1
      : next.graphicsQuality === GraphicsQuality.LOW
        ? 1
        : next.graphicsQuality === GraphicsQuality.MEDIUM
          ? 1.5
          : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));

    const shadowsOn =
      !this.isSoftwareGl && next.graphicsQuality === GraphicsQuality.HIGH;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.keyLight.castShadow = shadowsOn;
    // Safeguard diagnostic: direct rendering only, no postprocessing.
  }

  public refreshHighScores(scores: HighScoreData): void {
    this.highScores = { ...scores };
    this.emitHud();
  }

  public startNewRun(): void {
    this.input.calibrateMotion();
    this.audio.unlock();
    this.world.reset();
    this.worldPool.clearAll();
    this.physics.reset();
    this.temporal.reset();
    this.viewArms.reset();
    this.stability = 100;
    this.stabilityWarning = false;

    this.score = 0;
    this.maxDistanceReached = 0;
    this.coinsCollected = 0;
    this.surgeEnergy = 0;
    this.lastEnergyMilestone = 0;
    this.surgeFlash = 0;
    this.surgeFrom = this.surgeTo = null;
    this.surgeElapsed = 0;
    this.temporalLight.color.set('#a855f7');
    this.input.cancelPendingTap();
    this.deathCause = DeathCause.NONE;
    this.isNewHighScore = false;
    this.cameraShake = 0;
    this.cameraRoll = 0;
    this.rewindElapsed = 0;
    this.rewindFrom = null;
    this.rewindTo = null;

    this.echoRig.root.visible = false;
    this.anchorARig.root.visible = false;
    this.anchorBRig.root.visible = false;
    this.temporalLight.intensity = 0;
    this.echoLight.intensity = 0;

    // Clear active particles
    for (const p of this.particles) {
      p.active = false;
      p.mesh.visible = false;
    }

    this.playerRig.root.visible = true;
    this.playerRig.root.position.set(0, 0, 0);
    this.worldPool.syncWindow(0, this.world, this.elapsedTime);

    this.state = GameState.PLAYING;
    this.lastTickMs = performance.now();
    this.emitHud();
  }

  public pauseGame(): void {
    this.input.cancelPendingTap();
    if (this.state === GameState.PLAYING) {
      this.state = GameState.PAUSED;
      this.audio.suspend();
      this.emitHud();
    }
  }

  public resumeGame(): void {
    if (this.state === GameState.PAUSED) {
      this.input.calibrateMotion();
      this.audio.unlock();
      this.state = GameState.PLAYING;
      this.lastTickMs = performance.now();
      this.emitHud();
    }
  }

  public returnToMenu(): void {
    this.audio.stopAmbience();
    this.audio.setMusic(0,0,true);
    this.input.cancelPendingTap();
    this.state = GameState.MENU;
    this.menuCruiseZ = this.physics.z;
    this.echoRig.root.visible = false;
    this.anchorARig.root.visible = false;
    this.anchorBRig.root.visible = false;
    this.temporalLight.intensity = 0;
    this.echoLight.intensity = 0;
    this.emitHud();
  }

  public triggerAnchorAction(): void {
    if (this.state !== GameState.PLAYING) return;
    this.audio.unlock();

    const snap = this.physics.captureSnapshot();
    const res = this.temporal.triggerAnchor(snap);

    if (res.action === 'COOLDOWN') return;

    if (res.action === 'SET_A') {
      this.viewArms.pulse();
      this.audio.playAnchorSet();
      triggerHaptic(this.settings.hapticsEnabled, 25);
      this.spawnBurst(snap.x, snap.y + 1.1, snap.z, this.purplePartMat, 14, 6);
      this.syncAnchorBeacons();
      this.emitHud();
      return;
    }

    if (
      (res.action === 'REWIND_TO_A' || res.action === 'ROLL_AND_REWIND') &&
      res.destination
    ) {
      this.audio.playTemporalRewind();
      triggerHaptic(this.settings.hapticsEnabled, [30, 35, 50]);
      this.rewindFrom = snap;
      this.rewindTo = res.destination;
      this.rewindElapsed = 0;
      this.state = GameState.REWINDING;
      this.cameraShake = 0.35;
      this.spawnBurst(snap.x, snap.y + 1.1, snap.z, this.purplePartMat, 22, 9);
      this.syncAnchorBeacons();
      this.emitHud();
    }
  }

  private triggerSurge(): void {
    if (this.state !== GameState.PLAYING || this.surgeEnergy < WORLD_CONSTANTS.SURGE_COST) return;
    const snap = this.physics.captureSnapshot();
    const target = this.world.getSegmentIndexAtZ(snap.z - WORLD_CONSTANTS.SURGE_DISTANCE);
    // Only land in a straight corridor with a clear approach; never teleport into a fork or gap.
    for (let i = target; i < target + 12; i++) {
      const seg = this.world.getSegment(i);
      if (seg.kind !== SegmentKind.STRAIGHT) continue;
      const corridor = seg.corridors[0];
      for (const lane of [snap.lane, 0, -1, 1] as const) {
        if (corridor.obstacles.some(o => o.lane === lane && o.localZ < 10) ||
            corridor.gaps.some(g => g.lanes.includes(lane) && g.localZStart < 10)) continue;
        const z = seg.zStart - 1;
        if (z > snap.z - WORLD_CONSTANTS.SURGE_DISTANCE) continue;
        this.surgeEnergy = 0;
    this.lastEnergyMilestone = 0;
        this.surgeFlash = 0;
        this.surgeFrom = snap;
        this.surgeTo = {...snap, z, x: lane * WORLD_CONSTANTS.LANE_WIDTH,
          lane, branchKey: 'MAIN', branchCenterX: 0, y: 0, vy: 0,
          isGrounded: true, isSliding: false, slideTimer: 0, stumbleTimer: 0, speed: snap.baseSpeed};
        this.surgeElapsed = 0;
        this.state = GameState.SURGING;
        this.audio.playSurge();
        triggerHaptic(this.settings.hapticsEnabled, [25, 25, 45]);
        this.emitHud();
        return;
      }
    }
  }

  private stepSurging(dt: number): void {
    this.audio.setMusic(1,1);
    if (!this.surgeFrom || !this.surgeTo) { this.state = GameState.PLAYING; return; }
    this.surgeElapsed += dt;
    const t = Math.min(1, this.surgeElapsed / 1.05);
    const p = Math.max(0, Math.min(1, (t - 0.18) / 0.65));
    const ease = p * p * (3 - 2 * p);
    const x = THREE.MathUtils.lerp(this.surgeFrom.x, this.surgeTo.x, ease);
    const z = THREE.MathUtils.lerp(this.surgeFrom.z, this.surgeTo.z, ease);
    const y = THREE.MathUtils.lerp(this.surgeFrom.y, 0, ease) + Math.sin(Math.PI * t) * 0.8;
    const pulse = Math.sin(Math.PI * t);
    this.playerRig.root.position.set(x,y,z);
    this.worldPool.syncWindow(z,this.world,this.elapsedTime);
    this.temporalLight.color.set('#22d3ee');
    this.temporalLight.position.set(x,y+2,z);
    this.temporalLight.intensity = (this.settings.reducedEffects ? 0 : 2) * pulse;
    this.camera.fov = this.computeBaseFov(this.container.clientWidth,this.container.clientHeight) + (this.settings.reducedEffects ? 0 : 12)*pulse;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(x,y+3.3,z+7.2-(this.settings.reducedEffects ? 0 : 2)*pulse);
    _camTarget.set(x,y+1.4,z-12);
    this.camera.lookAt(_camTarget);
    if (!this.settings.reducedEffects) this.spawnBurst(x,y+1,z,this.cyanPartMat,3,8);
    this.updateParticles(dt);
    this.surgeFlash = pulse;
    this.emitHud();
    if (t >= 1) {
        const snap = this.surgeFrom;
        this.physics.restoreSnapshot(this.surgeTo);
        this.stability = Math.min(100, this.stability + WORLD_CONSTANTS.STABILITY_SURGE_RESTORE);
        if (this.stability > 25) this.stabilityWarning = false;
        const z = this.physics.z;
        this.maxDistanceReached = Math.max(this.maxDistanceReached, -z);
        this.temporal.onSurge(snap, this.physics.captureSnapshot());
        this.worldPool.syncWindow(z, this.world, this.elapsedTime);
        this.playerRig.root.position.set(this.physics.x, 0, z);
        this.surgeFrom = this.surgeTo = null;
        this.surgeFlash = 1.5;
        this.temporalLight.color.set('#a855f7');
        this.temporalLight.intensity = 0;
        this.state = GameState.PLAYING;
        if (!this.settings.reducedEffects) this.spawnBurst(this.physics.x,1,z,this.cyanPartMat,24,8);
        this.emitHud();
    }
  }

  private handleInput(action: InputAction): void {
    if (action === InputAction.PAUSE) {
      if (this.state === GameState.PLAYING) this.pauseGame();
      else if (this.state === GameState.PAUSED) this.resumeGame();
      return;
    }

    if (this.state !== GameState.PLAYING) return;
    this.audio.unlock();

    switch (action) {
      case InputAction.LEFT:
        if (this.physics.requestLaneShift(-1, this.world)) {
          this.audio.playSwipe();
        }
        break;
      case InputAction.RIGHT:
        if (this.physics.requestLaneShift(1, this.world)) {
          this.audio.playSwipe();
        }
        break;
      case InputAction.JUMP:
        if (this.physics.requestJump()) {
          this.audio.playJump();
        }
        break;
      case InputAction.SLIDE:
        if (this.physics.requestSlide()) {
          this.audio.playSlide();
        }
        break;
      case InputAction.SURGE:
        this.triggerSurge();
        break;
      case InputAction.ANCHOR:
        this.triggerAnchorAction();
        break;
    }
  }

  private syncAnchorBeacons(): void {
    if (this.temporal.anchorA) {
      const s = this.temporal.anchorA.snapshot;
      this.anchorARig.root.position.set(s.x, 0, s.z);
      this.anchorARig.root.visible = true;
    } else {
      this.anchorARig.root.visible = false;
    }

    if (this.temporal.anchorB) {
      const s = this.temporal.anchorB.snapshot;
      this.anchorBRig.root.position.set(s.x, 0, s.z);
      this.anchorBRig.root.visible = true;
    } else {
      this.anchorBRig.root.visible = false;
    }
  }

  private endRun(cause: DeathCause): void {
    this.state = GameState.GAME_OVER;
    this.deathCause = cause;
    this.cameraShake = 0.55;

    const isParadox = cause === DeathCause.TEMPORAL_PARADOX;
    this.audio.setMusic(0,0);
    this.audio.playGameOver(isParadox);
    triggerHaptic(this.settings.hapticsEnabled, isParadox ? [60, 40, 90] : [80, 40, 60]);
    this.spawnBurst(
      this.physics.x,
      this.physics.y + 1.0,
      this.physics.z,
      isParadox ? this.redPartMat : this.amberPartMat,
      26,
      10
    );

    const dist = Math.max(0, Math.floor(this.maxDistanceReached));
    const finalScore = Math.floor(this.score);
    const saved = recordRunResult(finalScore, dist, this.temporal.rewindsUsed);
    this.highScores = saved.data;
    this.isNewHighScore = saved.isNewHighScore;
    this.onHighScoreUpdate(this.highScores);
    this.emitHud();
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    material: THREE.MeshBasicMaterial,
    count: number,
    speed: number
  ): void {
    const budget =
      this.settings.graphicsQuality === GraphicsQuality.LOW
        ? Math.ceil(count * 0.45)
        : count;
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < budget; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.mesh.material = material;
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(1);
      p.mesh.visible = true;
      const angle = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.2) * speed;
      const horiz = (0.35 + Math.random() * 0.65) * speed;
      p.vx = Math.cos(angle) * horiz;
      p.vy = elev + 2.5;
      p.vz = Math.sin(angle) * horiz;
      p.maxLife = 0.32 + Math.random() * 0.25;
      p.life = p.maxLife;
      spawned++;
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 14 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const ratio = p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.05, ratio));
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 5;
    }
  }

  private animateBeacons(dt: number): void {
    const rigs = [this.anchorARig, this.anchorBRig];
    for (const r of rigs) {
      if (!r.root.visible) continue;
      r.outerRing.rotation.y += dt * 2.1;
      r.outerRing.rotation.x += dt * 0.9;
      r.innerRing.rotation.y -= dt * 3.0;
      r.crystal.rotation.y += dt * 1.8;
      r.crystal.position.y = 1.65 + Math.sin(this.elapsedTime * 3.5) * 0.14;
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    if(document.hidden){this.lastTickMs=now;this.scheduleNextFrame();return;}
    if((this.state===GameState.MENU||this.state===GameState.PAUSED||this.state===GameState.GAME_OVER)&&now-this.lastIdleDraw<1000/30){this.scheduleNextFrame();return;}
    this.lastIdleDraw=now;
    const rawDt = (now - this.lastTickMs) / 1000;
    this.lastTickMs = now;
    // Clamp delta to prevent tunneling after frame hitch or resume
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.state !== GameState.PAUSED) {
      this.elapsedTime += dt;
    }

    if (this.state === GameState.MENU) {
      this.stepMenuShowcase(dt);
    } else if (this.state === GameState.PLAYING) {
      this.stepPlaying(dt);
    } else if (this.state === GameState.SURGING) {
      this.stepSurging(dt);
    } else if (this.state === GameState.REWINDING) {
      this.stepRewinding(dt);
    } else if (this.state === GameState.GAME_OVER) {
      this.updateParticles(dt);
      this.animateBeacons(dt);
      this.updateCameraGameOver(dt);
    }

    const firstPerson = this.settings.perspective === 'FIRST' &&
      (this.state === GameState.PLAYING || this.state === GameState.SURGING || this.state === GameState.REWINDING || this.state === GameState.PAUSED);
    if (firstPerson) {
      const pos = this.playerRig.root.position;
      const eye = this.physics.isSliding ? .75 : 1.65;
      this.camera.position.set(pos.x, pos.y + eye, pos.z - .18);
      this.camera.lookAt(pos.x, pos.y + eye - .12, pos.z - 20);
      const fov=this.computeBaseFov(this.container.clientWidth,this.container.clientHeight);
      if(this.camera.fov!==fov){this.camera.fov=fov;this.camera.updateProjectionMatrix();}
    }
    this.viewArms.root.visible = firstPerson && this.settings.showViewArms;
    if(firstPerson && this.settings.showViewArms) this.viewArms.update(dt,this.state,this.settings.reducedEffects,this.camera.aspect,this.camera.fov,this.stability,this.surgeEnergy,this.physics.isSliding,this.physics.isGrounded);
    const playerVisible = this.playerRig.root.visible;
    if (firstPerson) this.playerRig.root.visible = false;
    this.renderer.render(this.scene, this.camera);
    this.playerRig.root.visible = playerVisible;
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if(document.hidden){this.frameId=window.setTimeout(this.tick,250);return;}
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private activateAudio = ():void => { if(this.state===GameState.MENU)this.audio.unlock(); };

  private stepMenuShowcase(dt: number): void {
    this.audio.setMusic(0,0,true);
    this.menuCruiseZ -= 11 * dt;
    this.worldPool.syncWindow(this.menuCruiseZ, this.world, this.elapsedTime);

    this.playerRig.root.visible = true;
    const laneSway = Math.sin(this.elapsedTime * 0.65) * 1.6;
    this.playerRig.root.position.set(laneSway, 0, this.menuCruiseZ - 7);
    animateRunnerRig(
      this.playerRig,
      this.elapsedTime * 8.5,
      true,
      false,
      0,
      0,
      false,
      this.elapsedTime
    );

    this.camera.position.set(
      laneSway * 0.6 + Math.sin(this.elapsedTime * 0.4) * 1.4,
      4.4,
      this.menuCruiseZ + 2.2
    );
    _camTarget.set(laneSway * 0.3, 1.8, this.menuCruiseZ - 20);
    this.camera.lookAt(_camTarget);

    this.keyLight.position.set(12, 24, this.menuCruiseZ + 8);
    this.keyLight.target.position.set(0, 0, this.menuCruiseZ - 14);
  }

  private stability = 100;
  private stabilityWarning = false;
  private stabilityDuration(): number {
    return Math.max(WORLD_CONSTANTS.STABILITY_MIN_DURATION, WORLD_CONSTANTS.STABILITY_DURATION - this.maxDistanceReached / 100);
  }
  private echoWarningCooldown = 0;
  private stepPlaying(dt: number): void {
    this.stability = Math.max(0, this.stability - dt * 100 / this.stabilityDuration());
    if (this.stability <= 25 && !this.stabilityWarning) {
      this.stabilityWarning = true;
      this.audio.playAnchorSet();
      triggerHaptic(this.settings.hapticsEnabled, 35);
    }
    if (this.stability <= 0) { this.endRun(DeathCause.TEMPORAL_COLLAPSE); return; }
    this.audio.setAmbience(Math.floor(this.world.getSegmentIndexAtZ(this.physics.z)/8)%3);
    this.physics.setAnalogTarget(this.input.motionTarget());
    const warningEcho=this.temporal.echo;
    const warningDistance=Math.abs(warningEcho.distanceDelta);
    const warningThreat=this.settings.perspective==='FIRST' && warningEcho.active && warningEcho.sameBranch ? Math.max(0,1-warningDistance/24):0;
    this.echoWarningCooldown=Math.max(0,this.echoWarningCooldown-dt);
    if(warningThreat>0 && this.echoWarningCooldown===0){
      this.audio.playEchoWarning(warningThreat);
      if(warningDistance<=5)triggerHaptic(this.settings.hapticsEnabled,25);
      this.echoWarningCooldown=2.4-warningThreat*1.7;
    }
    if(warningThreat===0)this.echoWarningCooldown=0;
    this.audio.setMusic(.8,warningEcho.active&&warningEcho.sameBranch?Math.max(0,1-warningDistance/24):0);
    this.surgeFlash = Math.max(0, this.surgeFlash - dt);
    const events = this.physics.step(dt, this.world);

    if (events.jumped) {
      this.audio.playJump();
    }

    if (events.stumbled) {
      this.audio.playStumble();
      triggerHaptic(this.settings.hapticsEnabled, 45);
      this.cameraShake = 0.28;
      this.spawnBurst(
        this.physics.x,
        this.physics.y + 0.6,
        this.physics.z,
        this.amberPartMat,
        14,
        7
      );
    }

    if (events.coinsCollected.length > 0) {
      for (const c of events.coinsCollected) {
        this.coinsCollected += 1;
        this.surgeEnergy = Math.min(WORLD_CONSTANTS.SURGE_COST, this.surgeEnergy + 1);
        this.score += WORLD_CONSTANTS.COIN_SCORE;
        if ([25,50,75].includes(this.surgeEnergy) && this.surgeEnergy !== this.lastEnergyMilestone) {
          this.lastEnergyMilestone = this.surgeEnergy;
          this.audio.playAnchorSet();
          this.spawnBurst(c.x,c.y,c.z,this.cyanPartMat,18,6);
        }
        this.worldPool.hideCollectedCoin(c.id);
        this.spawnBurst(c.x, c.y, c.z, this.goldPartMat, 9, 5.5);
      }
      this.audio.playCoin();
      triggerHaptic(this.settings.hapticsEnabled, 12);
    }

    // Distance score only rewards net new distance past previous high watermark
    // (prevents farming infinite distance points by rewinding repeatedly!)
    const currentDist = Math.max(0, -this.physics.z);
    if (currentDist > this.maxDistanceReached) {
      const gained = currentDist - this.maxDistanceReached;
      this.maxDistanceReached = currentDist;
      this.score += gained * WORLD_CONSTANTS.DISTANCE_SCORE_PER_METER;
    }

    if (events.deathCause !== DeathCause.NONE) {
      this.endRun(events.deathCause);
      return;
    }

    // Record live movement snapshot & advance The Echo
    const snap = this.physics.captureSnapshot();
    this.temporal.recordFrame(dt, snap);
    const paradoxHit = this.temporal.updateEcho(dt, snap);

    if (paradoxHit) {
      this.endRun(DeathCause.TEMPORAL_PARADOX);
      return;
    }

    // Update 3D player & Echo models
    this.playerRig.root.position.set(this.physics.x, this.physics.y, this.physics.z);
    animateRunnerRig(
      this.playerRig,
      this.physics.runCycle,
      this.physics.isGrounded,
      this.physics.isSliding,
      this.physics.stumbleTimer,
      this.physics.y,
      false,
      this.elapsedTime
    );

    if (this.temporal.echo.active) {
      const e = this.temporal.echo;
      this.echoRig.root.visible = true;
      this.echoRig.root.position.set(e.x, e.y, e.z);
      animateRunnerRig(
        this.echoRig,
        e.runCycle,
        e.isGrounded,
        e.isSliding,
        0,
        e.y,
        true,
        this.elapsedTime
      );
      this.echoLight.position.set(e.x, e.y + 1.4, e.z);
      this.echoLight.intensity = 2.6;

      this.echoTrailAccum += dt;
      if (this.echoTrailAccum >= 0.09) {
        this.echoTrailAccum = 0;
        this.spawnBurst(e.x, e.y + 0.9, e.z + 0.3, this.redPartMat, 2, 2.2);
      }
    } else {
      this.echoRig.root.visible = false;
      this.echoLight.intensity = 0;
    }

    // Sync pooled world around player & prune old far-behind segments
    this.worldPool.syncWindow(this.physics.z, this.world, this.elapsedTime);
    const protectedSeg = this.world.getSegmentIndexAtZ(
      this.temporal.getMinProtectedZ(this.physics.z)
    );
    this.world.pruneBehind(protectedSeg);

    this.temporalLight.intensity = THREE.MathUtils.damp(
      this.temporalLight.intensity,
      0,
      7,
      dt
    );

    this.updateParticles(dt);
    this.animateBeacons(dt);
    this.updateCameraPlaying(dt);

    // Emit HUD at ~20Hz so React never causes frame overhead
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private stepRewinding(dt: number): void {
    this.audio.setMusic(.15,.8);
    if (!this.rewindFrom || !this.rewindTo) {
      this.state = GameState.PLAYING;
      return;
    }

    this.rewindElapsed += dt;
    const t = Math.min(1, this.rewindElapsed / WORLD_CONSTANTS.REWIND_DURATION_SEC);
    // Smooth easeInOutCubic warp back to destination anchor
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    const curX = THREE.MathUtils.lerp(this.rewindFrom.x, this.rewindTo.x, ease);
    const curY = THREE.MathUtils.lerp(this.rewindFrom.y, this.rewindTo.y, ease) + Math.sin(t * Math.PI) * 1.1;
    const curZ = THREE.MathUtils.lerp(this.rewindFrom.z, this.rewindTo.z, ease);

    this.playerRig.root.position.set(curX, curY, curZ);
    this.worldPool.syncWindow(curZ, this.world, this.elapsedTime);

    // Dramatic purple temporal light + widened FOV warp
    this.temporalLight.position.set(curX, curY + 2.2, curZ + 2);
    this.temporalLight.intensity = (this.settings.reducedEffects ? 0 : 2) * Math.sin(t * Math.PI);

    const baseFov = this.computeBaseFov(
      this.container.clientWidth,
      this.container.clientHeight
    );
    this.camera.fov = baseFov + Math.sin(t * Math.PI) * (this.settings.reducedEffects ? 0 : 9);
    this.camera.updateProjectionMatrix();

    this.camera.position.set(curX, curY + 3.3, curZ + 7.2 + Math.sin(t * Math.PI) * (this.settings.reducedEffects ? 0 : 3.5));
    _camTarget.set(curX, curY + 1.4, curZ - 12);
    this.camera.lookAt(_camTarget);

    if (!this.settings.reducedEffects) this.spawnBurst(curX, curY + 1.0, curZ, this.purplePartMat, 2, 5);
    this.updateParticles(dt);
    this.animateBeacons(dt);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.03) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    if (t >= 1) {
      this.physics.restoreSnapshot(this.rewindTo);
      this.stability = 100;
      this.stabilityWarning = false;
      this.playerRig.root.position.set(this.physics.x, this.physics.y, this.physics.z);
      this.rewindFrom = null;
      this.rewindTo = null;
      this.state = GameState.PLAYING;
      this.camera.fov = baseFov;
      this.camera.updateProjectionMatrix();
      this.emitHud();
    }
  }

  private updateCameraPlaying(dt: number): void {
    const baseFov = this.computeBaseFov(
      this.container.clientWidth,
      this.container.clientHeight
    );
    const speedRatio =
      (this.physics.speed - WORLD_CONSTANTS.PLAYER_START_SPEED) /
      (WORLD_CONSTANTS.PLAYER_MAX_SPEED - WORLD_CONSTANTS.PLAYER_START_SPEED);
    const targetFov = baseFov + Math.max(0, speedRatio) * (this.settings.reducedEffects ? 0 : 9);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();

    const desiredX = this.physics.x * 0.84 + this.physics.branchCenterX * 0.16;
    const desiredY = 3.65 + Math.max(0, this.physics.y) * 0.42;
    const desiredZ = this.physics.z + 6.8;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX, 10, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredY, 8, dt);
    this.camera.position.z = desiredZ;

    if (!this.settings.reducedEffects && this.cameraShake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake;
      this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 9, dt);
    }

    _camTarget.set(
      this.physics.x * 0.7 + this.physics.branchCenterX * 0.3,
      0.35 + Math.max(0, this.physics.y) * 0.25,
      this.physics.z - 14
    );
    this.camera.lookAt(_camTarget);

    // Subtle dynamic banking into lane shifts
    const targetRoll = (this.camera.position.x - this.physics.x) * 0.032;
    this.cameraRoll = THREE.MathUtils.damp(this.cameraRoll, targetRoll, 9, dt);
    if (!this.settings.reducedEffects) this.camera.rotation.z += this.cameraRoll;

    // Move shadow-casting directional key light with player for crisp shadows everywhere
    this.keyLight.position.set(this.physics.x + 12, 24, this.physics.z + 10);
    this.keyLight.target.position.set(this.physics.x, 0, this.physics.z - 14);
  }

  private updateCameraGameOver(dt: number): void {
    const desiredX = this.physics.x + Math.sin(this.elapsedTime * 0.8) * 2.5;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX, 3, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 5.2, 3, dt);
    this.camera.position.z = THREE.MathUtils.damp(
      this.camera.position.z,
      this.physics.z + 10.5,
      3,
      dt
    );
    _camTarget.set(this.physics.x, Math.max(0, this.physics.y) + 1.0, this.physics.z);
    this.camera.lookAt(_camTarget);
  }

  private emitHud(): void {
    const segIdx = this.world.getSegmentIndexAtZ(this.physics.z);
    const curSeg = this.world.getSegment(segIdx);
    const nextSeg = this.world.getSegment(segIdx + 1);
    const approachingFork =
      curSeg.kind === SegmentKind.FORK || nextSeg.kind === SegmentKind.FORK;

    const e = this.temporal.echo;
    const absEchoDist = Math.abs(e.distanceDelta);
    const threatLevel =
      e.active && e.sameBranch
        ? Math.max(0, Math.min(1, 1 - absEchoDist / 24))
        : 0;

    this.onHudUpdate({
      state: this.state,
      score: Math.floor(this.score),
      highScore: Math.max(this.highScores.bestScore, Math.floor(this.score)),
      distance: Math.max(0, Math.floor(-this.physics.z)),
      speedKmh: Math.round(this.physics.speed * 3.6),
      coinsCollected: this.coinsCollected,
      stability: this.stability,
      stabilitySeconds: Math.ceil(this.stability * this.stabilityDuration() / 100),
      anchorBlocked: this.temporal.isAnchorBlocked(this.physics.z),
      surgeEnergy: this.surgeEnergy,
      surgeFlash: this.surgeFlash,
      rewindsUsed: this.temporal.rewindsUsed,
      isStumbling: this.physics.stumbleTimer > 0,
      stumbleRemaining: this.physics.stumbleTimer,
      approachingFork,
      currentBranch: this.physics.branchKey,
      anchorA: this.temporal.anchorA
        ? {
            distance: this.temporal.anchorA.distanceMeters,
            branch: this.temporal.anchorA.snapshot.branchKey,
          }
        : null,
      anchorB: this.temporal.anchorB
        ? {
            distance: this.temporal.anchorB.distanceMeters,
            branch: this.temporal.anchorB.snapshot.branchKey,
          }
        : null,
      anchorCooldown: this.temporal.getNormalizedCooldown(),
      anchorActionLabel: this.temporal.getActionLabel(),
      echo: {
        active: e.active,
        distanceMeters: Math.round(e.distanceDelta),
        sameBranch: e.sameBranch,
        branch: e.branchKey,
        threatLevel,
      },
      deathCause: this.deathCause,
      isNewHighScore: this.isNewHighScore,
      rewindProgress:
        this.state === GameState.REWINDING
          ? Math.min(1, this.rewindElapsed / WORLD_CONSTANTS.REWIND_DURATION_SEC)
          : 0,
    });
  }

  private handleResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.fov = this.computeBaseFov(w, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  private handleVisibilityChange = (): void => {
    if(document.hidden){
      if(this.state===GameState.PLAYING)this.pauseGame();
      else this.audio.suspend();
    }else{
      this.lastTickMs=performance.now();
      if(this.state===GameState.SURGING||this.state===GameState.REWINDING)this.audio.unlock();
    }
  };

  private handleWindowBlur = (): void => {
    if (this.state === GameState.PLAYING) {
      this.pauseGame();
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    if (this.state === GameState.PLAYING) {
      this.pauseGame();
    }
  };

  private handleContextRestored = (): void => {
    this.handleResize();
    this.lastTickMs = performance.now();
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('pointerdown', this.activateAudio);
    window.removeEventListener('keydown', this.activateAudio);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.handleContextLost
    );
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored
    );

    this.input.detach();
    this.audio.dispose();
    this.viewArms.dispose();
    this.worldPool.dispose();
    this.mats.dispose();
    this.envTexture.dispose();
    this.particleGeo.dispose();
    this.cyanPartMat.dispose();
    this.goldPartMat.dispose();
    this.purplePartMat.dispose();
    this.amberPartMat.dispose();
    this.redPartMat.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
