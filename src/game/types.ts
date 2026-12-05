export enum GameState {
  MENU = 'MENU',
  PLAYING = 'PLAYING',
  SURGING = 'SURGING',
  REWINDING = 'REWINDING',
  PAUSED = 'PAUSED',
  GAME_OVER = 'GAME_OVER',
}

export enum DeathCause {
  NONE = 'NONE',
  TEMPORAL_COLLAPSE = 'TEMPORAL_COLLAPSE',
  TEMPORAL_PARADOX = 'TEMPORAL_PARADOX',
  MAJOR_HAZARD = 'MAJOR_HAZARD',
  FALL = 'FALL',
}

export enum GraphicsQuality {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
}

export enum SwipeSensitivity {
  LOW = 'LOW',
  NORMAL = 'NORMAL',
  HIGH = 'HIGH',
}

export enum InputAction {
  LEFT = 'LEFT',
  RIGHT = 'RIGHT',
  JUMP = 'JUMP',
  SLIDE = 'SLIDE',
  SURGE = 'SURGE',
  ANCHOR = 'ANCHOR',
  PAUSE = 'PAUSE',
}

export type BranchKey = 'MAIN' | 'LEFT' | 'RIGHT';

export enum SegmentKind {
  STRAIGHT = 'STRAIGHT',
  FORK = 'FORK',
  BRANCH = 'BRANCH',
  MERGE = 'MERGE',
}

export enum ObstacleKind {
  STUMBLE_BARRIER = 'STUMBLE_BARRIER', // Minor obstacle: jumpable or avoid, hitting causes stumble speed drop
  OVERHEAD_GATE = 'OVERHEAD_GATE',     // Slide underneath or avoid, hitting standing is fatal
  MAJOR_HAZARD = 'MAJOR_HAZARD',       // Full-height crimson security bulkhead: instant fatal
}

export interface ObstacleData {
  id: string;
  kind: ObstacleKind;
  lane: -1 | 0 | 1;
  localZ: number; // Offset within segment [0..SEGMENT_LENGTH] (travel is toward -Z)
}

export interface GapData {
  id: string;
  lanes: Array<-1 | 0 | 1>; // Which lanes have missing floor
  localZStart: number;      // Start offset within segment
  length: number;           // Length of the gap along Z
}

export interface CollectibleData {
  id: string;
  lane: -1 | 0 | 1;
  localZ: number;
  yOffset: number; // 1.0 standing, 2.3 jump arc
}

export interface CorridorData {
  branchKey: BranchKey;
  centerX: number;
  obstacles: ObstacleData[];
  gaps: GapData[];
  collectibles: CollectibleData[];
}

export interface WorldSegmentData {
  index: number;          // 0, 1, 2, ... increasing with distance traveled
  zStart: number;         // World Z where player enters segment (e.g. -index * SEGMENT_LENGTH)
  zEnd: number;           // World Z where player exits segment (zStart - SEGMENT_LENGTH)
  kind: SegmentKind;
  corridors: CorridorData[];
}

export interface PlayerSnapshot {
  time: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  lane: -1 | 0 | 1;
  branchKey: BranchKey;
  branchCenterX: number;
  speed: number;
  baseSpeed: number;
  isGrounded: boolean;
  isSliding: boolean;
  slideTimer: number;
  stumbleTimer: number;
  runCycle: number;
}

export interface TemporalAnchor {
  id: number;
  label: 'A' | 'B';
  snapshot: PlayerSnapshot;
  distanceMeters: number;
  timelineIndex: number;
}

export interface EchoState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  lane: -1 | 0 | 1;
  branchKey: BranchKey;
  isSliding: boolean;
  isGrounded: boolean;
  runCycle: number;
  distanceDelta: number; // Positive = behind player, Negative = ahead of player
  sameBranch: boolean;
  graceTimer: number;
}

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  bloomIntensity: number;
  reducedEffects: boolean;
  perspective: 'FIRST' | 'THIRD';
  showViewArms: boolean;
  motionEnabled: boolean;
  motionSensitivity: number;
  motionDeadZone: number;
  storyEveryRun: boolean;
  masterVolume: number;
  ambienceVolume: number;
  echoVolume: number;
  musicVolume: number;
  soundEnabled: boolean;
  soundVolume: number; // 0..1
  hapticsEnabled: boolean;
  swipeSensitivity: SwipeSensitivity;
}

export interface HighScoreData {
  bestScore: number;
  bestDistance: number;
  totalRewinds: number;
  runsPlayed: number;
}

export interface HudSnapshot {
  state: GameState;
  score: number;
  highScore: number;
  distance: number;
  speedKmh: number;
  coinsCollected: number;
  stability: number;
  stabilitySeconds: number;
  anchorBlocked: boolean;
  surgeEnergy: number;
  surgeFlash: number;
  rewindsUsed: number;
  isStumbling: boolean;
  stumbleRemaining: number;
  approachingFork: boolean;
  currentBranch: BranchKey;
  anchorA: { distance: number; branch: BranchKey } | null;
  anchorB: { distance: number; branch: BranchKey } | null;
  anchorCooldown: number; // 0..1 normalized remaining cooldown
  anchorActionLabel: string;
  echo: {
    active: boolean;
    distanceMeters: number; // Signed: >0 means behind player, <0 means ahead
    sameBranch: boolean;
    branch: BranchKey;
    threatLevel: number; // 0..1 proximity danger
  };
  deathCause: DeathCause;
  isNewHighScore: boolean;
  rewindProgress: number; // 0..1 while rewinding
}

export const WORLD_CONSTANTS = {
  SEGMENT_LENGTH: 22,
  LANE_WIDTH: 2.6,
  TRACK_WIDTH: 8.4,
  BRANCH_HALF_SPREAD: 6.2, // Left branch at -6.2, Right branch at +6.2 (12.4m center-to-center)
  PLAYER_START_SPEED: 15,
  PLAYER_MAX_SPEED: 22.0,
  SPEED_RAMP_PER_SECOND: 0.065,
  GRAVITY: 38.0,
  JUMP_VELOCITY: 14.2,
  FAST_FALL_VELOCITY: -26.0,
  SLIDE_DURATION: 0.68,
  STUMBLE_DURATION: 2.1,
  STUMBLE_SPEED_FACTOR: 0.62,
  PLAYER_HEIGHT_STAND: 1.85,
  PLAYER_HEIGHT_SLIDE: 0.85,
  PLAYER_HALF_WIDTH: 0.42,
  ANCHOR_COOLDOWN_SEC: 1.6,
  REWIND_DURATION_SEC: 0.55,
  ECHO_GRACE_SEC: 1.0,
  TIMELINE_SAMPLE_RATE: 60,
  MAX_TIMELINE_FRAMES: 3600, // 60 seconds cap for memory efficiency
  STABILITY_DURATION: 90,
  STABILITY_MIN_DURATION: 45,
  STABILITY_SURGE_RESTORE: 15,
  MIN_REWIND_DISTANCE: 44,
  SURGE_COST: 75,
  SURGE_DISTANCE: 66,
  COIN_SCORE: 25,
  DISTANCE_SCORE_PER_METER: 2,
} as const;
