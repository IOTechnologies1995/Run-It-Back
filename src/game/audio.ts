// Original, offline-rendered sound assets. No network or third-party samples.
type Cue='swipe'|'jump'|'slide'|'coin'|'anchor'|'rewind'|'surge'|'heart'|'stumble'|'death'|'paradox'|'ambient0'|'ambient1'|'ambient2';
const durations:Record<Cue,number>={swipe:.23,jump:.38,slide:.48,coin:.55,anchor:.85,rewind:1.15,surge:1.3,heart:.24,stumble:.55,death:1.6,paradox:1.8,ambient0:4,ambient1:4,ambient2:4};
export class SoundEngine {
 private ctx:AudioContext|null=null;
 private master:GainNode|null=null;
 private output:GainNode|null=null;
 private ambienceBus:GainNode|null=null;
 private echoBus:GainNode|null=null;
 private masterVolume=1;
 private ambienceVolume=1;
 private echoVolume=1;
 public configureMixer(master:number,ambience:number,echo:number):void{
  this.masterVolume=master;this.ambienceVolume=ambience;this.echoVolume=echo;
  if(this.ctx){const t=this.ctx.currentTime;this.output?.gain.setTargetAtTime(master,t,.05);this.ambienceBus?.gain.setTargetAtTime(this.enabled?ambience:0,t,.05);this.echoBus?.gain.setTargetAtTime(this.enabled?echo*.42:0,t,.05);}
 }
 private musicVolume=.45;
 private musicBus:GainNode|null=null;
 private musicLayers:{source:AudioBufferSourceNode,gain:GainNode}[]=[];
 private musicBuffers:AudioBuffer[]=[];
 private lastMusicMix='';
 public configureMusic(volume:number):void{
  this.musicVolume=Math.max(0,Math.min(1,volume));
  if(this.musicBus&&this.ctx)this.musicBus.gain.setTargetAtTime(this.musicVolume*.95,this.ctx.currentTime,.15);
 }
 private renderMusic(layer:number):AudioBuffer{
  const rate=24000,beat=.5,seconds=64,n=rate*seconds;
  const b=this.ctx!.createBuffer(1,n,rate),out=b.getChannelData(0);
  const roots=[55,55,43.6535,49,55,65.406,43.6535,49,36.708,43.6535,55,49,55,43.6535,36.708,49], intervals=[0,3,7,12,7,3,10,7];
  for(let i=0;i<n;i++){
   const t=i/rate,bar=Math.floor(t/4),root=roots[bar],p=t%beat,q=t%.25;
   const sin=(f:number)=>Math.sin(2*Math.PI*f*t);
   const env=Math.min(1,p/.018)*Math.exp(-p*7);
   const fade=Math.min(1,(t%4)/.12,(4-t%4)/.12);
   let v=0;
   if(layer===0||layer===3){
    const phrase=Math.floor(t/2)%8, melody=[0,7,12,10,7,3,5,7][phrase],f=root*4*Math.pow(2,melody/12),m=t%2;
    v=fade*(sin(root)*.12+sin(root*1.5)*.07+sin(root*2.3784)*.045+sin(root*4)*.025)+ (sin(f)*.07+sin(f*1.002)*.035)*Math.min(1,m/.22,(2-m)/.4);
   }
   if(layer===3){const m=t%1,f=root*4*Math.pow(2,intervals[Math.floor(t/.5)%8]/12);v=fade*(sin(root*2)*.09+sin(root*3)*.06)+sin(f)*.12*Math.min(1,m/.04)*Math.exp(-m*3);}
   if(layer===1)v=env*(sin(root*(Math.floor(t/beat)%4===3?1.5:1))*.19+sin(root*2)*.055)+ (Math.floor(t/beat)%8===7?.045:.12)*Math.sin(2*Math.PI*(48*p+5*(1-Math.exp(-p*35))))*Math.exp(-p*19)*Math.min(1,p/.005);
   if(layer===2){const f=root*4*Math.pow(2,intervals[Math.floor(t/.25)%8]/12);v=(sin(f)*.08+sin(f*2)*.025)*Math.min(1,q/.012)*Math.exp(-q*12);}
   out[i]=v*Math.min(1,t/.015,(seconds-t)/.015);
  }return b;
 }
 public setMusic(momentum:number,threat:number,menu=false):void{
  const c=this.ctx;if(!c||!this.musicBus||c.state!=='running')return;
  if(this.musicVolume<=.001){this.stopMusic();return;}
  if(!this.musicLayers.length){
   if(!this.musicBuffers.length)this.musicBuffers=[0,1,2,3].map(i=>this.renderMusic(i));
   const start=c.currentTime+.03;
   this.musicLayers=this.musicBuffers.map(buffer=>{const source=c.createBufferSource(),gain=c.createGain();source.buffer=buffer;source.loop=true;gain.gain.value=0;source.connect(gain).connect(this.musicBus!);source.start(start);return {source,gain};});
  }
  const mix=[menu?.75:0,menu?0:Math.max(0,Math.min(1,momentum)),menu?0:Math.max(0,Math.min(1,threat)),menu?0:.85];
  const key=mix.map(v=>v.toFixed(2)).join(',');if(key===this.lastMusicMix)return;this.lastMusicMix=key;
  mix.forEach((v,i)=>{const g=this.musicLayers[i].gain.gain;g.cancelScheduledValues(c.currentTime);g.setTargetAtTime(v,c.currentTime,.22);});
 }
 public stopMusic():void{for(const {source,gain} of this.musicLayers){try{source.stop();}catch{}source.disconnect();gain.disconnect();}this.musicLayers=[];this.lastMusicMix='';}
 private enabled=true;
 private volume=.75;
 private buffers=new Map<Cue,AudioBuffer>();
 private ambient:AudioBufferSourceNode|null=null;
 private ambientGain:GainNode|null=null;
 private sector=-1;
 private voices=new Set<AudioBufferSourceNode>();
 public configure(enabled:boolean,volume:number):void{
  this.enabled=enabled;this.volume=Math.max(0,Math.min(1,volume));
  if(this.master&&this.ctx)this.master.gain.setTargetAtTime(enabled?this.volume*.42:0,this.ctx.currentTime,.025);
  this.configureMixer(this.masterVolume,this.ambienceVolume,this.echoVolume);
  if(!enabled)this.stopAmbience();
 }
 public unlock():void{
  if(!this.enabled&&this.musicVolume<=.001)return;
  try{
   if(!this.ctx){
    const C=window.AudioContext||(window as unknown as {webkitAudioContext:typeof AudioContext}).webkitAudioContext;
    if(!C)return;
    this.ctx=new C();this.master=this.ctx.createGain();this.master.gain.value=this.enabled?this.volume*.42:0;
    const limiter=this.ctx.createDynamicsCompressor();limiter.threshold.value=-9;limiter.ratio.value=4;limiter.knee.value=6;
    this.output=this.ctx.createGain();this.output.gain.value=this.masterVolume;
    limiter.connect(this.output).connect(this.ctx.destination);
    this.master.connect(limiter);
    this.ambienceBus=this.ctx.createGain();this.ambienceBus.gain.value=this.enabled?this.ambienceVolume:0;this.ambienceBus.connect(limiter);
    this.echoBus=this.ctx.createGain();this.echoBus.gain.value=this.enabled?this.echoVolume*.42:0;this.echoBus.connect(limiter);
    this.musicBus=this.ctx.createGain();this.musicBus.gain.value=this.musicVolume*.95;this.musicBus.connect(limiter);
    for(const key of Object.keys(durations) as Cue[])this.buffers.set(key,this.render(key));
   }
   if(this.ctx.state==='suspended')void this.ctx.resume().catch(()=>{});
  }catch{}
 }
 private render(key:Cue):AudioBuffer{
  const rate=32000,d=durations[key],n=Math.ceil(rate*d),b=this.ctx!.createBuffer(1,n,rate),out=b.getChannelData(0);
  let seed=137+key.length*19,low=0,slow=0,phase=0;
  for(let i=0;i<n;i++){
   const t=i/rate,u=t/d;
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   const noise=seed/2147483648-1;low+=.045*(noise-low);slow+=.008*(noise-slow);
   const sin=(f:number)=>Math.sin(2*Math.PI*f*t);
   const decay=(k:number)=>Math.exp(-k*t);
   const attack=Math.min(1,t/.025),tail=Math.min(1,(d-t)/.055);
   let v=0;
   switch(key){
    case 'swipe':phase+=2*Math.PI*(220-140*u)/rate;v=(Math.sin(phase)*.09+low*.16)*Math.sin(Math.PI*u);break;
    case 'jump':v=low*.12*decay(6)+sin(86)*.19*decay(12)+(noise-low)*.008*decay(8);break;
    case 'slide':v=(noise-low)*.012*(1-u)+low*.18*Math.sin(Math.PI*u)+sin(137)*.05*decay(5);break;
    case 'coin':v=(sin(880)*.10+sin(1327)*.07+sin(2071)*.035)*decay(10)+low*.14*decay(17);break;
    case 'anchor':v=(sin(92)*.23+sin(184)*.08+sin(277)*.06)*decay(3)+low*.28*decay(7);break;
    case 'rewind':phase+=2*Math.PI*(90+550*u*u)/rate;v=(Math.sin(phase)*.13+low*.12)*Math.sin(Math.PI*u)+sin(52)*.15*Math.sin(Math.PI*u);break;
    case 'surge':{const hit=Math.max(0,t-.72);phase+=2*Math.PI*(45+250*u*u)/rate;v=(low*.15+Math.sin(phase)*.12)*Math.sin(Math.PI*Math.min(1,t/.85))+(t>.72?(sin(63)*.36+low*.12)*Math.exp(-8*hit):0);break;}
    case 'heart':v=(sin(67)*.32+sin(113)*.12+low*.04)*decay(19);break;
    case 'stumble':v=(low*.18+sin(72)*.28+(noise-low)*.012)*decay(9);break;
    case 'death':case 'paradox':v=(low*.6+sin(48)*.25+sin(key==='paradox'?73:96)*.12)*decay(2.8);break;
    default:{const s=Number(key.slice(-1));v=sin(45+s*10)*.08+sin(90+s*20)*.035+slow*.12+low*.015;break;}
   }
   out[i]=v*attack*tail;
  }
  return b;
 }
 private play(key:Cue,level=1,delay=0):void{
  const c=this.ctx,b=this.buffers.get(key);if(!this.enabled||!c||!b||!this.master||c.state!=='running'||(key==='heart'?this.echoVolume:this.volume)<=.001)return;
  if(this.voices.size>=20)return;
  const s=c.createBufferSource(),g=c.createGain();s.buffer=b;g.gain.value=level*(key==='heart'?1.25:key==='coin'||key==='swipe'?.65:1);s.connect(g).connect(key==='heart'?(this.echoBus??this.master):this.master);this.voices.add(s);
  s.onended=()=>{this.voices.delete(s);s.disconnect();g.disconnect();};s.start(c.currentTime+delay);
 }
 public setAmbience(sector:number):void{
  if(!this.enabled||!this.ctx||!this.master||this.ctx.state!=='running')return;
  if(this.sector===sector&&this.ambient)return;
  this.stopAmbience();const c=this.ctx,b=this.buffers.get(('ambient'+sector) as Cue);if(!b)return;
  const s=c.createBufferSource(),g=c.createGain();s.buffer=b;s.loop=true;g.gain.value=0;g.gain.linearRampToValueAtTime(.09,c.currentTime+.5);s.connect(g).connect(this.ambienceBus??this.master);s.start();this.ambient=s;this.ambientGain=g;this.sector=sector;
 }
 public stopAmbience():void{
  if(this.ambient&&this.ctx&&this.ambientGain){const s=this.ambient,g=this.ambientGain,t=this.ctx.currentTime;g.gain.cancelScheduledValues(t);g.gain.setTargetAtTime(0,t,.08);s.onended=()=>{s.disconnect();g.disconnect();};try{s.stop(t+.35);}catch{}}
  this.ambient=null;this.ambientGain=null;this.sector=-1;
 }
 public suspend():void{this.stopMusic();this.stopAmbience();for(const s of this.voices){try{s.stop();}catch{}}if(this.ctx?.state==='running')void this.ctx.suspend().catch(()=>{});}
 public playSwipe():void{this.play('swipe',.6);}
 public playJump():void{this.play('jump',.8);}
 public playSlide():void{this.play('slide',.8);}
 public playCoin():void{this.play('coin',.7);}
 public playAnchorSet():void{this.play('anchor',.85);}
 public playTemporalRewind():void{this.play('rewind');}
 public playSurge():void{this.play('surge');}
 public playEchoWarning(threat:number):void{this.play('heart',.4+threat*.45);if(threat>=.5)this.play('heart',.3+threat*.3,.17);}
 public playStumble():void{this.play('stumble');}
 public playGameOver(isParadox:boolean):void{this.stopAmbience();this.play(isParadox?'paradox':'death');}
 public dispose():void{this.stopMusic();this.musicBuffers=[];this.stopAmbience();if(this.ctx)void this.ctx.close().catch(()=>{});this.ctx=null;this.master=null;this.buffers.clear();this.voices.clear();}
}
