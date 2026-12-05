import {useEffect,useState} from 'react';
const scenes=[
['THE EXPERIMENT','Humanity had conquered distance. Time was the final frontier. Project RECURSION was created to cross it.'],
['SUBJECT 07','Seven candidates. One successful synchronization. You were the first human capable of navigating time itself.'],
['CONTAINMENT FAILURE','The experiment succeeded. Containment did not. Your temporal stability is failing. Only rewinding can fully restore it.'],
['THE ECHO','Every alteration leaves something behind. A remnant of yourself from a timeline that should no longer exist. And it wants to become whole again.'],
['YOUR ONLY CHANCE','Harvest tachyons. Surge to buy time. Rewind before your stability runs out, and stay ahead of your duplicate. If it touches you, neither of you will exist.'],
['RUN','There is no rescue coming. There is no going home. There is only forward.']
];
const art=(p:number)=>import.meta.env.BASE_URL+'story/panel-'+(p+1)+'.jpg';
export function StoryComic({onFinish,sound,reducedEffects}:{onFinish:()=>void;sound:number;reducedEffects:boolean}){
 const [page,setPage]=useState(0),[auto,setAuto]=useState(true),[missing,setMissing]=useState<number[]>([]);
 const [outgoing,setOutgoing]=useState<number|null>(null);
 const [systemReduced,setSystemReduced]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
 const reduced=reducedEffects||systemReduced;
 useEffect(()=>{const m=window.matchMedia('(prefers-reduced-motion: reduce)');const update=()=>setSystemReduced(m.matches);m.addEventListener('change',update);return()=>m.removeEventListener('change',update)},[]);
 useEffect(()=>{for(let i=0;i<6;i++){const img=new Image();img.src=art(i)}},[]);
 const go=(target:number)=>{if(outgoing!==null||target<0||target>5||target===page)return;if(!reduced)setOutgoing(page);setPage(target)};
 const next=()=>{if(outgoing!==null)return;if(page===5)onFinish();else go(page+1)};
 useEffect(()=>{if(outgoing===null)return;const t=window.setTimeout(()=>setOutgoing(null),850);return()=>clearTimeout(t)},[outgoing]);
 useEffect(()=>{if(!auto||page===5||outgoing!==null)return;const t=window.setTimeout(()=>{if(!reduced)setOutgoing(page);setPage(p=>Math.min(5,p+1))},[11000,10500,12500,12500,16000,9500][page]);return()=>clearTimeout(t)},[auto,page,outgoing,reduced]);
 useEffect(()=>{if(!sound)return;let ctx:AudioContext|undefined;try{ctx=new AudioContext();const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.setValueAtTime([82,110,55,65,130,98][page],ctx.currentTime);g.gain.setValueAtTime(0,ctx.currentTime);g.gain.linearRampToValueAtTime(sound*.08,ctx.currentTime+.4);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+2.6);o.connect(g).connect(ctx.destination);o.start();o.stop(ctx.currentTime+2.8)}catch{}return()=>{if(ctx)void ctx.close().catch(()=>{})}},[page,sound]);
 const picture=(p:number,animated:boolean)=>missing.includes(p)?<div className="comic-fallback">0{p+1}</div>:<img draggable={false} className={animated?'comic-art comic-pan-'+p:'comic-art'} src={art(p)} onError={()=>setMissing(old=>old.includes(p)?old:[...old,p])} alt={scenes[p][0]}/>;
 return <section className="comic-screen" aria-label="Project RECURSION story" data-comic-static={reduced}>
 <header className="comic-header"><span>PROJECT RECURSION // 0{page+1}/06</span><button onClick={onFinish}>SKIP</button></header>
 <div className="comic-body">
 <button onClick={next} disabled={outgoing!==null} className="comic-stage" aria-label="Advance story">
 <div key={page} className="comic-leaf">{picture(page,!reduced)}</div>
 {outgoing!==null&&!reduced&&<div className="comic-leaf comic-turn" aria-hidden="true">{picture(outgoing,false)}</div>}
 </button>
 <div key={page} className="comic-narration" aria-live="polite"><h1>{scenes[page][0]}</h1><p>{scenes[page][1]}</p></div>
 </div>
 <footer className="comic-footer"><div className="comic-progress">{scenes.map((_,i)=><span key={i} className={i<=page?'active':''}/>)}</div>
 <div className="flex gap-2"><button disabled={page===0||outgoing!==null} onClick={()=>go(page-1)} className="holo-pane p-3">BACK</button><button onClick={()=>setAuto(a=>!a)} className="holo-pane p-3">{auto?'PAUSE AUTO':'AUTO'}</button><button disabled={outgoing!==null} onClick={next} className="flex-1 bg-cyan-400 text-slate-950 p-3 font-bold">{page===5?'CONTINUE':'NEXT'}</button></div>
 {reduced&&<p className="text-xs text-slate-400">Static presentation · Reduced visual effects enabled</p>}</footer></section>
}
