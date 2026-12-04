import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
let subjectAsset: Promise<THREE.Group> | undefined;
function loadSubject(): Promise<THREE.Group> {
  return subjectAsset ??= new GLTFLoader().loadAsync('./subject07/runner.gltf').then(g => g.scene);
}
import { MaterialLibrary } from './materials';
import { ObstacleKind, WORLD_CONSTANTS } from './types';

interface SubjectMotion {
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  current?: THREE.AnimationAction;
  lastTime?: number;
}
const subjectMotion = new WeakMap<THREE.Group, SubjectMotion>();
let motionAsset: Promise<THREE.AnimationClip[]> | undefined;
function loadMotion() {
  return motionAsset ??= new GLTFLoader().loadAsync('./subject07/animations.glb').then(g => g.animations);
}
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

  if (!isEcho) {
    void Promise.all([loadSubject(), loadMotion()]).then(([source, clips]) => {
      const model = clone(source);
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      if (!Number.isFinite(size.y) || size.y < .01) throw new Error('Invalid Subject 07 bounds');
      const scale = 1.9 / size.y;
      model.scale.multiplyScalar(scale);
      model.position.set(-((bounds.min.x+bounds.max.x)/2)*scale,-bounds.min.y*scale,-((bounds.min.z+bounds.max.z)/2)*scale);
      model.rotation.y = Math.PI;
      // Rest-space suit pattern follows the skinned mesh, not world coordinates.
      model.traverse(obj => {
        if (!(obj instanceof THREE.Mesh) || obj.name !== 'SuperHero_Male') return;
        const suit = new THREE.MeshStandardMaterial({color:0x202b35,metalness:.42,roughness:.58});
        suit.onBeforeCompile = shader => {
          shader.vertexShader = 'varying vec3 vSuitRest;\n' + shader.vertexShader;
          shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSuitRest = position;');
          shader.fragmentShader = 'varying vec3 vSuitRest;\n' + shader.fragmentShader;
          shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
            vec3 p = vSuitRest;
            float x = abs(p.x);
            float y = p.y;
            float seam = 1.0-smoothstep(.008,.016,abs(x-.14));
            float torso = step(.94,y)*(1.0-step(1.48,y))*(1.0-step(.30,x));
            float leg = step(.10,y)*(1.0-step(.87,y));
            float arm = step(.34,x)*step(1.20,y)*(1.0-step(1.52,y));
            float cuff = arm*(1.0-smoothstep(.012,.023,abs(x-.73)));
            float shoulder = arm*(1.0-smoothstep(.012,.023,abs(x-.38)));
            float legLine = leg*(1.0-smoothstep(.008,.017,abs(x-.105)));
            float ring = (1.0-smoothstep(.009,.018,abs(length(vec2(p.x,y-1.29))-.105)))*step(.045,abs(p.z));
            float circuit = clamp(seam*torso+legLine+cuff+shoulder+ring,0.0,1.0);
            float panel = step(.12,x)*step(1.02,y)*(1.0-step(1.43,y));
            diffuseColor.rgb = mix(vec3(.025,.038,.052),vec3(.085,.12,.15),panel);
            diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.015,.55,.68),circuit);
          `);
          shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.01,.32,.42)*circuit;');
        };
        suit.customProgramCacheKey = () => 'subject07-suit-v1';
        obj.material = suit;
      });
      const mixer = new THREE.AnimationMixer(model);
      const actions = new Map<string, THREE.AnimationAction>();
      const bones = new Set<string>();
      model.traverse(o => { if (o instanceof THREE.Bone) bones.add(o.name); });
      for (const clip of clips) {
        const tracks = clip.tracks.filter(t => {
          const binding = THREE.PropertyBinding.parseTrackName(t.name);
          return binding.propertyName === 'quaternion' && bones.has(binding.nodeName ?? '');
        });
        if (tracks.length) actions.set(clip.name.toLowerCase(), mixer.clipAction(new THREE.AnimationClip(clip.name, clip.duration, tracks)));
      }
      const run = [...actions.entries()].find(([name]) => /sprint|jog.*fwd|run.*fwd/.test(name))?.[1];
      if (!run) throw new Error('No compatible locomotion clip');
      run.play();
      subjectMotion.set(bodyPivot, {mixer, actions, current:run});
      for (const child of bodyPivot.children) child.visible = false;
      bodyPivot.add(model);
    }).catch(error => console.warn('Subject 07 unavailable; retaining fallback runner', error));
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
  const motion = subjectMotion.get(rig.bodyPivot);
  if (motion) {
    const find = (pattern: RegExp) => [...motion.actions.entries()].find(([name]) => pattern.test(name))?.[1];
    const run = find(/sprint|jog.*fwd|run.*fwd/);
    const next = (isSliding ? find(/slide|crouch.*fwd/) : !isGrounded ? find(/jump.*loop|jump.*start/) : stumbleTimer > 0 ? find(/hit.*chest|stumble/) : run) ?? run;
    if (next && next !== motion.current) {
      next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).fadeIn(.12).play();
      motion.current?.fadeOut(.12);
      motion.current = next;
    }
    const dt = motion.lastTime === undefined ? 0 : Math.max(0, Math.min(.05, elapsedTime-motion.lastTime));
    motion.lastTime = elapsedTime;
    motion.mixer.update(dt);
    rig.bodyPivot.position.y = 0;
    rig.bodyPivot.rotation.set(0,0,0);
  } else if (isSliding) {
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
export function createObstacleMesh(kind: ObstacleKind, mats: MaterialLibrary): THREE.Group {
  const group = new THREE.Group();
  const w = WORLD_CONSTANTS.LANE_WIDTH - .32;
  const low = kind === ObstacleKind.STUMBLE_BARRIER;
  const overhead = kind === ObstacleKind.OVERHEAD_GATE;
  const height = low ? .85 : overhead ? 1.05 : 2.45;
  const center = low ? .425 : overhead ? 2 : 1.225;
  const wave = new THREE.Mesh(new THREE.PlaneGeometry(w,height,12,8),low?mats.rippleStumble:mats.rippleWave);
  wave.position.set(0,center,0); group.add(wave);
  return group;
}

export function createCollectibleMesh(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(.24,12,8),mats.goldCore);
  g.add(core);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(.40,12,8),mats.plasmaHalo);
  g.add(halo);
  return g;
}

export function createSceneryArch(mats: MaterialLibrary, spanWidth: number): THREE.Group {
  const group = new THREE.Group();
  const half=spanWidth*.5, len=WORLD_CONSTANTS.SEGMENT_LENGTH;
  const box=(w:number,h:number,d:number,x:number,y:number,z:number,mat:THREE.Material,parent:THREE.Group)=>{
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);parent.add(m);return m;
  };
  // Extruded chamfered equipment housings, with a recessed face and integrated trim.
  const housing=(w:number,h:number,d:number,x:number,y:number,z:number,side:number,parent:THREE.Group)=>{
    const c=Math.min(w,h)*.13;
    const shape=new THREE.Shape();shape.moveTo(-w/2+c,-h/2);shape.lineTo(w/2-c,-h/2);shape.lineTo(w/2,-h/2+c);shape.lineTo(w/2,h/2-c);shape.lineTo(w/2-c,h/2);shape.lineTo(-w/2+c,h/2);shape.lineTo(-w/2,h/2-c);shape.lineTo(-w/2,-h/2+c);shape.closePath();
    const geo=new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:true,bevelSize:.06,bevelThickness:.06,bevelSegments:1,steps:1});
    geo.translate(0,0,-d/2);
    const m=new THREE.Mesh(geo,mats.sceneryMetal);m.rotation.y=-side*Math.PI/2;m.position.set(x,y,z);parent.add(m);
  };
  const lab=new THREE.Group();lab.name='laboratory';group.add(lab);
  const data=new THREE.Group();data.name='dataCenter';group.add(data);
  const reactor=new THREE.Group();reactor.name='reactor';group.add(reactor);
  for(const side of [-1,1]){
    const x=side*(half+5.5), face=x-side*1.2;
    box(1,15,len,x+side*3,5,0,mats.sceneryMetal,group);
    box(6,.45,len,x,-2.4,0,mats.deckMetalTrim,group);
    for(const z of [-len*.25,len*.25]){
      housing(len*.47,9,1.3,x+side*2,3.5,z,side,group);
      box(.13,7.6,len*.40,x+side*1.22,3.5,z,mats.deckMetalTrim,group);
      box(.15,.16,len*.38,x+side*1.1,7.1,z,mats.cyanSubtleGlow,group);
      box(.15,.16,len*.38,x+side*1.1,-.1,z,mats.cyanSubtleGlow,group);
      for(let k=0;k<4;k++)box(.18,.16,len*.26,x+side*1.05,1.2+k*.35,z,mats.sceneryMetal,group);
    }
    box(5,.6,len,x,9,0,mats.deckMetalTrim,group);
    box(.12,.12,len,x-side*2.4,8.6,0,mats.cyanSubtleGlow,group);
    for(const z of [-6,6]){
      housing(3.5,2.5,2.1,x,.1,z,side,lab);
      box(2.6,.18,3.8,x,1.5,z,mats.deckMetalTrim,lab);
      const screen=new THREE.Mesh(new THREE.PlaneGeometry(2.6,1.5),mats.facilityPanel);screen.rotation.y=-side*Math.PI/2;screen.position.set(face,2.5,z);lab.add(screen);
      box(.15,.1,2.6,face,1.6,z,mats.cyanSubtleGlow,lab);
      housing(4.2,6.5,2.2,x,2,z,side,data);
      for(let k=0;k<6;k++){
        box(.16,.65,3.6,face, -.3+k*.86,z,mats.deckMetalTrim,data);
        box(.19,.08,2.9,face-side*.12,-.3+k*.86,z,mats.cyanSubtleGlow,data);
      }
    }
    const core=new THREE.Mesh(new THREE.CylinderGeometry(1.15,1.15,7,20),mats.purpleAnchorCore);core.position.set(x,3,0);reactor.add(core);
    for(const y of [-1,7]){
      const cap=new THREE.Mesh(new THREE.CylinderGeometry(2.15,1.7,1.2,12),mats.deckMetalTrim);cap.position.set(x,y,0);reactor.add(cap);
    }
    for(const y of [0,2.5,5.5]){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(1.85,.18,6,24),mats.deckMetalTrim);ring.rotation.x=Math.PI/2;ring.position.set(x,y,0);reactor.add(ring);
    }
    for(let k=0;k<6;k++){
      const a=k*Math.PI/3;
      const px=x+Math.cos(a)*1.85,pz=Math.sin(a)*1.85;
      box(.28,7.6,.28,px,3,pz,mats.deckMetalTrim,reactor);
      box(.08,6.5,.08,px,3,pz+.17,mats.cyanSubtleGlow,reactor);
    }
  }
  const fracture=new THREE.Mesh(new THREE.DodecahedronGeometry(.65,0),mats.purpleAnchorCore);
  fracture.name='fracture';fracture.position.set(half+2,4.8,-4);group.add(fracture);
  return group;
}
