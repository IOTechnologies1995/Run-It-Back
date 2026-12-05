import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GameState, WORLD_CONSTANTS } from './types';

export class ViewArms {
  readonly root = new THREE.Group();
  private left = new THREE.Group();
  private right = new THREE.Group();
  private armor = new THREE.MeshStandardMaterial({color:0x101923,metalness:.25,roughness:.72});
  private joint = new THREE.MeshStandardMaterial({color:0x101820,roughness:.8});
  private glow = new THREE.MeshBasicMaterial({color:0x22d3ee,toneMapped:false});
  private dark = new THREE.MeshBasicMaterial({color:0x172631});
  private canvas = document.createElement('canvas');
  private texture: THREE.CanvasTexture;
  private screen: THREE.MeshBasicMaterial;
  private lastDisplay = '';
  private activation = 0;
  private phase = 0;
  private disposed = false;
  private ready = false;
  private inspect = 0;
  constructor() {
    this.canvas.width=256; this.canvas.height=160;
    this.texture=new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace=THREE.SRGBColorSpace;
    this.screen=new THREE.MeshBasicMaterial({map:this.texture,toneMapped:false});
    const mesh=(g:THREE.BufferGeometry,m:THREE.Material,parent:THREE.Group,x:number,y:number,z:number)=>{
      const o=new THREE.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o;
    };
    for(const arm of [this.left,this.right]){
      this.root.add(arm);
    }
    void new GLTFLoader().loadAsync('./subject07/runner.gltf').then(g=>{
      if(this.disposed)return;
      g.scene.updateMatrixWorld(true);
      const body=g.scene.getObjectByName('SuperHero_Male');
      if(!(body instanceof THREE.SkinnedMesh))throw Error('Subject mesh unavailable');
      const geo=body.geometry;
      const pos=geo.getAttribute('position'), normal=geo.getAttribute('normal'), joints=geo.getAttribute('skinIndex'), weights=geo.getAttribute('skinWeight');
      const index=geo.getIndex();
      if(!index||!joints||!weights||!normal)throw Error('Missing skin geometry');
      for(const [side,arm] of [['l',this.left],['r',this.right]] as const){
        const elbow=body.skeleton.bones.find(b=>b.name==='lowerarm_'+side);
        const wrist=body.skeleton.bones.find(b=>b.name==='hand_'+side);
        if(!elbow||!wrist)throw Error('Missing arm bones');
        const e=elbow.getWorldPosition(new THREE.Vector3()), w=wrist.getWorldPosition(new THREE.Vector3());
        const y=w.clone().sub(e).normalize();
        const x=new THREE.Vector3(0,0,1).cross(y).normalize();
        const zz=x.clone().cross(y).normalize();
        const allowed=new Set(body.skeleton.bones.map((b,i)=>({b,i})).filter(({b})=>new RegExp('^(lowerarm|hand|index|middle|ring|pinky|thumb).*_'+side+'$').test(b.name)).map(({i})=>i));
        const belongs=(i:number)=>{let sum=0;for(let k=0;k<4;k++)if(allowed.has(joints.getComponent(i,k)))sum+=weights.getComponent(i,k);return sum>.35;};
        const vertices:number[]=[];
        const v=new THREE.Vector3();
        for(let i=0;i<index.count;i+=3){
          const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)];
          if(!ids.every(belongs))continue;
          for(const id of ids){
            v.fromBufferAttribute(pos,id);body.applyBoneTransform(id,v);body.localToWorld(v);v.sub(w);
            vertices.push(v.dot(x),v.dot(y)+.035,v.dot(zz));
          }
        }
        if(vertices.length<90)throw Error('Arm extraction failed');
        const extracted=new THREE.BufferGeometry();extracted.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));extracted.computeVertexNormals();
        mesh(extracted,this.armor,arm,0,0,0);
        mesh(new THREE.CylinderGeometry(.055,.064,.035,8),this.glow,arm,0,-.025,0);
      }
      this.ready=true;
    }).catch(e=>console.warn('First-person anatomy unavailable',e));
    mesh(new THREE.BoxGeometry(.19,.18,.055),this.dark,this.left,0,-.13,.14);
    mesh(new THREE.PlaneGeometry(.17,.145),this.screen,this.left,0,-.13,.169);
    this.root.visible=false;
  }
  pulse(){this.activation=1.1;}
  reset(){this.activation=0;this.phase=0;this.inspect=0;}
  update(dt:number,state:GameState,reduced:boolean,aspect:number,fov:number,stability:number,energy:number,sliding:boolean,grounded:boolean){
    this.root.visible=this.ready;
    const active=state===GameState.PLAYING;
    if(active)this.phase+=dt*9;
    this.activation=Math.max(0,this.activation-(state===GameState.PAUSED?0:dt));
    const event=state===GameState.REWINDING?'REWIND':state===GameState.SURGING?'SURGE':this.activation>0?'ANCHOR':'SYNC';
    const color=event==='REWIND'?'#c084fc':stability<=25?'#fda4af':'#67e8f9';
    this.glow.color.set(color);
    const height=Math.tan(THREE.MathUtils.degToRad(fov/2))*.95;
    const width=height*aspect;
    const swing=active&&!reduced?Math.sin(this.phase)*.025:0;
    const target=event==='SYNC'?0:1;
    this.inspect=reduced?target:THREE.MathUtils.damp(this.inspect,target,12,dt);
    this.left.position.set(-width*(.65-.25*this.inspect),-height*(.64-.48*this.inspect)+swing*(1-this.inspect),-.95);
    this.right.position.set(width*.73,-height*.85-swing,-.95);
    const scale=Math.min(1,Math.max(.45,width/.36));
    this.left.scale.setScalar(scale);this.right.scale.setScalar(scale);
    this.left.rotation.set(-.75+.75*this.inspect,.12*(1-this.inspect),-.24-.55*this.inspect);
    this.right.rotation.set(-.85+(grounded?0:.12),-.12,.24);
    const pct=Math.ceil(stability), charge=Math.floor(energy);
    const key=[pct,charge,event,color].join(':');
    if(key!==this.lastDisplay){
      this.lastDisplay=key;
      const c=this.canvas.getContext('2d')!;
      c.fillStyle='#07121e';c.fillRect(0,0,256,160);
      c.strokeStyle=color;c.lineWidth=3;c.strokeRect(3,3,250,154);
      c.fillStyle=color;c.font='bold 20px monospace';c.fillText('07 // '+event,12,27);
      c.font='bold 35px monospace';c.fillText(pct+'%',12,69);
      c.fillRect(12,78,232*pct/100,9);
      c.font='18px monospace';c.fillText('TACHYONS '+charge,12,115);
      for(let i=0;i<15;i++){c.fillStyle=charge/WORLD_CONSTANTS.SURGE_COST>=(i+1)/15?color:'#233544';c.fillRect(12+i*15.5,127,12,15);}
      this.texture.needsUpdate=true;
    }
  }
  dispose(){
    this.disposed=true;
    this.root.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose()});
    this.armor.dispose();this.joint.dispose();this.glow.dispose();this.dark.dispose();this.screen.dispose();this.texture.dispose();
    this.root.removeFromParent();
  }
}
