import * as THREE from 'three';
import { MaterialLibrary } from './materials';
import { ObstacleKind, WORLD_CONSTANTS } from './types';

export interface RunnerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  glitchShell?: THREE.Mesh;
  auraRing?: THREE.Mesh;
  shadowDisc?: THREE.Mesh;
}

/**
 * Composite 11-part articulated futuristic runner model (Player or distorted red Echo).
 * Pivoted cleanly at bottom-center (y = 0) so feet sit flush on the deck.
 */
export function createRunnerRig(
  mats: MaterialLibrary,
  isEcho: boolean
): RunnerRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const primaryMat = isEcho ? mats.echoBody : mats.runnerArmor;
  const secondaryMat = isEcho ? mats.echoBody : mats.runnerJoint;
  const accentMat = isEcho ? mats.echoGlow : mats.runnerAccent;

  // 1. Sculpted Armored Torso (Extruded tapered cyber-vest)
  const torsoGeo = new THREE.CylinderGeometry(0.32,0.23,0.66,8);
  const torso = new THREE.Mesh(torsoGeo, primaryMat);
  torso.scale.z = 0.62;
  torso.position.set(0, 1.18, 0);
  torso.castShadow = !isEcho;
  bodyPivot.add(torso);

  // 2. Chest Reactor Accent Strip
  const chestCore = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.28, 0.35),
    accentMat
  );
  chestCore.position.set(0, 1.24, 0);
  bodyPivot.add(chestCore);

  // 3. Pelvis / Waist Chassis
  const pelvis = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.2, 0.28),
    secondaryMat
  );
  pelvis.position.set(0, 0.8, 0);
  bodyPivot.add(pelvis);

  // 4. Dual Shoulder Pauldrons
  const pauldronGeo = new THREE.BoxGeometry(0.22, 0.16, 0.34);
  const leftPauldron = new THREE.Mesh(pauldronGeo, primaryMat);
  leftPauldron.position.set(-0.36, 1.45, 0);
  bodyPivot.add(leftPauldron);

  const rightPauldron = new THREE.Mesh(pauldronGeo, primaryMat);
  rightPauldron.position.set(0.36, 1.45, 0);
  bodyPivot.add(rightPauldron);

  // 5. Cyber Backpack Thruster Unit (visible from third-person camera!)
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.44, 0.18),
    secondaryMat
  );
  pack.position.set(0, 1.22, 0.21);
  bodyPivot.add(pack);

  const thrusterBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.08, 0.06),
    accentMat
  );
  thrusterBar.position.set(0, 1.32, 0.31);
  bodyPivot.add(thrusterBar);

  const thrusterBar2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.06, 0.06),
    accentMat
  );
  thrusterBar2.position.set(0, 1.12, 0.31);
  bodyPivot.add(thrusterBar2);

  const reactor = new THREE.Mesh(new THREE.TorusGeometry(.13,.025,6,16),accentMat);
  reactor.position.set(0,1.22,.33); bodyPivot.add(reactor);
  for (const side of [-1,1]) {
    const conduit = new THREE.Mesh(new THREE.BoxGeometry(.035,.36,.045),accentMat);
    conduit.position.set(side*.15,1.22,.32); bodyPivot.add(conduit);
  }
  // 6. Aerodynamic Helmet + Visor
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.21,12,8),
    primaryMat
  );
  head.scale.set(.86,1,.92);
  head.position.set(0, 1.72, -0.02);
  head.castShadow = !isEcho;
  bodyPivot.add(head);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.1, 0.26),
    accentMat
  );
  visor.position.set(0, 1.73, -0.1);
  bodyPivot.add(visor);

  // 7 & 8. Articulated Arms
  const makeArm = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(side * 0.38, 1.4, 0);
    const upper = new THREE.Mesh(
      new THREE.CapsuleGeometry(.085,.19,3,6),
      secondaryMat
    );
    upper.position.set(0, -0.18, 0);
    g.add(upper);

    const forearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(.085,.15,3,6),
      primaryMat
    );
    forearm.position.set(0, -0.46, -0.06);
    forearm.rotation.x = -0.35;
    g.add(forearm);
    return g;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyPivot.add(leftArm, rightArm);

  // 9 & 10. Articulated Legs + Luminous Runner Boots
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(side * 0.16, 0.74, 0);
    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(.105,.17,3,6),
      secondaryMat
    );
    thigh.position.set(0, -0.19, 0);
    g.add(thigh);

    const shin = new THREE.Mesh(
      new THREE.CapsuleGeometry(.095,.19,3,6),
      primaryMat
    );
    shin.position.set(0, -0.54, 0.03);
    g.add(shin);

    const bootTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.08, 0.28),
      accentMat
    );
    bootTrim.position.set(0, -0.7, -0.02);
    g.add(bootTrim);
    return g;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  let glitchShell: THREE.Mesh | undefined;
  let auraRing: THREE.Mesh | undefined;
  let shadowDisc: THREE.Mesh | undefined;

  if (isEcho) {
    // 11. Distorted Translucent Wireframe Cage + Crimson Floor Halo for unmistakable readability
    glitchShell = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.15, 1),
      mats.echoWire
    );
    glitchShell.position.set(0, 1.1, 0);
    glitchShell.scale.set(0.62, 1.0, 0.55);
    bodyPivot.add(glitchShell);

    auraRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.92, 24),
      mats.echoGlow
    );
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.set(0, 0.05, 0);
    root.add(auraRing);
  } else {
    // Grounded soft radial contact shadow for player
    shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.4),
      mats.contactShadow
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(0, 0.03, 0);
    root.add(shadowDisc);
  }

  return {
    root,
    bodyPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    glitchShell,
    auraRing,
    shadowDisc,
  };
}

export function animateRunnerRig(
  rig: RunnerRig,
  runCycle: number,
  isGrounded: boolean,
  isSliding: boolean,
  stumbleTimer: number,
  heightY: number,
  isEcho: boolean,
  elapsedTime: number
): void {
  if (isSliding) {
    rig.bodyPivot.position.y = -0.35;
    rig.bodyPivot.rotation.x = 1.05;
    rig.bodyPivot.rotation.z = 0;
    rig.leftLeg.rotation.x = -0.6;
    rig.rightLeg.rotation.x = 0.25;
    rig.leftArm.rotation.x = -0.8;
    rig.rightArm.rotation.x = -0.8;
  } else if (!isGrounded) {
    rig.bodyPivot.position.y = 0.05;
    rig.bodyPivot.rotation.x = -0.18;
    rig.bodyPivot.rotation.z = 0;
    rig.leftLeg.rotation.x = -0.65;
    rig.rightLeg.rotation.x = 0.45;
    rig.leftArm.rotation.x = -0.9;
    rig.rightArm.rotation.x = 0.5;
  } else {
    const stride = Math.sin(runCycle);
    const bob = Math.abs(Math.cos(runCycle)) * 0.08;
    rig.bodyPivot.position.y = bob;
    rig.bodyPivot.rotation.x = -0.14 + (stumbleTimer > 0 ? Math.sin(elapsedTime * 28) * 0.14 : 0);
    rig.bodyPivot.rotation.z =
      stumbleTimer > 0 ? Math.sin(elapsedTime * 22) * 0.22 : stride * 0.04;
    rig.leftLeg.rotation.x = stride * 0.85;
    rig.rightLeg.rotation.x = -stride * 0.85;
    rig.leftArm.rotation.x = -stride * 0.72;
    rig.rightArm.rotation.x = stride * 0.72;
  }

  if (rig.shadowDisc) {
    const scale = Math.max(0.45, 1 - heightY * 0.18);
    rig.shadowDisc.scale.set(scale, scale, 1);
    rig.shadowDisc.position.y = Math.max(0.03, 0.03 - heightY);
  }

  if (isEcho && rig.glitchShell && rig.auraRing) {
    rig.glitchShell.scale.set(.62 + Math.sin(elapsedTime*19)*.08,1,.55);
    rig.glitchShell.visible = Math.sin(elapsedTime*31) > -.8;
    rig.glitchShell.rotation.y = elapsedTime * 3.2;
    rig.glitchShell.rotation.z = Math.sin(elapsedTime * 9.5) * 0.22;
    // Temporal distortion micro-jitter
    const jitterX = Math.sin(elapsedTime * 47) * 0.045;
    rig.bodyPivot.position.x = jitterX;
    const auraScale = 0.92 + Math.sin(elapsedTime * 10) * 0.12;
    rig.auraRing.scale.set(auraScale, auraScale, 1);
  }
}

export interface AnchorBeaconRig {
  root: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  crystal: THREE.Mesh;
}

/**
 * Purple Temporal Anchor Monument (Point A / Point B).
 */
export function createAnchorBeacon(
  mats: MaterialLibrary,
  label: 'A' | 'B'
): AnchorBeaconRig {
  const root = new THREE.Group();

  // Octagonal metallic base pad
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.1, 0.14, 8),
    mats.deckMetalTrim
  );
  base.position.y = 0.07;
  root.add(base);

  // Floor projection ring
  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.25, 24),
    mats.purpleAnchorRing
  );
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = 0.05;
  root.add(floorRing);

  // Floating vertical crystal spire
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    mats.purpleAnchorCore
  );
  crystal.scale.set(0.7, 1.8, 0.7);
  crystal.position.y = 1.65;
  root.add(crystal);

  // Two counter-rotating holographic purple torus rings
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.045, 8, 28),
    mats.purpleAnchorCore
  );
  outerRing.position.y = 1.65;
  root.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.035, 8, 24),
    mats.purpleAnchorCore
  );
  innerRing.position.y = 1.65;
  innerRing.rotation.x = Math.PI / 3;
  root.add(innerRing);

  // High-contrast floating A / B label sprite
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(20, 10, 42, 0.9)';
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#f5d0fe';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 68);

  const spriteTex = new THREE.CanvasTexture(canvas);
  spriteTex.colorSpace = THREE.SRGBColorSpace;
  const spriteMat = new THREE.SpriteMaterial({
    map: spriteTex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.position.y = 3.15;
  sprite.scale.set(1.1, 1.1, 1);
  root.add(sprite);

  root.visible = false;
  return { root, outerRing, innerRing, crystal };
}

/**
 * Multi-part procedural obstacle builders (bottom-center pivoted at y = 0).
 */
export function createObstacleMesh(
  kind: ObstacleKind,
  mats: MaterialLibrary
): THREE.Group {
  const group = new THREE.Group();
  const w = WORLD_CONSTANTS.LANE_WIDTH - 0.32;

  if (kind === ObstacleKind.STUMBLE_BARRIER) {
    // Low amber caution hurdle (height ~0.85m, jumpable)
    const stanchionGeo = new THREE.BoxGeometry(0.22, 0.82, 0.34);
    const leftPost = new THREE.Mesh(stanchionGeo, mats.deckMetalTrim);
    leftPost.position.set(-w * 0.42, 0.41, 0);
    leftPost.castShadow = true;
    group.add(leftPost);

    const rightPost = new THREE.Mesh(stanchionGeo, mats.deckMetalTrim);
    rightPost.position.set(w * 0.42, 0.41, 0);
    rightPost.castShadow = true;
    group.add(rightPost);

    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.38, 0.28),
      mats.stumbleBody
    );
    bar.position.set(0, 0.62, 0);
    bar.castShadow = true;
    group.add(bar);

    const topStrip = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.94, 0.09, 0.32),
      mats.stumbleGlow
    );
    topStrip.position.set(0, 0.84, 0);
    group.add(topStrip);
  } else if (kind === ObstacleKind.OVERHEAD_GATE) {
    // Slide-under gate: twin pillars + overhead crimson plasma beam (clearance 1.2m)
    const pillarGeo = new THREE.BoxGeometry(0.24, 2.7, 0.34);
    const leftP = new THREE.Mesh(pillarGeo, mats.deckMetalTrim);
    leftP.position.set(-w * 0.46, 1.35, 0);
    leftP.castShadow = true;
    group.add(leftP);

    const rightP = new THREE.Mesh(pillarGeo, mats.deckMetalTrim);
    rightP.position.set(w * 0.46, 1.35, 0);
    rightP.castShadow = true;
    group.add(rightP);

    const header = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.1, 0.95, 0.44),
      mats.hazardBody
    );
    header.position.set(0, 2.22, 0);
    header.castShadow = true;
    group.add(header);

    // Glowing crimson lower barrier bar at y = 1.48 (forces slide!)
    const laserBar = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.9, 0.16, 0.18),
      mats.hazardLaser
    );
    laserBar.position.set(0, 1.46, 0);
    group.add(laserBar);
  } else {
    // MAJOR_HAZARD: Full-height armored crimson security bulkhead
    const mainWall = new THREE.Mesh(
      new THREE.BoxGeometry(w, 2.45, 0.72),
      mats.hazardBody
    );
    mainWall.position.set(0, 1.225, 0);
    mainWall.castShadow = true;
    group.add(mainWall);

    const sideFrameGeo = new THREE.BoxGeometry(0.2, 2.6, 0.86);
    const leftFrame = new THREE.Mesh(sideFrameGeo, mats.deckMetalTrim);
    leftFrame.position.set(-w * 0.46, 1.3, 0);
    group.add(leftFrame);

    const rightFrame = new THREE.Mesh(sideFrameGeo, mats.deckMetalTrim);
    rightFrame.position.set(w * 0.46, 1.3, 0);
    group.add(rightFrame);

    const core = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.65, 0.24, 0.78),
      mats.hazardLaser
    );
    core.position.set(0, 1.45, 0);
    group.add(core);

    const core2 = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.65, 0.18, 0.78),
      mats.hazardLaser
    );
    core2.position.set(0, 0.72, 0);
    group.add(core2);
  }

  return group;
}

/**
 * Multi-part brushed-gold collectible energy node.
 */
export function createCollectibleMesh(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    mats.goldCore
  );
  g.add(core);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.045, 6, 18),
    mats.goldRing
  );
  ring.rotation.x = Math.PI / 3;
  g.add(ring);

  return g;
}

/**
 * Architectural megastructure rib arch + flanking sci-fi monolith pylons.
 */
export function createSceneryArch(
  mats: MaterialLibrary,
  spanWidth: number
): THREE.Group {
  const group = new THREE.Group();
  const half = spanWidth * 0.5;

  // Towering flanking vertical monolith columns extending into the abyss below
  const colGeo = new THREE.BoxGeometry(1.4, 34, 2.2);
  const leftCol = new THREE.Mesh(colGeo, mats.sceneryMetal);
  leftCol.position.set(-half, 2, 0);
  group.add(leftCol);

  const rightCol = new THREE.Mesh(colGeo, mats.sceneryMetal);
  rightCol.position.set(half, 2, 0);
  group.add(rightCol);

  // Luminous vertical cyan light strips on inner faces
  const stripGeo = new THREE.BoxGeometry(0.18, 22, 0.28);
  const leftStrip = new THREE.Mesh(stripGeo, mats.sceneryAccent);
  leftStrip.position.set(-half + 0.74, 6, 0);
  group.add(leftStrip);

  const rightStrip = new THREE.Mesh(stripGeo, mats.sceneryAccent);
  rightStrip.position.set(half - 0.74, 6, 0);
  group.add(rightStrip);

  // Overhead ribbed conduit beam
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(spanWidth + 1.4, 1.1, 1.8),
    mats.sceneryMetal
  );
  beam.position.set(0, 15.5, 0);
  group.add(beam);

  const ceilingStrip = new THREE.Mesh(
    new THREE.BoxGeometry(spanWidth * 0.7, 0.16, 0.4),
    mats.sceneryAccent
  );
  ceilingStrip.position.set(0, 14.9, 0);
  group.add(ceilingStrip);
  // Facility walls, status displays and suspended debris outside the playable lanes.
  const panelGeo = new THREE.PlaneGeometry(3.8,1.9);
  const wallGeo = new THREE.BoxGeometry(.45,7,9);
  const conduitGeo = new THREE.BoxGeometry(.18,.18,8);
  const debrisGeo = new THREE.DodecahedronGeometry(.55,0);
  for (const side of [-1,1]) {
    const wall = new THREE.Mesh(wallGeo,mats.sceneryMetal);
    wall.position.set(side*(half+.8),3.5,-4); group.add(wall);
    const panel = new THREE.Mesh(panelGeo,mats.facilityPanel);
    panel.rotation.y = -side*Math.PI/2;
    panel.position.set(side*(half+.54),2.9,-3); group.add(panel);
    const conduit = new THREE.Mesh(conduitGeo,mats.sceneryAccent);
    conduit.position.set(side*(half+.5),5.6,-4); group.add(conduit);
    const debris = new THREE.Mesh(debrisGeo,mats.purpleAnchorCore);
    debris.position.set(side*(half-1.2),8,-4);
    debris.rotation.set(.7,side*.8,.5); group.add(debris);
  }
  return group;
}
