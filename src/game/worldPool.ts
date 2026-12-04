import * as THREE from 'three';
import { MaterialLibrary } from './materials';
import {
  createCollectibleMesh,
  createObstacleMesh,
  createSceneryArch,
} from './models';
import { ProceduralWorld } from './procedural';
import {
  CorridorData,
  GraphicsQuality,
  ObstacleKind,
  SegmentKind,
  WORLD_CONSTANTS,
  WorldSegmentData,
} from './types';

interface PooledSegmentVisual {
  segmentIndex: number;
  group: THREE.Group;
  obstacles: Array<{ kind: ObstacleKind; mesh: THREE.Group }>;
  coins: Array<{ id: string; mesh: THREE.Group }>;
  deckPieces: THREE.Mesh[];
  scenery?: THREE.Group;
  sceneryWide?: boolean;
}

class MeshPool<T extends THREE.Object3D> {
  private free: T[] = [];
  private factory: () => T;

  constructor(factory: () => T, prewarm = 0) {
    this.factory = factory;
    for (let i = 0; i < prewarm; i++) {
      const item = factory();
      item.visible = false;
      this.free.push(item);
    }
  }

  public acquire(): T {
    const item = this.free.pop() ?? this.factory();
    item.visible = true;
    return item;
  }

  public release(item: T): void {
    item.visible = false;
    item.parent?.remove(item);
    this.free.push(item);
  }
}

/**
 * Object-pooled 3D world segment builder.
 * Recycles track decks, obstacles, gold collectibles, and sci-fi corridor arches
 * around the active Z window to guarantee steady 60 FPS and bounded memory.
 */
export class WorldVisualPool {
  public readonly root = new THREE.Group();
  private mats: MaterialLibrary;
  private activeSegments: Map<number, PooledSegmentVisual> = new Map();
  private quality: GraphicsQuality = GraphicsQuality.HIGH;

  // Shared geometries (never duplicated per segment)
  private fullDeckGeo: THREE.BoxGeometry;
  private wideDeckGeo: THREE.BoxGeometry;
  private laneTileGeo: THREE.BoxGeometry;
  private sideRailGeo: THREE.BoxGeometry;
  private cyanRailGeo: THREE.BoxGeometry;
  private dividerWedgeGeo: THREE.BoxGeometry;
  private gapEdgeGeo: THREE.BoxGeometry;

  // Object pools
  private obstaclePools: Record<ObstacleKind, MeshPool<THREE.Group>>;
  private coinPool: MeshPool<THREE.Group>;
  private archStraightPool: MeshPool<THREE.Group>;
  private archWidePool: MeshPool<THREE.Group>;
  private deckMeshPool: MeshPool<THREE.Mesh>;
  private activeCoinMap: Map<string, THREE.Group> = new Map();

  constructor(mats: MaterialLibrary) {
    this.mats = mats;
    const len = WORLD_CONSTANTS.SEGMENT_LENGTH;
    const w = WORLD_CONSTANTS.TRACK_WIDTH;

    this.fullDeckGeo = new THREE.BoxGeometry(w, 0.45, len);
    this.wideDeckGeo = new THREE.BoxGeometry(
      WORLD_CONSTANTS.BRANCH_HALF_SPREAD * 2 + w,
      0.45,
      len
    );
    this.laneTileGeo = new THREE.BoxGeometry(WORLD_CONSTANTS.LANE_WIDTH, 0.45, 1);
    this.sideRailGeo = new THREE.BoxGeometry(0.32, 0.52, len);
    this.cyanRailGeo = new THREE.BoxGeometry(0.1, 0.14, len);
    this.dividerWedgeGeo = new THREE.BoxGeometry(2.6, 1.35, 3.4);
    this.gapEdgeGeo = new THREE.BoxGeometry(WORLD_CONSTANTS.LANE_WIDTH - 0.1, 0.14, 0.24);

    this.obstaclePools = {
      [ObstacleKind.STUMBLE_BARRIER]: new MeshPool(
        () => createObstacleMesh(ObstacleKind.STUMBLE_BARRIER, mats),
        18
      ),
      [ObstacleKind.OVERHEAD_GATE]: new MeshPool(
        () => createObstacleMesh(ObstacleKind.OVERHEAD_GATE, mats),
        18
      ),
      [ObstacleKind.MAJOR_HAZARD]: new MeshPool(
        () => createObstacleMesh(ObstacleKind.MAJOR_HAZARD, mats),
        22
      ),
    };

    this.coinPool = new MeshPool(() => createCollectibleMesh(mats), 64);
    this.archStraightPool = new MeshPool(
      () => createSceneryArch(mats, WORLD_CONSTANTS.TRACK_WIDTH + 3),
      10
    );
    this.archWidePool = new MeshPool(
      () => createSceneryArch(mats, WORLD_CONSTANTS.TRACK_WIDTH + WORLD_CONSTANTS.BRANCH_HALF_SPREAD * 2 + 3),
      10
    );
    this.deckMeshPool = new MeshPool(
      () => new THREE.Mesh(this.fullDeckGeo, mats.deckMain),
      48
    );
  }

  public setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
  }

  public clearAll(): void {
    for (const seg of this.activeSegments.values()) {
      this.releaseSegmentVisual(seg);
    }
    this.activeSegments.clear();
    this.activeCoinMap.clear();
  }

  public hideCollectedCoin(coinId: string): void {
    const mesh = this.activeCoinMap.get(coinId);
    if (mesh) {
      mesh.visible = false;
    }
  }

  public syncWindow(
    centerZ: number,
    world: ProceduralWorld,
    elapsedTime: number
  ): void {
    const currentIdx = world.getSegmentIndexAtZ(centerZ);
    const lookBehind = 2;
    const lookAhead =
      this.quality === GraphicsQuality.LOW
        ? 6
        : this.quality === GraphicsQuality.MEDIUM
          ? 8
          : 10;

    const minIdx = Math.max(0, currentIdx - lookBehind);
    const maxIdx = currentIdx + lookAhead;

    // Recycle out-of-window segments
    for (const [idx, segVis] of this.activeSegments.entries()) {
      if (idx < minIdx || idx > maxIdx) {
        this.releaseSegmentVisual(segVis);
        this.activeSegments.delete(idx);
      }
    }

    // Build missing segments in window
    for (let idx = minIdx; idx <= maxIdx; idx++) {
      if (!this.activeSegments.has(idx)) {
        const data = world.getSegment(idx);
        const vis = this.buildSegmentVisual(data, world);
        this.activeSegments.set(idx, vis);
        this.root.add(vis.group);
      }
    }

    for (const seg of this.activeSegments.values()) {
      for (const obstacle of seg.obstacles) {
        for(let i=0;i<3;i++) {
          const ring=obstacle.mesh.children[i];
          if(ring) ring.position.z = i*.08 + Math.sin(elapsedTime*5+i)*.07;
        }
      }
    }
    this.mats.plasmaHalo.uniforms.time.value = elapsedTime;
    this.mats.rippleWave.uniforms.time.value = elapsedTime;
    // Animate visible gold collectibles (smooth spin + bob)
    const bob = Math.sin(elapsedTime * 4.2) * 0.1;
    const rotY = elapsedTime * 2.6;
    for (const segVis of this.activeSegments.values()) {
      for (let i = 0; i < segVis.coins.length; i++) {
        const c = segVis.coins[i];
        if (!c.mesh.visible) continue;
        c.mesh.rotation.y = rotY + i * 0.5;
        for (const child of c.mesh.children) child.position.y = bob;
      }
    }
  }

  private buildSegmentVisual(
    data: WorldSegmentData,
    world: ProceduralWorld
  ): PooledSegmentVisual {
    const group = new THREE.Group();
    const len = WORLD_CONSTANTS.SEGMENT_LENGTH;
    const midZ = data.zStart - len * 0.5;

    const obstacles: Array<{ kind: ObstacleKind; mesh: THREE.Group }> = [];
    const coins: Array<{ id: string; mesh: THREE.Group }> = [];
    const deckPieces: THREE.Mesh[] = [];

    const acquireDeck = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      scaleZ = 1,
      receiveShadow = true
    ): THREE.Mesh => {
      const m = this.deckMeshPool.acquire();
      m.geometry = geo;
      m.material = mat;
      m.position.set(x, y, z);
      m.scale.set(1, 1, scaleZ);
      m.rotation.set(0, 0, 0);
      m.receiveShadow = receiveShadow;
      m.castShadow = false;
      group.add(m);
      deckPieces.push(m);
      if (geo === this.cyanRailGeo && this.quality !== GraphicsQuality.LOW) {
        const halo = this.deckMeshPool.acquire();
        halo.geometry = geo; halo.material = this.mats.railHalo;
        halo.position.copy(m.position); halo.rotation.set(0,0,0);
        halo.scale.set(3.5,2.5,scaleZ); halo.receiveShadow=false; halo.castShadow=false;
        group.add(halo); deckPieces.push(halo);
      }
      return m;
    };

    if (data.kind === SegmentKind.FORK || data.kind === SegmentKind.MERGE) {
      // Wide dramatic branching/merging junction deck
      acquireDeck(
        this.wideDeckGeo,
        data.kind === SegmentKind.FORK ? this.mats.deckFork : this.mats.deckMain,
        0,
        -0.225,
        midZ
      );

      // Outer metallic & cyan glowing edge rails framing the junction
      const outerHalf = WORLD_CONSTANTS.BRANCH_HALF_SPREAD + WORLD_CONSTANTS.TRACK_WIDTH * 0.5;
      acquireDeck(this.sideRailGeo, this.mats.deckMetalTrim, -outerHalf, 0.14, midZ, 1, false);
      acquireDeck(this.sideRailGeo, this.mats.deckMetalTrim, outerHalf, 0.14, midZ, 1, false);
      acquireDeck(this.cyanRailGeo, this.mats.cyanGlow, -outerHalf + 0.18, 0.42, midZ, 1, false);
      acquireDeck(this.cyanRailGeo, this.mats.cyanGlow, outerHalf - 0.18, 0.42, midZ, 1, false);

      // Central splitter pylon at the exit of a FORK (clearly marks left/right split)
      if (data.kind === SegmentKind.FORK) {
        acquireDeck(
          this.dividerWedgeGeo,
          this.mats.deckMetalTrim,
          0,
          0.68,
          data.zEnd + 1.8,
          1,
          false
        );
        const beacon = acquireDeck(
          this.gapEdgeGeo,
          this.mats.cyanGlow,
          0,
          1.4,
          data.zEnd + 1.8,
          1,
          false
        );
        beacon.scale.set(0.95, 1.2, 8.5);
      }

      this.populateCorridorEntities(data, data.corridors[0], world, group, obstacles, coins);
    } else {
      // STRAIGHT (1 corridor) or BRANCH (2 parallel corridors side-by-side!)
      for (const corridor of data.corridors) {
        this.buildCorridorDeck(data, corridor, acquireDeck);
        this.populateCorridorEntities(data, corridor, world, group, obstacles, coins);
      }
    }

    // Sci-fi architectural megastructure arch (every segment on High/Med, every 2nd on Low)
    let scenery: THREE.Group | undefined;
    const isWide = data.kind !== SegmentKind.STRAIGHT;
    const includeArch = true;
    if (includeArch) {
      scenery = isWide
        ? this.archWidePool.acquire()
        : this.archStraightPool.acquire();
      scenery.position.set(0, 0, midZ);
      const reactor = scenery.getObjectByName('reactor');
      const lab = scenery.getObjectByName('laboratory');
      const sector = Math.floor(data.index / 8) % 3;
      if (reactor) reactor.visible = sector === 1 && data.index % 2 === 0;
      if (lab) lab.visible = sector === 0 && this.quality !== GraphicsQuality.LOW;
      const fracture = scenery.getObjectByName('fracture');
      if (fracture) fracture.visible = data.index >= 45 && this.quality !== GraphicsQuality.LOW;
      group.add(scenery);
    }

    return {
      segmentIndex: data.index,
      group,
      obstacles,
      coins,
      deckPieces,
      scenery,
      sceneryWide: isWide,
    };
  }

  private buildCorridorDeck(
    data: WorldSegmentData,
    corridor: CorridorData,
    acquireDeck: (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      scaleZ?: number,
      receiveShadow?: boolean
    ) => THREE.Mesh
  ): void {
    const len = WORLD_CONSTANTS.SEGMENT_LENGTH;
    const halfW = WORLD_CONSTANTS.TRACK_WIDTH * 0.5;
    const midZ = data.zStart - len * 0.5;

    // Metallic side rails + luminous cyan pathway edge tubes
    acquireDeck(
      this.sideRailGeo,
      this.mats.deckMetalTrim,
      corridor.centerX - halfW,
      0.14,
      midZ,
      1,
      false
    );
    acquireDeck(
      this.sideRailGeo,
      this.mats.deckMetalTrim,
      corridor.centerX + halfW,
      0.14,
      midZ,
      1,
      false
    );
    acquireDeck(
      this.cyanRailGeo,
      this.mats.cyanGlow,
      corridor.centerX - halfW + 0.18,
      0.42,
      midZ,
      1,
      false
    );
    acquireDeck(
      this.cyanRailGeo,
      this.mats.cyanGlow,
      corridor.centerX + halfW - 0.18,
      0.42,
      midZ,
      1,
      false
    );

    if (corridor.gaps.length === 0) {
      // Single solid deck slab (minimal draw calls)
      acquireDeck(this.fullDeckGeo, this.mats.deckMain, corridor.centerX, -0.225, midZ);
      return;
    }

    // Segment has a gap: split deck into solid approach, lane bridges, and solid exit
    const gap = corridor.gaps[0];
    const beforeLen = gap.localZStart;
    const afterStart = gap.localZStart + gap.length;
    const afterLen = Math.max(0.5, len - afterStart);

    // Solid deck before gap
    if (beforeLen > 0.2) {
      acquireDeck(
        this.fullDeckGeo,
        this.mats.deckMain,
        corridor.centerX,
        -0.225,
        data.zStart - beforeLen * 0.5,
        beforeLen / len
      );
    }

    // Solid deck after gap
    if (afterLen > 0.2) {
      acquireDeck(
        this.fullDeckGeo,
        this.mats.deckMain,
        corridor.centerX,
        -0.225,
        data.zStart - afterStart - afterLen * 0.5,
        afterLen / len
      );
    }

    // Render solid bridges for any lanes NOT in the gap, and glowing warning lips for gap lanes
    const lanes: Array<-1 | 0 | 1> = [-1, 0, 1];
    for (const lane of lanes) {
      const lx = corridor.centerX + lane * WORLD_CONSTANTS.LANE_WIDTH;
      if (!gap.lanes.includes(lane)) {
        acquireDeck(
          this.laneTileGeo,
          this.mats.deckMetalTrim,
          lx,
          -0.225,
          data.zStart - gap.localZStart - gap.length * 0.5,
          gap.length
        );
      } else {
        // Luminous crimson/amber warning strip along front & rear lips of the chasm
        acquireDeck(
          this.gapEdgeGeo,
          this.mats.hazardLaser,
          lx,
          0.03,
          data.zStart - gap.localZStart + 0.12,
          1,
          false
        );
        acquireDeck(
          this.gapEdgeGeo,
          this.mats.cyanGlow,
          lx,
          0.03,
          data.zStart - afterStart - 0.12,
          1,
          false
        );
      }
    }
  }

  private populateCorridorEntities(
    data: WorldSegmentData,
    corridor: CorridorData,
    world: ProceduralWorld,
    group: THREE.Group,
    obstacles: Array<{ kind: ObstacleKind; mesh: THREE.Group }>,
    coins: Array<{ id: string; mesh: THREE.Group }>
  ): void {
    for (const obs of corridor.obstacles) {
      const mesh = this.obstaclePools[obs.kind].acquire();
      mesh.position.set(
        corridor.centerX + obs.lane * WORLD_CONSTANTS.LANE_WIDTH,
        0,
        data.zStart - obs.localZ
      );
      group.add(mesh);
      obstacles.push({ kind: obs.kind, mesh });
    }

    for (const coin of corridor.collectibles) {
      const mesh = this.coinPool.acquire();
      mesh.position.set(
        corridor.centerX + coin.lane * WORLD_CONSTANTS.LANE_WIDTH,
        coin.yOffset,
        data.zStart - coin.localZ
      );
      // Respect persistent collected state across temporal rewinds!
      mesh.visible = !world.isCoinCollected(coin.id);
      group.add(mesh);
      coins.push({ id: coin.id, mesh });
      this.activeCoinMap.set(coin.id, mesh);
    }
  }

  private releaseSegmentVisual(seg: PooledSegmentVisual): void {
    for (const obs of seg.obstacles) {
      this.obstaclePools[obs.kind].release(obs.mesh);
    }
    for (const coin of seg.coins) {
      this.activeCoinMap.delete(coin.id);
      this.coinPool.release(coin.mesh);
    }
    for (const deck of seg.deckPieces) {
      this.deckMeshPool.release(deck);
    }
    if (seg.scenery) {
      if (seg.sceneryWide) this.archWidePool.release(seg.scenery);
      else this.archStraightPool.release(seg.scenery);
    }
    this.root.remove(seg.group);
  }

  public dispose(): void {
    this.clearAll();
    this.fullDeckGeo.dispose();
    this.wideDeckGeo.dispose();
    this.laneTileGeo.dispose();
    this.sideRailGeo.dispose();
    this.cyanRailGeo.dispose();
    this.dividerWedgeGeo.dispose();
    this.gapEdgeGeo.dispose();
  }
}
