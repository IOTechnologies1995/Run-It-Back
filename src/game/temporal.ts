import {
  EchoState,
  PlayerSnapshot,
  TemporalAnchor,
  WORLD_CONSTANTS,
} from './types';

export interface AnchorTriggerResult {
  action: 'COOLDOWN' | 'SET_A' | 'REWIND_TO_A' | 'ROLL_AND_REWIND';
  destination?: PlayerSnapshot;
}

/**
 * Rolling Two-Anchor Temporal System & Recorded-Movement Echo Controller.
 *
 * - First activation establishes Point A.
 * - Second activation establishes Point B and triggers a temporal jump back to Point A,
 *   spawning The Echo to replay the player's recorded movements.
 * - Subsequent activations replace the oldest anchor and rewind the player to the
 *   preceding anchor (rolling two-anchor system), updating the single active Echo.
 */
export class TemporalSystem {
  public anchorA: TemporalAnchor | null = null;
  public anchorB: TemporalAnchor | null = null;
  public rewindsUsed = 0;
  public cooldownTimer = 0;

  // Bounded live recording buffer (ring-trimmed to cap memory)
  private liveTimeline: PlayerSnapshot[] = [];
  private sampleAccumulator = 0;
  private nextAnchorId = 1;

  // Echo playback state (limited to 1 active Echo)
  public echo: EchoState = {
    active: false,
    x: 0,
    y: 0,
    z: 0,
    lane: 0,
    branchKey: 'MAIN',
    isSliding: false,
    isGrounded: true,
    runCycle: 0,
    distanceDelta: 0,
    sameBranch: true,
    graceTimer: 0,
  };

  private echoClip: PlayerSnapshot[] = [];
  private echoClipCursor = 0;
  private echoFollowLive = false;
  private echoLiveLagFrames = 48; // ~0.8s behind live player once past recorded clip

  public reset(): void {
    this.anchorA = null;
    this.anchorB = null;
    this.rewindsUsed = 0;
    this.cooldownTimer = 0;
    this.liveTimeline = [];
    this.sampleAccumulator = 0;
    this.nextAnchorId = 1;
    this.echoClip = [];
    this.echoClipCursor = 0;
    this.echoFollowLive = false;
    this.echo = {
      active: false,
      x: 0,
      y: 0,
      z: 0,
      lane: 0,
      branchKey: 'MAIN',
      isSliding: false,
      isGrounded: true,
      runCycle: 0,
      distanceDelta: 0,
      sameBranch: true,
      graceTimer: 0,
    };
  }

  public recordFrame(dt: number, snapshot: PlayerSnapshot): void {
    if (this.cooldownTimer > 0) {
      this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
    }

    const sampleInterval = 1 / WORLD_CONSTANTS.TIMELINE_SAMPLE_RATE;
    this.sampleAccumulator += dt;

    if (this.liveTimeline.length === 0 || this.sampleAccumulator >= sampleInterval) {
      this.sampleAccumulator = Math.min(this.sampleAccumulator - sampleInterval, sampleInterval);
      if (this.sampleAccumulator < 0) this.sampleAccumulator = 0;

      this.liveTimeline.push({ ...snapshot });

      // Bound memory strictly to MAX_TIMELINE_FRAMES
      if (this.liveTimeline.length > WORLD_CONSTANTS.MAX_TIMELINE_FRAMES) {
        const dropCount = this.liveTimeline.length - WORLD_CONSTANTS.MAX_TIMELINE_FRAMES;
        this.liveTimeline.splice(0, dropCount);
        if(this.echoFollowLive)this.echoClipCursor=Math.max(0,this.echoClipCursor-dropCount);
        if (this.anchorA) {
          this.anchorA.timelineIndex = Math.max(0, this.anchorA.timelineIndex - dropCount);
        }
        if (this.anchorB) {
          this.anchorB.timelineIndex = Math.max(0, this.anchorB.timelineIndex - dropCount);
        }
      }
    }
  }

  public triggerAnchor(currentSnapshot: PlayerSnapshot): AnchorTriggerResult {
    if (this.cooldownTimer > 0) {
      return { action: 'COOLDOWN' };
    }

    const targetAnchor = this.anchorB ?? this.anchorA;
    if (targetAnchor && targetAnchor.snapshot.z - currentSnapshot.z < WORLD_CONSTANTS.MIN_REWIND_DISTANCE) {
      return { action: 'COOLDOWN' };
    }
    // Ensure the exact current moment is pushed into timeline
    this.liveTimeline.push({ ...currentSnapshot });
    const currentIdx = this.liveTimeline.length - 1;
    const distanceMeters = Math.max(0, Math.round(-currentSnapshot.z));

    // Case 1: Establish Point A
    if (!this.anchorA) {
      this.anchorA = {
        id: this.nextAnchorId++,
        label: 'A',
        snapshot: { ...currentSnapshot },
        distanceMeters,
        timelineIndex: currentIdx,
      };
      this.cooldownTimer = 0.45;
      return { action: 'SET_A' };
    }

    // Case 2: Establish Point B -> Trigger temporal jump back to Point A
    if (!this.anchorB) {
      this.anchorB = {
        id: this.nextAnchorId++,
        label: 'B',
        snapshot: { ...currentSnapshot },
        distanceMeters,
        timelineIndex: currentIdx,
      };

      const destination = { ...this.anchorA.snapshot };
      this.spawnEchoForSegment(this.anchorA.timelineIndex, currentIdx, destination);
      this.rewindsUsed += 1;
      this.cooldownTimer = WORLD_CONSTANTS.ANCHOR_COOLDOWN_SEC;

      // Start fresh live timeline continuation from destination after rewind
      this.liveTimeline = [{ ...destination }];
      this.anchorA.timelineIndex = 0;
      this.anchorB.timelineIndex = 0;

      return { action: 'REWIND_TO_A', destination };
    }

    // Case 3: Rolling Two-Anchor System
    // Establishing another anchor replaces the oldest anchor (anchorA)
    // and rewinds the player to the preceding anchor (anchorB).
    const preceding = this.anchorB;
    const newAnchor: TemporalAnchor = {
      id: this.nextAnchorId++,
      label: 'B',
      snapshot: { ...currentSnapshot },
      distanceMeters,
      timelineIndex: currentIdx,
    };

    // Promote preceding anchor B into the primary destination slot (A),
    // replacing the oldest anchor.
    this.anchorA = {
      ...preceding,
      label: 'A',
    };
    this.anchorB = newAnchor;

    const destination = { ...this.anchorA.snapshot };
    // Locate frame closest to destination Z in liveTimeline if player passed it,
    // otherwise synthesize clean lead-in behind destination so Echo pursues fairly.
    let bestStartIdx = 0;
    let bestDz = Infinity;
    for (let i = 0; i <= currentIdx; i++) {
      const dz = Math.abs(this.liveTimeline[i].z - destination.z);
      if (dz < bestDz) {
        bestDz = dz;
        bestStartIdx = i;
      }
    }
    if (bestDz > 8) {
      // Player rolled anchor before reaching preceding anchor B; spawn Echo behind B
      this.spawnEchoForSegment(currentIdx, currentIdx, destination, true);
    } else {
      this.spawnEchoForSegment(bestStartIdx, currentIdx, destination, false);
    }
    this.rewindsUsed += 1;
    this.cooldownTimer = WORLD_CONSTANTS.ANCHOR_COOLDOWN_SEC;

    // Reset live recording stream from the destination anchor to cap memory
    this.liveTimeline = [{ ...destination }];
    this.anchorA.timelineIndex = 0;
    this.anchorB.timelineIndex = 0;

    return { action: 'ROLL_AND_REWIND', destination };
  }

  private spawnEchoForSegment(
    startIndex: number,
    endIndex: number,
    destination: PlayerSnapshot,
    forceDestinationLeadIn = false
  ): void {
    // Include up to 52 frames (~0.87s) of pre-anchor lead-in so The Echo emerges
    // right behind the destination anchor and sprints through it replaying the player's path.
    const leadInFrames = 52;
    const sliceStart = Math.max(0, startIndex - leadInFrames);
    const sliceEnd = Math.max(sliceStart + 1, endIndex + 1);
    const rawClip = forceDestinationLeadIn
      ? [{ ...destination }]
      : this.liveTimeline.slice(sliceStart, sliceEnd);

    // If little lead-in exists before destination, synthesize a clean 14-meter lead-in
    // behind destination so Echo never spawns directly on top of the player.
    const synthLeadIn: PlayerSnapshot[] = [];
    const actualLead = forceDestinationLeadIn ? 0 : startIndex - sliceStart;
    if (actualLead < 36) {
      const missingFrames = 44 - actualLead;
      const dtStep = 1 / WORLD_CONSTANTS.TIMELINE_SAMPLE_RATE;
      const baseSnap = rawClip[0] ?? destination;
      for (let i = missingFrames; i > 0; i--) {
        const dz = baseSnap.speed * dtStep * i;
        synthLeadIn.push({
          ...baseSnap,
          z: baseSnap.z + dz,
          y: 0,
          vy: 0,
          isGrounded: true,
          isSliding: false,
          runCycle: baseSnap.runCycle - dz * 0.48,
        });
      }
    }

    this.echoClip = [...synthLeadIn, ...rawClip];
    this.echoClipCursor = 0;
    this.echoFollowLive = false;

    const first = this.echoClip[0] ?? destination;
    this.echo = {
      active: true,
      x: first.x,
      y: first.y,
      z: first.z,
      lane: first.lane,
      branchKey: first.branchKey,
      isSliding: first.isSliding,
      isGrounded: first.isGrounded,
      runCycle: first.runCycle,
      distanceDelta: first.z - destination.z,
      sameBranch: first.branchKey === destination.branchKey,
      graceTimer: WORLD_CONSTANTS.ECHO_GRACE_SEC,
    };
  }

  /**
   * Advances The Echo along the recorded player timeline.
   * Returns true if physical contact triggers a Temporal Paradox.
   */
  public onSurge(before: PlayerSnapshot, after: PlayerSnapshot): void {
    if (!this.echo.active) return;
    this.echo.graceTimer = Math.max(this.echo.graceTimer, 1.5);
    // Keep the Echo physically behind instead of replaying the player's teleport.
    const distance = Math.max(0, this.echo.z - after.z);
    const frames = Math.ceil(distance / Math.max(1, before.baseSpeed) * WORLD_CONSTANTS.TIMELINE_SAMPLE_RATE);
    const start = {...before, x: this.echo.x, y: this.echo.y, z: this.echo.z,
      lane: this.echo.lane, branchKey: this.echo.branchKey};
    this.echoClip = Array.from({length: Math.max(2, frames + 1)}, (_, i) => {
      const t = i / Math.max(1, frames);
      return {...start, z: start.z + (after.z - start.z) * t,
        x: start.x + (after.x - start.x) * t, y: 0};
    });
    this.echoClipCursor = 0;
    this.echoFollowLive = false;
    this.echo.distanceDelta = distance;
  }

  public updateEcho(dt: number, player: PlayerSnapshot): boolean {
    if (!this.echo.active) return false;

    if (this.echo.graceTimer > 0) {
      this.echo.graceTimer = Math.max(0, this.echo.graceTimer - dt);
    }

    const rate = WORLD_CONSTANTS.TIMELINE_SAMPLE_RATE;
    // Echo replays recorded movements at true speed, with a slight 3% temporal surge
    // when trailing far behind so stumbling over obstacles creates genuine chase tension.
    const behindDist = this.echo.z - player.z;
    const playbackMultiplier = behindDist > 16 ? 1.06 : behindDist > 6 ? 1.02 : 1.0;

    if (!this.echoFollowLive && this.echoClip.length > 1) {
      this.echoClipCursor += dt * rate * playbackMultiplier;

      if (this.echoClipCursor >= this.echoClip.length - 1) {
        // Reached the end of the Point A -> Point B clip; transition smoothly onto
        // the player's newly recorded post-rewind movement buffer!
        this.echoFollowLive = true;
        this.echoClipCursor = Math.max(0, this.liveTimeline.length - this.echoLiveLagFrames);
      } else {
        this.applyInterpolatedFrame(this.echoClip, this.echoClipCursor, player);
      }
    }

    if (this.echoFollowLive && this.liveTimeline.length > 2) {
      // Advance through live recorded player history (delayed shadow replay of player actions)
      const maxIndex = this.liveTimeline.length - 1;
      const targetAdvance = dt * rate * (behindDist > 12 ? 1.05 : 1.015);
      this.echoClipCursor = Math.min(maxIndex, this.echoClipCursor + targetAdvance);
      this.applyInterpolatedFrame(this.liveTimeline, this.echoClipCursor, player);
    }

    // Distance metrics for HUD communication
    this.echo.distanceDelta = this.echo.z - player.z; // >0 means behind player, <0 means ahead
    this.echo.sameBranch =
      this.echo.branchKey === player.branchKey ||
      this.echo.branchKey === 'MAIN' ||
      player.branchKey === 'MAIN';

    // Physical contact -> Temporal Paradox!
    if (this.echo.graceTimer <= 0) {
      const dx = Math.abs(this.echo.x - player.x);
      const dy = Math.abs(this.echo.y - player.y);
      const dz = Math.abs(this.echo.z - player.z);
      if (dx < 0.86 && dy < 1.35 && dz < 1.08) {
        return true;
      }
    }

    return false;
  }

  private applyInterpolatedFrame(
    frames: PlayerSnapshot[],
    cursor: number,
    player: PlayerSnapshot
  ): void {
    const idx0 = Math.max(0, Math.min(frames.length - 1, Math.floor(cursor)));
    const idx1 = Math.min(frames.length - 1, idx0 + 1);
    const alpha = Math.max(0,Math.min(1,cursor - idx0));
    const f0 = frames[idx0];
    const f1 = frames[idx1];

    this.echo.x = f0.x + (f1.x - f0.x) * alpha;
    this.echo.y = f0.y + (f1.y - f0.y) * alpha;
    this.echo.z = f0.z + (f1.z - f0.z) * alpha;
    this.echo.lane = alpha < 0.5 ? f0.lane : f1.lane;
    this.echo.branchKey = alpha < 0.5 ? f0.branchKey : f1.branchKey;
    this.echo.isSliding = alpha < 0.5 ? f0.isSliding : f1.isSliding;
    this.echo.isGrounded = alpha < 0.5 ? f0.isGrounded : f1.isGrounded;
    this.echo.runCycle = f0.runCycle + (f1.runCycle - f0.runCycle) * alpha;
    this.echo.distanceDelta = this.echo.z - player.z;
  }

  public isAnchorBlocked(z: number): boolean {
    const destination = this.anchorB ?? this.anchorA;
    return !!destination && destination.snapshot.z - z < WORLD_CONSTANTS.MIN_REWIND_DISTANCE;
  }

  public getActionLabel(): string {
    if (!this.anchorA) return 'Set Anchor A';
    if (!this.anchorB) return 'Jump to A';
    return 'Rewind & Roll';
  }

  public getNormalizedCooldown(): number {
    if (this.cooldownTimer <= 0) return 0;
    return Math.min(1, this.cooldownTimer / WORLD_CONSTANTS.ANCHOR_COOLDOWN_SEC);
  }

  public getMinProtectedZ(playerZ: number): number {
    let maxZ = playerZ; // Remember: behind player = larger (less negative) Z
    if (this.anchorA && this.anchorA.snapshot.z > maxZ) {
      maxZ = this.anchorA.snapshot.z;
    }
    if (this.anchorB && this.anchorB.snapshot.z > maxZ) {
      maxZ = this.anchorB.snapshot.z;
    }
    if (this.echo.active && this.echo.z > maxZ) {
      maxZ = this.echo.z;
    }
    return maxZ;
  }
}
