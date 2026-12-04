import {
  BranchKey,
  CollectibleData,
  CorridorData,
  GapData,
  ObstacleData,
  ObstacleKind,
  SegmentKind,
  WORLD_CONSTANTS,
  WorldSegmentData,
} from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(runSeed: number, segIndex: number, salt: number): number {
  let h = (runSeed ^ Math.imul(segIndex + 1, 0x9e3779b1) ^ Math.imul(salt + 17, 0x85ebca6b)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

const LANES: ReadonlyArray<-1 | 0 | 1> = [-1, 0, 1];

/**
 * Deterministic, preserved procedural world generator with branching pathways.
 *
 * Revisiting any segment via a temporal anchor guarantees identical geometry,
 * obstacles, gaps, and branch layouts. Collected point IDs persist for the
 * entire run so previously collected gold points cannot be re-collected.
 */
export class ProceduralWorld {
  private runSeed: number;
  private segmentCache: Map<number, WorldSegmentData> = new Map();
  private collectedCoinIds: Set<string> = new Set();

  constructor(seed?: number) {
    this.runSeed = seed ?? Math.floor(Math.random() * 0xffffffff);
  }

  public reset(seed?: number): void {
    this.runSeed = seed ?? Math.floor(Math.random() * 0xffffffff);
    this.segmentCache.clear();
    this.collectedCoinIds.clear();
  }

  public isCoinCollected(coinId: string): boolean {
    return this.collectedCoinIds.has(coinId);
  }

  public markCoinCollected(coinId: string): boolean {
    if (this.collectedCoinIds.has(coinId)) return false;
    this.collectedCoinIds.add(coinId);
    return true;
  }

  public getSegmentIndexAtZ(z: number): number {
    return Math.max(0, Math.floor(-z / WORLD_CONSTANTS.SEGMENT_LENGTH));
  }

  public getSegment(index: number): WorldSegmentData {
    const safeIdx = Math.max(0, index);
    const cached = this.segmentCache.get(safeIdx);
    if (cached) return cached;

    const generated = this.generateSegment(safeIdx);
    this.segmentCache.set(safeIdx, generated);
    return generated;
  }

  /**
   * Keeps cache memory bounded while preserving every segment reachable
   * from the oldest active temporal anchor, Echo, or player.
   */
  public pruneBehind(minProtectedSegmentIndex: number): void {
    const cutoff = minProtectedSegmentIndex - 10;
    if (cutoff <= 0) return;
    for (const key of this.segmentCache.keys()) {
      if (key < cutoff) {
        this.segmentCache.delete(key);
      }
    }
  }

  public getSegmentKind(index: number): SegmentKind {
    if (index < 2) return SegmentKind.STRAIGHT;
    const cyclePos = (index - 2) % 9;
    if (cyclePos <= 2) return SegmentKind.STRAIGHT;
    if (cyclePos === 3) return SegmentKind.FORK;
    if (cyclePos <= 7) return SegmentKind.BRANCH;
    return SegmentKind.MERGE;
  }

  public getCorridorCenterX(branchKey: BranchKey): number {
    if (branchKey === 'LEFT') return -WORLD_CONSTANTS.BRANCH_HALF_SPREAD;
    if (branchKey === 'RIGHT') return WORLD_CONSTANTS.BRANCH_HALF_SPREAD;
    return 0;
  }

  private generateSegment(index: number): WorldSegmentData {
    const len = WORLD_CONSTANTS.SEGMENT_LENGTH;
    const zStart = -index * len;
    const zEnd = zStart - len;
    const kind = this.getSegmentKind(index);
    const difficulty = Math.min(1, index / 45);

    const corridors: CorridorData[] = [];

    if (kind === SegmentKind.STRAIGHT) {
      corridors.push(this.generateCorridor(index, 'MAIN', 0, difficulty, index < 2));
    } else if (kind === SegmentKind.FORK) {
      // Fork segment: wide transition deck with gold guidance lines leading Left and Right
      const collectibles: CollectibleData[] = [];
      for (let i = 0; i < 3; i++) {
        collectibles.push({
          id: `c:${index}:MAIN:L:${i}`,
          lane: -1,
          localZ: 5 + i * 4.5,
          yOffset: 1.0,
        });
        collectibles.push({
          id: `c:${index}:MAIN:R:${i}`,
          lane: 1,
          localZ: 5 + i * 4.5,
          yOffset: 1.0,
        });
      }
      corridors.push({
        branchKey: 'MAIN',
        centerX: 0,
        obstacles: [],
        gaps: [],
        collectibles,
      });
    } else if (kind === SegmentKind.BRANCH) {
      // Both parallel pathways exist simultaneously with distinct deterministic layouts!
      corridors.push(
        this.generateCorridor(
          index,
          'LEFT',
          -WORLD_CONSTANTS.BRANCH_HALF_SPREAD,
          difficulty,
          false
        )
      );
      corridors.push(
        this.generateCorridor(
          index,
          'RIGHT',
          WORLD_CONSTANTS.BRANCH_HALF_SPREAD,
          difficulty,
          false
        )
      );
    } else {
      // MERGE segment: converging corridors back to central spine with clean coin arc
      const collectibles: CollectibleData[] = [];
      for (let i = 0; i < 3; i++) {
        collectibles.push({
          id: `c:${index}:MAIN:M:${i}`,
          lane: 0,
          localZ: 6 + i * 4.2,
          yOffset: 1.0,
        });
      }
      corridors.push({
        branchKey: 'MAIN',
        centerX: 0,
        obstacles: [],
        gaps: [],
        collectibles,
      });
    }

    return {
      index,
      zStart,
      zEnd,
      kind,
      corridors,
    };
  }

  private generateCorridor(
    segIndex: number,
    branchKey: BranchKey,
    centerX: number,
    difficulty: number,
    isSafeIntro: boolean
  ): CorridorData {
    const salt = branchKey === 'LEFT' ? 101 : branchKey === 'RIGHT' ? 202 : 303;
    const rng = mulberry32(hashSeed(this.runSeed, segIndex, salt));

    const obstacles: ObstacleData[] = [];
    const gaps: GapData[] = [];
    const collectibles: CollectibleData[] = [];

    if (isSafeIntro) {
      // Friendly intro trail of gold points on center lane, then one jumpable stumble barrier on seg 1
      for (let i = 0; i < 4; i++) {
        collectibles.push({
          id: `c:${segIndex}:${branchKey}:intro:${i}`,
          lane: 0,
          localZ: 4 + i * 4,
          yOffset: 1.0,
        });
      }
      if (segIndex === 1) {
        obstacles.push({
          id: `o:${segIndex}:${branchKey}:intro0`,
          kind: ObstacleKind.STUMBLE_BARRIER,
          lane: 0,
          localZ: 15,
        });
        collectibles.push({
          id: `c:${segIndex}:${branchKey}:introJump`,
          lane: 0,
          localZ: 15,
          yOffset: 2.35,
        });
      }
      return { branchKey, centerX, obstacles, gaps, collectibles };
    }

    // Choose a structured pattern for this segment so gameplay stays fair, readable, and varied
    const roll = rng();
    const safeLane = LANES[Math.floor(rng() * 3)];

    if (roll < 0.22) {
      // Pattern A: Transverse gap across 2 or 3 lanes (jumpable!) + high gold arc
      const fullWidthGap = rng() < 0.45 + difficulty * 0.25;
      const gapLanes: Array<-1 | 0 | 1> = fullWidthGap
        ? [-1, 0, 1]
        : LANES.filter((l) => l !== safeLane);
      const gapLength = 4.6 + difficulty * 1.4;
      const gapStart = 8.5;

      gaps.push({
        id: `g:${segIndex}:${branchKey}:0`,
        lanes: gapLanes,
        localZStart: gapStart,
        length: gapLength,
      });

      // Gold arc jumping over the gap
      const arcLane = fullWidthGap ? safeLane : gapLanes[0];
      collectibles.push(
        {
          id: `c:${segIndex}:${branchKey}:arc0`,
          lane: arcLane,
          localZ: gapStart - 1.5,
          yOffset: 1.35,
        },
        {
          id: `c:${segIndex}:${branchKey}:arc1`,
          lane: arcLane,
          localZ: gapStart + gapLength * 0.5,
          yOffset: 2.45,
        },
        {
          id: `c:${segIndex}:${branchKey}:arc2`,
          lane: arcLane,
          localZ: gapStart + gapLength + 1.5,
          yOffset: 1.35,
        }
      );
    } else if (roll < 0.52) {
      // Pattern B: Staggered Major Hazards + Stumble Barrier (always leaves >=1 clear lane)
      const z1 = 7.0;
      const z2 = 16.0;

      // Row 1: 1 major hazard + 1 stumble barrier
      const blockedLanes1 = LANES.filter((l) => l !== safeLane);
      obstacles.push({
        id: `o:${segIndex}:${branchKey}:r1a`,
        kind: ObstacleKind.MAJOR_HAZARD,
        lane: blockedLanes1[0],
        localZ: z1,
      });
      if (rng() < 0.72) {
        obstacles.push({
          id: `o:${segIndex}:${branchKey}:r1b`,
          kind: ObstacleKind.STUMBLE_BARRIER,
          lane: blockedLanes1[1],
          localZ: z1,
        });
      }

      // Row 2: different open lane with overhead slide gate or major hazard
      const safeLane2 = LANES[(LANES.indexOf(safeLane) + 1 + Math.floor(rng() * 2)) % 3];
      const blockedLanes2 = LANES.filter((l) => l !== safeLane2);
      obstacles.push({
        id: `o:${segIndex}:${branchKey}:r2a`,
        kind: rng() < 0.55 ? ObstacleKind.OVERHEAD_GATE : ObstacleKind.MAJOR_HAZARD,
        lane: blockedLanes2[0],
        localZ: z2,
      });
      if (rng() < 0.5 + difficulty * 0.35) {
        obstacles.push({
          id: `o:${segIndex}:${branchKey}:r2b`,
          kind: ObstacleKind.STUMBLE_BARRIER,
          lane: blockedLanes2[1],
          localZ: z2,
        });
      }

      // Coin ribbon weaving along the safe path
      for (let i = 0; i < 4; i++) {
        collectibles.push({
          id: `c:${segIndex}:${branchKey}:w:${i}`,
          lane: i < 2 ? safeLane : safeLane2,
          localZ: 3.5 + i * 4.5,
          yOffset: 1.0,
        });
      }
    } else if (roll < 0.78) {
      // Pattern C: Full-width or dual Overhead Slide Gates + follow-up jump hurdle
      const gateZ = 8.5;
      for (const lane of LANES) {
        obstacles.push({
          id: `o:${segIndex}:${branchKey}:og:${lane}`,
          kind: ObstacleKind.OVERHEAD_GATE,
          lane,
          localZ: gateZ,
        });
      }
      // Coins low beneath the slide gate
      const coinLane = safeLane;
      for (let i = 0; i < 3; i++) {
        collectibles.push({
          id: `c:${segIndex}:${branchKey}:sl:${i}`,
          lane: coinLane,
          localZ: gateZ - 2.2 + i * 2.2,
          yOffset: 0.65,
        });
      }

      // Secondary stumble hurdle further down on 2 lanes
      if (rng() < 0.65 + difficulty * 0.25) {
        const hurdleLanes = LANES.filter((l) => l !== coinLane);
        for (const hl of hurdleLanes) {
          obstacles.push({
            id: `o:${segIndex}:${branchKey}:sh:${hl}`,
            kind: ObstacleKind.STUMBLE_BARRIER,
            lane: hl,
            localZ: 17.5,
          });
        }
      }
    } else {
      // Pattern D: High-risk High-reward Corridor (double major walls framing gold line + stumble hurdle)
      const bonusLane = safeLane;
      for (const lane of LANES) {
        if (lane !== bonusLane) {
          obstacles.push({
            id: `o:${segIndex}:${branchKey}:wall:${lane}`,
            kind: ObstacleKind.MAJOR_HAZARD,
            lane,
            localZ: 9.5,
          });
        }
      }
      // Stumble barrier in the bonus lane that can be jumped for aerial coins
      obstacles.push({
        id: `o:${segIndex}:${branchKey}:midHurdle`,
        kind: ObstacleKind.STUMBLE_BARRIER,
        lane: bonusLane,
        localZ: 14.5,
      });

      for (let i = 0; i < 5; i++) {
        const cz = 4.5 + i * 3.2;
        collectibles.push({
          id: `c:${segIndex}:${branchKey}:hr:${i}`,
          lane: bonusLane,
          localZ: cz,
          yOffset: Math.abs(cz - 14.5) < 2.2 ? 2.3 : 1.0,
        });
      }
    }

    return { branchKey, centerX, obstacles, gaps, collectibles };
  }
}
