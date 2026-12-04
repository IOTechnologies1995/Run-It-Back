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

    // One hazard row per segment, with deterministic recovery segments.
    // A clear lane is always available, including at maximum speed.
    const safeLane = LANES[Math.floor(rng() * 3)];
    const risky = branchKey === 'RIGHT';
    const recovery = segIndex % 3 === 0 || rng() < (risky ? 0.12 : 0.32);
    const blocked = LANES.filter(l => l !== safeLane);
    const hazardZ = 11;
    if (!recovery) {
      const roll = rng();
      if (roll < 0.22) {
        gaps.push({ id: `g:${segIndex}:${branchKey}:0`, lanes: [blocked[0]], localZStart: 9, length: 3 });
      } else {
        const kind = roll < 0.5 ? ObstacleKind.STUMBLE_BARRIER : roll < 0.75 ? ObstacleKind.OVERHEAD_GATE : ObstacleKind.MAJOR_HAZARD;
        obstacles.push({ id: `o:${segIndex}:${branchKey}:0`, kind, lane: blocked[0], localZ: hazardZ });
        if (rng() < (risky ? 0.35 + difficulty * 0.25 : difficulty * 0.25)) {
          obstacles.push({ id: `o:${segIndex}:${branchKey}:1`, kind: ObstacleKind.STUMBLE_BARRIER, lane: blocked[1], localZ: hazardZ });
        }
      }
    }
    const count = risky ? 6 : 4;
    for (let i = 0; i < count; i++) {
      collectibles.push({ id: `c:${segIndex}:${branchKey}:safe:${i}`, lane: safeLane, localZ: 3 + i * (16 / (count - 1)), yOffset: 1 });
    }
    return { branchKey, centerX, obstacles, gaps, collectibles };
  }
}
