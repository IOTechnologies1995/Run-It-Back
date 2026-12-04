import * as THREE from 'three';

export interface MaterialLibrary {
  facilityPanel: THREE.MeshStandardMaterial;
  plasmaHalo: THREE.ShaderMaterial;
  rippleWave: THREE.ShaderMaterial;
  rippleStumble: THREE.ShaderMaterial;
  railHalo: THREE.MeshBasicMaterial;
  deckMain: THREE.MeshStandardMaterial;
  deckFork: THREE.MeshStandardMaterial;
  deckMetalTrim: THREE.MeshStandardMaterial;
  cyanGlow: THREE.MeshStandardMaterial;
  cyanSubtleGlow: THREE.MeshStandardMaterial;
  goldCore: THREE.MeshStandardMaterial;
  goldRing: THREE.MeshStandardMaterial;
  purpleAnchorCore: THREE.MeshStandardMaterial;
  purpleAnchorRing: THREE.MeshBasicMaterial;
  stumbleBody: THREE.MeshStandardMaterial;
  stumbleGlow: THREE.MeshStandardMaterial;
  hazardBody: THREE.MeshStandardMaterial;
  hazardLaser: THREE.MeshStandardMaterial;
  runnerArmor: THREE.MeshStandardMaterial;
  runnerJoint: THREE.MeshStandardMaterial;
  runnerAccent: THREE.MeshStandardMaterial;
  echoBody: THREE.MeshStandardMaterial;
  echoWire: THREE.MeshBasicMaterial;
  echoGlow: THREE.MeshBasicMaterial;
  sceneryMetal: THREE.MeshStandardMaterial;
  sceneryAccent: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  dispose: () => void;
}

function createDeckTexture(isFork: boolean, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Dark metallic brushed base
  ctx.fillStyle = '#061a30';
  ctx.fillRect(0, 0, 512, 512);

  // Brushed directional grain
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 240; i++) {
    const x = (i * 19) % 512;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  // Metallic plate seams
  ctx.strokeStyle = 'rgba(40, 180, 230, 0.35)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Luminous cyan outer edge strips
  ctx.fillStyle = '#75eaff';
  ctx.fillRect(8, 0, 10, 512);
  ctx.fillRect(494, 0, 10, 512);

  // Subtle cyan lane dividers (3 lanes across 512px)
  const lane1 = Math.round(512 / 3);
  const lane2 = Math.round((512 * 2) / 3);
  ctx.fillStyle = 'rgba(34, 211, 238, 0.55)';
  for (let y = 10; y < 512; y += 44) {
    ctx.fillRect(lane1 - 2, y, 4, 24);
    ctx.fillRect(lane2 - 2, y, 4, 24);
  }

  // Center directional chevrons for high-speed flow or fork guidance
  if (isFork) {
    ctx.strokeStyle = '#ffe45c';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let row = 0; row < 4; row++) {
      const cy = 70 + row * 120;
      // Left arrow
      ctx.beginPath();
      ctx.moveTo(190, cy + 28);
      ctx.lineTo(120, cy);
      ctx.lineTo(190, cy - 28);
      ctx.stroke();
      // Right arrow
      ctx.beginPath();
      ctx.moveTo(322, cy + 28);
      ctx.lineTo(392, cy);
      ctx.lineTo(322, cy - 28);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = 'rgba(255, 225, 75, 0.85)';
    ctx.lineWidth = 10;
    for (let row = 0; row < 4; row++) {
      const cy = 64 + row * 128;
      ctx.beginPath();
      ctx.moveTo(210, cy + 20);
      ctx.lineTo(256, cy - 10);
      ctx.lineTo(302, cy + 20);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.anisotropy = maxAniso;
  return tex;
}

function createHazardStripeTexture(
  primary: string,
  secondary: string,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = secondary;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = primary;
  for (let i = -256; i < 512; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 24, 0);
    ctx.lineTo(i - 104, 256);
    ctx.lineTo(i - 128, 256);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMaterialLibrary(
  renderer: THREE.WebGLRenderer
): MaterialLibrary {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const deckTex = createDeckTexture(false, maxAniso);
  const forkTex = createDeckTexture(true, maxAniso);
  const amberStripeTex = createHazardStripeTexture('#f59e0b', '#1c1917', maxAniso);
  const crimsonStripeTex = createHazardStripeTexture('#dc2626', '#140c14', maxAniso);
  const shadowTex = createContactShadowTexture();

  const panelCanvas = document.createElement('canvas');
  panelCanvas.width = 512; panelCanvas.height = 256;
  const pc = panelCanvas.getContext('2d')!;
  pc.fillStyle = '#172532'; pc.fillRect(0,0,512,256);
  pc.strokeStyle = '#435767'; pc.lineWidth = 3; pc.strokeRect(8,8,496,240);
  pc.fillStyle = '#07141e'; pc.fillRect(20,20,300,216);
  pc.fillStyle = '#38bdf8'; pc.font = 'bold 24px monospace'; pc.fillText('RECURSION',34,54);
  pc.font = '16px monospace'; pc.fillText('SUBJECT 07',34,88);
  pc.fillStyle = '#ff766b'; pc.fillText('CONTAINMENT FAILED',34,116);
  pc.fillStyle = '#9db9c6'; pc.fillText('TIMELINE UNSTABLE',34,144);
  pc.strokeStyle = '#22d3ee'; pc.beginPath(); pc.moveTo(34,196);
  for(let i=0;i<24;i++) pc.lineTo(34+i*11,196+Math.sin(i*2.7)*15);
  pc.stroke();
  for(let i=0;i<8;i++){pc.fillStyle=i%3===0?'#e9a64b':'#405767';pc.fillRect(345,25+i*26,140,12);}
  const panelTex = new THREE.CanvasTexture(panelCanvas);
  panelTex.colorSpace = THREE.SRGBColorSpace;
  const facilityPanel = new THREE.MeshStandardMaterial({map:panelTex,emissiveMap:panelTex,emissive:new THREE.Color('#ffffff'),emissiveIntensity:.45,roughness:.65});
  const textures = [
    panelTex,
    deckTex,
    forkTex,
    amberStripeTex,
    crimsonStripeTex,
    shadowTex,
  ];

  const deckMain = new THREE.MeshStandardMaterial({
    map: deckTex, emissiveMap: deckTex,
    transparent: true, opacity: .78, emissive: new THREE.Color('#ffffff'), emissiveIntensity: .85,
    metalness: .35, roughness: .13,
  });

  const deckFork = new THREE.MeshStandardMaterial({
    map: forkTex, emissiveMap: forkTex,
    transparent: true, opacity: .78,
    metalness: .35, roughness: .13,
    emissive: new THREE.Color('#ffffff'), emissiveIntensity: .85,
  });

  const deckMetalTrim = new THREE.MeshStandardMaterial({
    color: '#101c2a',
    metalness: 0.86,
    roughness: 0.28,
  });

  const cyanGlow = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: new THREE.Color('#06b6d4'),
    emissiveIntensity: 2.0,
    metalness: 0.2,
    roughness: 0.18,
  });

  const cyanSubtleGlow = new THREE.MeshStandardMaterial({
    color: '#0e7490',
    emissive: new THREE.Color('#0891b2'),
    emissiveIntensity: 0.9,
    metalness: 0.4,
    roughness: 0.35,
  });

  const goldCore = new THREE.MeshStandardMaterial({
    color: '#fff2b0',
    emissive: new THREE.Color('#ffad20'),
    emissiveIntensity: 2.2,
    metalness: 0.15,
    roughness: 0.14,
  });

  const goldRing = new THREE.MeshStandardMaterial({
    color: '#fde68a',
    emissive: new THREE.Color('#b45309'),
    emissiveIntensity: 0.35,
    metalness: 0.85,
    roughness: 0.22,
  });

  const purpleAnchorCore = new THREE.MeshStandardMaterial({
    color: '#c084fc',
    emissive: new THREE.Color('#9333ea'),
    emissiveIntensity: 2.2,
    metalness: 0.35,
    roughness: 0.15,
    transparent: true,
    opacity: 0.92,
  });

  const purpleAnchorRing = new THREE.MeshBasicMaterial({
    color: '#d8b4fe',
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const stumbleBody = new THREE.MeshStandardMaterial({
    map: amberStripeTex,
    metalness: 0.55,
    roughness: 0.42,
  });

  const stumbleGlow = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 1.7,
    metalness: 0.25,
    roughness: 0.2,
  });

  const hazardBody = new THREE.MeshStandardMaterial({
    map: crimsonStripeTex,
    metalness: 0.78,
    roughness: 0.3,
  });

  const hazardLaser = new THREE.MeshStandardMaterial({
    color: '#ff3b5c',
    emissive: new THREE.Color('#ef4444'),
    emissiveIntensity: 2.4,
    metalness: 0.15,
    roughness: 0.12,
  });

  const runnerArmor = new THREE.MeshStandardMaterial({
    color: '#354653',
    metalness: 0.78,
    roughness: 0.24,
  });

  const runnerJoint = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.45,
    roughness: 0.58,
  });

  const runnerAccent = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: new THREE.Color('#06b6d4'),
    emissiveIntensity: 2.1,
    metalness: 0.2,
    roughness: 0.15,
  });

  const echoBody = new THREE.MeshStandardMaterial({
    color: '#ff2a4d',
    emissive: new THREE.Color('#dc2626'),
    emissiveIntensity: 1.65,
    metalness: 0.35,
    roughness: 0.25,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });

  const echoWire = new THREE.MeshBasicMaterial({
    color: '#ff6b81',
    wireframe: true,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });

  const echoGlow = new THREE.MeshBasicMaterial({
    color: '#ff1f44',
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const sceneryMetal = new THREE.MeshStandardMaterial({
    color: '#030811',
    metalness: .15,
    roughness: .75,
  });

  const sceneryAccent = new THREE.MeshStandardMaterial({
    color: '#0891b2',
    emissive: new THREE.Color('#06b6d4'),
    emissiveIntensity: 1.15,
    metalness: 0.3,
    roughness: 0.3,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.65,
  });

  const plasmaHalo = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    uniforms:{time:{value:0}},
    vertexShader:`varying vec3 n; varying vec3 v; void main(){vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`,
    fragmentShader:`uniform float time; varying vec3 n; varying vec3 v; void main(){float rim=pow(1.-abs(dot(normalize(n),normalize(v))),1.5);float pulse=.7+.3*sin(time*5.+n.y*12.);gl_FragColor=vec4(1.,.48,.08,rim*pulse*.8);}`
  });
  const makeRipple = (color: string) => new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    uniforms:{time:{value:0},tint:{value:new THREE.Color(color)}},
    vertexShader:`uniform float time; varying vec2 p; void main(){p=uv*2.-1.;vec3 q=position;q.z+=.13*sin(p.x*7.+p.y*4.+time*3.)+.07*sin(p.y*11.-time*4.);gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);}`,
    fragmentShader:`uniform float time;uniform vec3 tint;varying vec2 p;
    void main(){
      float edge=1.-smoothstep(.72,1.,abs(p.x)+.07*sin(p.y*13.+time*3.));
      edge*=1.-smoothstep(.78,1.,abs(p.y));
      float f=0.;
      for(int i=0;i<5;i++){
        float k=float(i);float y=-.72+k*.36;
        float wave=y+.14*sin(p.x*6.+time*2.+k*2.)+.06*sin(p.x*17.-time*4.+k);
        f+=exp(-abs(p.y-wave)*48.);
      }
      float haze=.12+.08*sin(p.x*9.+p.y*13.-time*3.);
      gl_FragColor=vec4(mix(tint,vec3(1.),clamp(f*.55,0.,.65)),edge*clamp(haze+f*.65,0.,.85));
    }`
  });
  const rippleWave=makeRipple('#ff365c');
  const rippleStumble=makeRipple('#ffcc36');
  const railHalo = new THREE.MeshBasicMaterial({color:'#13bfff',transparent:true,opacity:.12,depthWrite:false,blending:THREE.AdditiveBlending});
  const allMaterials: THREE.Material[] = [
    railHalo,
    plasmaHalo,rippleWave,rippleStumble,
    facilityPanel,
    deckMain,
    deckFork,
    deckMetalTrim,
    cyanGlow,
    cyanSubtleGlow,
    goldCore,
    goldRing,
    purpleAnchorCore,
    purpleAnchorRing,
    stumbleBody,
    stumbleGlow,
    hazardBody,
    hazardLaser,
    runnerArmor,
    runnerJoint,
    runnerAccent,
    echoBody,
    echoWire,
    echoGlow,
    sceneryMetal,
    sceneryAccent,
    contactShadow,
  ];

  return {
    railHalo,
    plasmaHalo,rippleWave,rippleStumble,
    facilityPanel,
    deckMain,
    deckFork,
    deckMetalTrim,
    cyanGlow,
    cyanSubtleGlow,
    goldCore,
    goldRing,
    purpleAnchorCore,
    purpleAnchorRing,
    stumbleBody,
    stumbleGlow,
    hazardBody,
    hazardLaser,
    runnerArmor,
    runnerJoint,
    runnerAccent,
    echoBody,
    echoWire,
    echoGlow,
    sceneryMetal,
    sceneryAccent,
    contactShadow,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
