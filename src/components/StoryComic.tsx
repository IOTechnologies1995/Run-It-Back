import {useEffect,useState} from 'react';
const scenes=[
['THE EXPERIMENT','Humanity had conquered distance. Time was the final frontier. Project RECURSION was created to cross it.'],
['SUBJECT 07','Seven candidates. One successful synchronization. You were the first human capable of navigating time itself.'],
['CONTAINMENT FAILURE','The experiment succeeded. Containment did not.'],
['THE ECHO','Every alteration leaves something behind. A remnant of yourself from a timeline that should no longer exist. And it wants to become whole again.'],
['YOUR ONLY CHANCE','Harvest tachyons. Manipulate the timeline. Stay ahead of your duplicate. If it touches you, neither of you will exist.'],
['RUN','There is no rescue coming. There is no going home. There is only forward.']
];
export function StoryComic({onFinish,sound}:{onFinish:()=>void;sound:number}){
 const [page,setPage]=useState(0),[auto,setAuto]=useState(true),[missing,setMissing]=useState(false);
 const next=()=>page===5?onFinish():setPage(p=>Math.min(5,p+1));
 useEffect(()=>{if(!auto||page===5)return;const t=window.setTimeout(()=>setPage(p=>Math.min(5,p+1)),9500);return()=>clearTimeout(t)},[auto,page]);
 useEffect(()=>{if(!sound)return;let ctx:AudioContext|undefined;try{ctx=new AudioContext();const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.setValueAtTime([82,110,55,65,130,98][page],ctx.currentTime);g.gain.setValueAtTime(0,ctx.currentTime);g.gain.linearRampToValueAtTime(sound*.08,ctx.currentTime+.15);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+1.4);o.connect(g).connect(ctx.destination);o.start();o.stop(ctx.currentTime+1.5)}catch{}return()=>{if(ctx)void ctx.close().catch(()=>{})}},[page,sound]);
 return <section className="fixed inset-0 z-[70] bg-[#020812] text-cyan-100 flex flex-col justify-center gap-4 p-5" aria-label="Project RECURSION story">
 <div className="flex justify-between text-xs tracking-widest"><span>RECURSION // 0{page+1}/06</span><button onClick={onFinish}>SKIP</button></div>
 <button onClick={next} className="relative w-full overflow-hidden border border-cyan-400" aria-label="Advance story">
 {!missing?<img key={page} className="story-panel w-full object-contain" src={import.meta.env.BASE_URL+'story/panel-'+(page+1)+'.jpg'} onError={()=>setMissing(true)} alt={scenes[page][0]}/>:<div className="h-48 bg-gradient-to-br from-cyan-950 to-slate-950 flex items-center justify-center text-4xl font-mono">0{page+1}</div>}
 </button><h1 className="text-2xl font-bold tracking-wider">{scenes[page][0]}</h1><p className="text-sm leading-relaxed">{scenes[page][1]}</p>
 <div className="flex gap-2"><button disabled={page===0} onClick={()=>setPage(p=>p-1)} className="holo-pane p-3">BACK</button><button onClick={()=>setAuto(a=>!a)} className="holo-pane p-3">{auto?'PAUSE AUTO':'AUTO'}</button><button onClick={next} className="flex-1 bg-cyan-400 text-slate-950 p-3 font-bold">{page===5?'CONTINUE':'NEXT'}</button></div></section>
}
