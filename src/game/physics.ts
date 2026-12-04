import { ProceduralWorld } from './procedural';
import {
  BranchKey,
  DeathCause,
  ObstacleKind,
  PlayerSnapshot,
  SegmentKind,
  WORLD_CONSTANTS,
} from './types';

export interface PhysicsStepEvents {
  jumped: boolean;
  slid: boolean;
  laneChanged: boolean;
  branchSelected: BranchKey | null;
  stumbled: boolean;
  coinsCollected: Array<{ id: string; x: number; y: number; z: number }>;
  deathCause: DeathCause;
}

export class PlayerPhysics {
  public x = 0;
  public y = 0;
  public z = 0;
  public vy = 0;
  public lane: -1 | 0 | 1 = 0;
  public branchKey: BranchKey = 'MAIN';
  public branchCenterX = 0;
  public speed: number = WORLD_CONSTANTS.PLAYER_START_SPEED;
  public baseSpeed: number = WORLD_CONSTANTS.PLAYER_START_SPEED;
  public isGrounded = true;
  public isSliding = false;
  public slideTimer = 0;
  public stumbleTimer = 0;
  public runCycle = 0;

  private analogTarget:number|null=null;
  public setAnalogTarget(value:number|null):void{
    if(value===null && this.analogTarget!==null)this.lane=Math.max(-1,Math.min(1,Math.round((this.x-this.branchCenterX)/WORLD_CONSTANTS.LANE_WIDTH))) as -1|0|1;
    this.analogTarget=value;
  }
  private jumpBufferTimer = 0;
  private pendingBranchChoice: BranchKey | null = null;
  private hitObstacleIds: Map<string, number> = new Map();
  private elapsedRunTime = 0;

  public reset(): void {
    this.analogTarget=null;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vy = 0;
    this.lane = 0;
    this.branchKey = 'MAIN';
    this.branchCenterX = 0;
    this.speed = WORLD_CONSTANTS.PLAYER_START_SPEED;
    this.baseSpeed = WORLD_CONSTANTS.PLAYER_START_SPEED;
    this.isGrounded = true;
    this.isSliding = false;
    this.slideTimer = 0;
    this.stumbleTimer = 0;
    this.runCycle = 0;
    this.jumpBufferTimer = 0;
    this.pendingBranchChoice = null;
    this.hitObstacleIds.clear();
    this.elapsedRunTime = 0;
  }

  public restoreSnapshot(snap: PlayerSnapshot): void {
    this.analogTarget=null;
    this.x = snap.x;
    this.y = snap.y;
    this.z = snap.z;
    this.vy = snap.vy;
    this.lane = snap.lane;
    this.branchKey = snap.branchKey;
    this.branchCenterX = snap.branchCenterX;
    this.speed = snap.speed;
    this.baseSpeed = snap.baseSpeed;
    this.isGrounded = snap.isGrounded;
    this.isSliding = snap.isSliding;
    this.slideTimer = snap.slideTimer;
    this.stumbleTimer = snap.stumbleTimer;
    this.runCycle = snap.runCycle;
    this.jumpBufferTimer = 0;
    this.pendingBranchChoice = null;
    this.hitObstacleIds.clear();
  }

  public captureSnapshot(): PlayerSnapshot {
    return {
      time: this.elapsedRunTime,
      x: this.x,
      y: this.y,
      z: this.z,
      vy: this.vy,
      lane: this.lane,
      branchKey: this.branchKey,
      branchCenterX: this.branchCenterX,
      speed: this.speed,
      baseSpeed: this.baseSpeed,
      isGrounded: this.isGrounded,
      isSliding: this.isSliding,
      slideTimer: this.slideTimer,
      stumbleTimer: this.stumbleTimer,
      runCycle: this.runCycle,
    };
  }

  public requestLaneShift(dir: -1 | 1, world: ProceduralWorld): boolean {
    const segIndex = world.getSegmentIndexAtZ(this.z);
    const seg = world.getSegment(segIndex);
    const nextSeg = world.getSegment(segIndex + 1);

    // Branch selection is separate from lane movement; commit only once.
    if (this.branchKey === 'MAIN' && (seg.kind === SegmentKind.FORK ||
        (nextSeg.kind === SegmentKind.FORK && seg.zStart - this.z > WORLD_CONSTANTS.SEGMENT_LENGTH * 0.65))) {
      this.pendingBranchChoice = dir < 0 ? 'LEFT' : 'RIGHT';
      // A junction selection consumes this gesture; it is not a lane change.
      return true;
    }

    this.analogTarget=null;
    const nextLane = Math.max(-1, Math.min(1, this.lane + dir)) as -1 | 0 | 1;
    if (nextLane !== this.lane) {
      this.lane = nextLane;
      return true;
    }
    return false;
  }

  public requestJump(): boolean {
    if (this.isGrounded) {
      this.vy = WORLD_CONSTANTS.JUMP_VELOCITY;
      this.isGrounded = false;
      this.isSliding = false;
      this.slideTimer = 0;
      this.jumpBufferTimer = 0;
      return true;
    }
    // Buffer jump slightly before touchdown
    this.jumpBufferTimer = 0.14;
    return false;
  }

  public requestSlide(): boolean {
    if (!this.isGrounded) {
      // Fast-fall slam into slide
      this.vy = Math.min(this.vy, WORLD_CONSTANTS.FAST_FALL_VELOCITY);
      this.isSliding = true;
      this.slideTimer = WORLD_CONSTANTS.SLIDE_DURATION;
      return true;
    }
    this.isSliding = true;
    this.slideTimer = WORLD_CONSTANTS.SLIDE_DURATION;
    return true;
  }

  public step(dt: number, world: ProceduralWorld): PhysicsStepEvents {
    const events: PhysicsStepEvents = {
      jumped: false,
      slid: false,
      laneChanged: false,
      branchSelected: null,
      stumbled: false,
      coinsCollected: [],
      deathCause: DeathCause.NONE,
    };

    this.elapsedRunTime += dt;

    // Expire old hit-obstacle cooldowns
    for (const [id, t] of this.hitObstacleIds.entries()) {
      if (t - dt <= 0) this.hitObstacleIds.delete(id);
      else this.hitObstacleIds.set(id, t - dt);
    }

    // Progressive speed ramp
    this.baseSpeed = Math.min(
      WORLD_CONSTANTS.PLAYER_MAX_SPEED,
      this.baseSpeed + (this.elapsedRunTime > 15 ? WORLD_CONSTANTS.SPEED_RAMP_PER_SECOND * dt : 0)
    );

    if (this.stumbleTimer > 0) {
      this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    }

    const targetSpeed =
      this.stumbleTimer > 0
        ? this.baseSpeed * WORLD_CONSTANTS.STUMBLE_SPEED_FACTOR
        : this.baseSpeed;
    this.speed += (targetSpeed - this.speed) * (1 - Math.exp(-9 * dt));

    // Advance forward (-Z)
    this.z -= this.speed * dt;
    this.runCycle += this.speed * dt * 0.75;

    // Resolve current segment & branch geometry
    const segIndex = world.getSegmentIndexAtZ(this.z);
    const seg = world.getSegment(segIndex);
    const localZ = seg.zStart - this.z; // [0..SEGMENT_LENGTH]
    const segT = Math.max(0, Math.min(1, localZ / WORLD_CONSTANTS.SEGMENT_LENGTH));

    const previousCenterX = this.branchCenterX;
    if(this.analogTarget!==null && this.branchKey==='MAIN' && seg.kind===SegmentKind.FORK && Math.abs(this.analogTarget)>.35){
      this.pendingBranchChoice=this.analogTarget<0?'LEFT':'RIGHT';
    }
    if (seg.kind === SegmentKind.FORK) {
      if (this.branchKey === 'MAIN') {
        if (this.pendingBranchChoice && segT >= 0.35) {
          this.branchKey = this.pendingBranchChoice;
          events.branchSelected = this.branchKey;
        } else if (segT > 0.35) {
          // Commit cleanly to side based on lane position
          this.branchKey = (this.analogTarget ?? this.lane) < 0 ? 'LEFT' : 'RIGHT';
          events.branchSelected = this.branchKey;
        }
      }
      const t = Math.max(0, Math.min(1, (segT - .35) / .65));
      const blend = t*t*(3-2*t);
      this.branchCenterX = world.getCorridorCenterX(this.branchKey) * blend;
    } else if (seg.kind === SegmentKind.BRANCH) {
      if (this.branchKey === 'MAIN') {
        this.branchKey = this.pendingBranchChoice ?? (this.x < 0 ? 'LEFT' : 'RIGHT');
      }
      this.pendingBranchChoice = null;
      const targetBranchX = world.getCorridorCenterX(this.branchKey);
      this.branchCenterX = targetBranchX;
    } else if (seg.kind === SegmentKind.MERGE) {
      this.pendingBranchChoice = null;
      const startX =
        this.branchKey === 'LEFT'
          ? -WORLD_CONSTANTS.BRANCH_HALF_SPREAD
          : this.branchKey === 'RIGHT'
            ? WORLD_CONSTANTS.BRANCH_HALF_SPREAD
            : 0;
      const blend = segT * segT * (3 - 2 * segT);
      this.branchCenterX = startX * (1 - blend);
    } else {
      this.branchKey = 'MAIN';
      this.branchCenterX = 0;
      if(world.getSegment(segIndex+1).kind !== SegmentKind.FORK) this.pendingBranchChoice = null;
    }

    // Carry the player with the corridor before applying independent steering.
    this.x += this.branchCenterX - previousCenterX;
    // Smooth lateral lane damping
    const targetX = this.branchCenterX + (this.analogTarget ?? this.lane) * WORLD_CONSTANTS.LANE_WIDTH;
    this.x += (targetX - this.x) * (1 - Math.exp(-(this.analogTarget===null?28:8) * dt));
    if(this.analogTarget!==null){
      this.x=Math.max(this.branchCenterX-WORLD_CONSTANTS.LANE_WIDTH,Math.min(this.branchCenterX+WORLD_CONSTANTS.LANE_WIDTH,this.x));
      this.lane=Math.max(-1,Math.min(1,Math.round((this.x-this.branchCenterX)/WORLD_CONSTANTS.LANE_WIDTH))) as -1|0|1;
    }

    // Slide timer
    if (this.isSliding) {
      this.slideTimer -= dt;
      if (this.slideTimer <= 0) {
        this.isSliding = false;
        this.slideTimer = 0;
      }
    }

    // Jump buffer countdown
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer -= dt;
    }

    // Determine active corridor for floor & collision queries
    const corridor =
      seg.corridors.find((c) => c.branchKey === this.branchKey) ?? seg.corridors[0];

    // Check if player is currently over a gap
    let overGap = false;
    if (corridor && corridor.gaps.length > 0) {
      const playerLocalX = this.x - corridor.centerX;
      for (const gap of corridor.gaps) {
        if (
          localZ >= gap.localZStart + 0.25 &&
          localZ <= gap.localZStart + gap.length - 0.25
        ) {
          for (const gLane of gap.lanes) {
            const laneCenter = gLane * WORLD_CONSTANTS.LANE_WIDTH;
            if (Math.abs(playerLocalX - laneCenter) < WORLD_CONSTANTS.LANE_WIDTH * (this.analogTarget===null?.44:.5)) {
              overGap = true;
              break;
            }
          }
        }
        if (overGap) break;
      }
    }

    // Vertical physics
    if (!this.isGrounded || overGap) {
      if (overGap && this.isGrounded && this.y <= 0.02) {
        this.isGrounded = false;
      }
      this.vy -= WORLD_CONSTANTS.GRAVITY * dt;
      this.y += this.vy * dt;

      if (!overGap && this.y <= 0 && this.vy <= 0 && this.y > -0.75) {
        this.y = 0;
        this.vy = 0;
        this.isGrounded = true;
        if (this.jumpBufferTimer > 0) {
          this.vy = WORLD_CONSTANTS.JUMP_VELOCITY;
          this.isGrounded = false;
          this.isSliding = false;
          this.slideTimer = 0;
          this.jumpBufferTimer = 0;
          events.jumped = true;
        }
      }
    } else {
      this.y = 0;
      this.vy = 0;
    }

    // Check fatal fall
    if (this.y < -2.4) {
      events.deathCause = DeathCause.FALL;
      return events;
    }

    // Collide against obstacles & collectibles in current (and adjacent if near border) segment
    const segmentsToCheck = [seg];
    if (localZ > WORLD_CONSTANTS.SEGMENT_LENGTH - 2.2) {
      segmentsToCheck.push(world.getSegment(segIndex + 1));
    }

    const playerHeight = this.isSliding
      ? WORLD_CONSTANTS.PLAYER_HEIGHT_SLIDE
      : WORLD_CONSTANTS.PLAYER_HEIGHT_STAND;
    const pMinY = this.y;
    const pMaxY = this.y + playerHeight;

    for (const checkSeg of segmentsToCheck) {
      const checkCorridor =
        checkSeg.corridors.find((c) => c.branchKey === this.branchKey) ??
        (checkSeg.corridors.length === 1 ? checkSeg.corridors[0] : undefined);
      if (!checkCorridor) continue;

      // 1. Collectibles
      for (const coin of checkCorridor.collectibles) {
        if (world.isCoinCollected(coin.id)) continue;
        const coinX = checkCorridor.centerX + coin.lane * WORLD_CONSTANTS.LANE_WIDTH;
        const coinZ = checkSeg.zStart - coin.localZ;
        const coinY = coin.yOffset;

        if (
          Math.abs(this.x - coinX) < 1.1 &&
          Math.abs(this.z - coinZ) < 1.25 &&
          pMaxY >= coinY - 0.65 &&
          pMinY <= coinY + 0.65
        ) {
          if (world.markCoinCollected(coin.id)) {
            events.coinsCollected.push({ id: coin.id, x: coinX, y: coinY, z: coinZ });
          }
        }
      }

      // 2. Obstacles & Hazards
      for (const obs of checkCorridor.obstacles) {
        if (this.hitObstacleIds.has(obs.id)) continue;

        const obsX = checkCorridor.centerX + obs.lane * WORLD_CONSTANTS.LANE_WIDTH;
        const obsZ = checkSeg.zStart - obs.localZ;

        const dx = Math.abs(this.x - obsX);
        const dz = Math.abs(this.z - obsZ);

        if (dx > (this.analogTarget===null?.96:WORLD_CONSTANTS.LANE_WIDTH*.5+.15) || dz > 0.78) continue;

        if (obs.kind === ObstacleKind.STUMBLE_BARRIER) {
          // Height 0.85m — jumpable! Hitting causes a stumble speed drop
          if (pMinY < 0.72) {
            this.hitObstacleIds.set(obs.id, 0.9);
            this.stumbleTimer = WORLD_CONSTANTS.STUMBLE_DURATION;
            this.speed = this.baseSpeed * WORLD_CONSTANTS.STUMBLE_SPEED_FACTOR;
            events.stumbled = true;
          }
        } else if (obs.kind === ObstacleKind.OVERHEAD_GATE) {
          // Clearance 1.15m underneath — slide under!
          if (pMaxY > 1.16 && pMinY < 2.65) {
            events.deathCause = DeathCause.MAJOR_HAZARD;
            return events;
          }
        } else if (obs.kind === ObstacleKind.MAJOR_HAZARD) {
          // Full-height bulkhead (2.6m)
          if (pMinY < 2.45) {
            events.deathCause = DeathCause.MAJOR_HAZARD;
            return events;
          }
        }
      }
    }

    return events;
  }
}
