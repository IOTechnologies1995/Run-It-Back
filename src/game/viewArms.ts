import * as THREE from 'three';
import { GameState, WORLD_CONSTANTS } from './types';

export class ViewArms {
  readonly root = new THREE.Group();
  private left = new THREE.Group();
  private right = new THREE.Group();
  private armor = new THREE.MeshStandardMaterial({color:0x253443,metalness:.5,roughness:.48});
  private joint = new THREE.MeshStandardMaterial({color:0x101820,roughness:.8});
  private glow = new THREE.MeshBasicMaterial({color:0x22d3ee,toneMapped:false});
  private dark = new THREE.MeshBasicMaterial({color:0x172631});
  private canvas = document.createElement('canvas');
  private texture: THREE.CanvasTexture;
  private screen: THREE.MeshBasicMaterial;
  private lastDisplay = '';
  private activation = 0;
  private phase = 0;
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
      mesh(new THREE.CapsuleGeometry(.072,.26,4,8),this.joint,arm,0,-.13,.04);
      mesh(new THREE.CylinderGeometry(.082,.10,.25,6),this.armor,arm,0,-.10,.04);
      mesh(new THREE.BoxGeometry(.14,.17,.13),this.armor,arm,0,.105,.02);
      for(let i=0;i<4;i++)mesh(new THREE.CapsuleGeometry(.018,.055,3,5),this.joint,arm,(i-1.5)*.034,.19,.015);
      mesh(new THREE.CapsuleGeometry(.024,.065,3,5),this.armor,arm,arm===this.left?.075:-.075,.09,-.015);
      mesh(new THREE.BoxGeometry(.15,.025,.15),this.glow,arm,0,-.02,.04);
    }
    mesh(new THREE.BoxGeometry(.19,.18,.055),this.dark,this.left,0,-.13,.14);
    mesh(new THREE.PlaneGeometry(.17,.145),this.screen,this.left,0,-.13,.169);
    this.root.visible=false;
  }
  pulse(){this.activation=.65;}
  reset(){this.activation=0;this.phase=0;}
  update(dt:number,state:GameState,reduced:boolean,aspect:number,fov:number,stability:number,energy:number,sliding:boolean,grounded:boolean){
    const active=state===GameState.PLAYING;
    if(active)this.phase+=dt*9;
    this.activation=Math.max(0,this.activation-(state===GameState.PAUSED?0:dt));
    const event=state===GameState.REWINDING?'REWIND':state===GameState.SURGING?'SURGE':this.activation>0?'ANCHOR':'SYNC';
    const color=event==='REWIND'?'#c084fc':stability<=25?'#fda4af':'#67e8f9';
    this.glow.color.set(color);
    const height=Math.tan(THREE.MathUtils.degToRad(fov/2))*.95;
    const width=height*aspect;
    const swing=active&&!reduced?Math.sin(this.phase)*.045:0;
    const raise=!reduced&&event!=='SYNC'? .13:0;
    this.left.position.set(-width*.58,-height*.86+raise+swing,-.95);
    this.right.position.set(width*.68,-height*.92-swing,-.95);
    const scale=Math.min(1,Math.max(.45,width/.36));
    this.left.scale.setScalar(scale);this.right.scale.setScalar(scale);
    this.left.rotation.set(-.45+(sliding?-.15:0),.12,-.24);
    this.right.rotation.set(-.55+(grounded?0:.12),-.12,.24);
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
    this.root.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose()});
    this.armor.dispose();this.joint.dispose();this.glow.dispose();this.dark.dispose();this.screen.dispose();this.texture.dispose();
    this.root.removeFromParent();
  }
}
