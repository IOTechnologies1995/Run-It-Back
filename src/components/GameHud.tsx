import React from 'react';
import {
  AlertTriangle,
  GitFork,
  History,
  Pause,
  RotateCcw,
} from 'lucide-react';
import { GameState, HudSnapshot, WORLD_CONSTANTS } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  reducedEffects: boolean;
  firstPerson: boolean;
  onPause: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  reducedEffects,
  firstPerson,
  onPause,
}) => {
  const isSurging = hud.state === GameState.SURGING;
  const isRewinding = hud.state === GameState.REWINDING;
  const cooldownPct = Math.round(hud.anchorCooldown * 100);
  const canAnchor = hud.state === GameState.PLAYING && hud.anchorCooldown <= 0.01 && !hud.anchorBlocked;

  const echoRelation =
    hud.echo.distanceMeters > 0
      ? `${hud.echo.distanceMeters}m behind`
      : hud.echo.distanceMeters < 0
        ? `${Math.abs(hud.echo.distanceMeters)}m ahead`
        : 'Close range';

  const proximity = firstPerson && hud.echo.active && hud.echo.sameBranch ? Math.max(0,Math.min(1,hud.echo.threatLevel)) : 0;
  const distance = Math.abs(hud.echo.distanceMeters);
  const warning = distance <= 5 ? 'CRITICAL: PARADOX IMMINENT' : distance <= 12 ? 'WARNING: ECHO NEARBY' : 'ECHO DETECTED';
  const branchNote = !hud.echo.sameBranch
    ? ` · ${hud.echo.branch === 'LEFT' ? 'Left path' : hud.echo.branch === 'RIGHT' ? 'Right path' : 'Center'}`
    : '';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between">
      {firstPerson && <div aria-hidden="true" className="fixed inset-0 pointer-events-none" style={{
        opacity: proximity > 0 ? (reducedEffects ? .65 : .15 + proximity * .65) : 0,
        transition: reducedEffects ? 'none' : 'opacity 450ms ease-out',
        background: reducedEffects ? 'transparent' : 'radial-gradient(ellipse at center, transparent 58%, rgba(190,18,50,.65) 100%)',
        border: reducedEffects ? '3px solid #be3650' : 'none'
      }}/>}
      {/* Temporal Rewind Distortion Overlay (compositor-only, zero backdrop-filter) */}
      {isRewinding && !reducedEffects && (
        <div className="fixed inset-0 pointer-events-none z-20 overflow-hidden">
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, rgba(168,85,247,0.08) 25%, rgba(88,28,135,0.52) 100%)',
            }}
          />
          <div
            className="absolute inset-x-0 h-28 rewind-scanline"
            style={{
              background:
                'linear-gradient(180deg, transparent 0%, rgba(192,132,252,0.45) 50%, transparent 100%)',
            }}
          />
          <div className="absolute inset-x-0 top-1/4 flex justify-center">
            <div className="px-4 py-2 rounded-none bg-[#140a2a]/92 border border-purple-400/50 text-purple-200 font-display text-sm tracking-wider">
              Temporal Jump Active
            </div>
          </div>
        </div>
      )}

      {isRewinding && reducedEffects && <div className="absolute top-1/4 inset-x-0 text-center text-purple-200">Temporal Jump Active</div>}
      {/* Top Compact Bar: Score, Distance, High Score & Pause */}
      <div className="safe-pt px-4 w-full max-w-2xl mx-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="holo-pane border border-cyan-500/20 rounded-none px-3.5 py-2 flex items-center gap-4">
            <div>
              <div className="text-[11px] text-slate-400 leading-none mb-1">
                SCORE
              </div>
              <div className="font-mono-tabular text-xl font-bold text-amber-400 leading-none">
                {hud.score.toLocaleString()}
              </div>
            </div>

            <div className="h-7 w-px bg-slate-700/70" aria-hidden="true" />

            <div>
              <div className="text-[11px] text-slate-400 leading-none mb-1">
                DISTANCE
              </div>
              <div className="font-mono-tabular text-base font-semibold text-cyan-300 leading-none">
                {hud.distance}m
              </div>
            </div>

            <div className="hidden sm:block h-7 w-px bg-slate-700/70" aria-hidden="true" />

            <div className="hidden sm:block">
              <div className="text-[11px] text-slate-400 leading-none mb-1">
                Best
              </div>
              <div className="font-mono-tabular text-sm font-medium text-slate-200 leading-none">
                {hud.highScore.toLocaleString()}
              </div>
            </div>
          </div>

          <button
            type="button"
            data-hud-control="true"
            onClick={onPause}
            aria-label="Pause game"
            className="pointer-events-auto min-w-[44px] min-h-[44px] rounded-none holo-pane border border-cyan-500/40 text-slate-100 hover:border-cyan-400/60 active:scale-95 transition-transform flex items-center justify-center cursor-pointer"
          >
            <Pause className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-2 holo-pane border border-cyan-500/30 px-3 py-2" style={{color:hud.stability<=25?'#fda4af':hud.stability<=55?'#fcd34d':'#67e8f9'}}>
          <div className="flex justify-between text-xs font-mono"><span>{hud.stability<=25?'CRITICAL · REWIND REQUIRED':hud.stability<=55?'DESTABILIZING':'TEMPORAL STABILITY'}</span><span>{Math.ceil(hud.stability)}% · {hud.stabilitySeconds}s</span></div>
          <div className="mt-1 h-2 bg-slate-800" role="progressbar" aria-label="Temporal stability" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.ceil(hud.stability)}><div className="h-full" style={{width:hud.stability+'%',background:'currentColor'}}/></div>
        </div>
        {/* Mobile Best Score + Active Echo Tracker Row */}
        <div className="mt-2 flex flex-col gap-1.5">
          <div className="sm:hidden text-xs text-slate-400 pl-1 font-mono-tabular">
            Best {hud.highScore.toLocaleString()} · {hud.speedKmh} km/h
          </div>

          {hud.echo.active && (
            <div
              className={`rounded-none px-3 py-2 border flex items-center justify-between gap-3 ${
                hud.echo.threatLevel > 0.55
                  ? 'bg-[#2a0912]/92 border-rose-500/70 text-rose-100'
                  : 'bg-[#1a0a14]/88 border-rose-500/35 text-rose-200'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span className="text-xs font-semibold truncate">
                  {firstPerson ? (hud.echo.distanceMeters>0?'↓ ':hud.echo.distanceMeters<0?'↑ ':'• ') : ''}The Echo: {echoRelation}
                  {branchNote}
                  {proximity > 0 && <span className="block text-[10px] tracking-wide">{warning}</span>}
                </span>
              </div>
              <div className="w-20 h-1.5 rounded-none bg-rose-950 overflow-hidden shrink-0">
                <div
                  className="h-full bg-rose-500 transition-transform duration-100 origin-left"
                  style={{
                    transform: `scaleX(${Math.max(0, hud.echo.threatLevel)})`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Contextual Gameplay Alerts (Fork ahead / Stumble warning) */}
          {hud.approachingFork && (
            <div className="self-center px-3.5 py-1.5 rounded-none bg-[#081b29]/90 border border-cyan-400/45 text-cyan-200 text-xs font-medium flex items-center gap-2">
              <GitFork className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              <span>Fork Ahead — Swipe Left or Right</span>
            </div>
          )}

          {hud.isStumbling && (
            <div className="self-center px-3.5 py-1.5 rounded-none bg-[#2a1806]/92 border border-amber-500/60 text-amber-200 text-xs font-semibold">
              Stumbled — Speed Reduced
            </div>
          )}
        </div>
      </div>

      {isSurging && <div className="fixed inset-0 pointer-events-none z-20 flex justify-center pt-[28vh]" style={{background:reducedEffects?'transparent':'radial-gradient(ellipse at center, transparent 25%, rgba(34,211,238,' + (hud.surgeFlash * .5) + ') 100%)'}}>
        <div className="text-cyan-100 font-bold tracking-widest text-sm">TRAVERSING TIMELINE</div>
      </div>}
      {!reducedEffects && hud.surgeFlash > 0 && <div className="fixed inset-0 pointer-events-none border-8 border-cyan-300/50" style={{opacity: hud.surgeFlash / 1.5}} />}
      {firstPerson && <div className="absolute bottom-[25%] right-4 border border-cyan-400/60 bg-slate-950/85 px-3 py-2 text-xs text-cyan-200 font-mono" aria-label="Temporal device status">07 // TND<br/>{isRewinding?'REWIND':isSurging?'SURGE':hud.anchorB?'ANCHORS A+B':hud.anchorA?'ANCHOR A':'STANDBY'}</div>}
      {/* Bottom Ergonomic Thumb-Zone Temporal Control Bar */}
      <div className="safe-pb px-4 w-full max-w-2xl mx-auto">
        <div className="mb-2 rounded-none holo-pane border border-cyan-500/40 p-2">
          <div className="flex justify-between text-xs text-cyan-200"><span>{hud.surgeEnergy >= WORLD_CONSTANTS.SURGE_COST ? 'SURGE READY · Double tap' : 'TACHYON CHARGE'}</span><span>{hud.surgeEnergy}/{WORLD_CONSTANTS.SURGE_COST}</span></div>
          <div className="mt-1 h-2 bg-slate-800 rounded overflow-hidden"><div className="h-full bg-cyan-400" style={{width: (100 * hud.surgeEnergy / WORLD_CONSTANTS.SURGE_COST) + '%'}} /></div>
        </div>
        <div className="flex items-end justify-between gap-3">
          {/* Anchor Status Indicators (Unboxed typography inside compact status panel) */}
          <div className="holo-pane border border-purple-500/25 rounded-none px-3.5 py-2.5 flex flex-col gap-1 min-w-[144px]">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-purple-300 font-semibold">ANCHOR A</span>
              <span className="font-mono-tabular text-slate-200">
                {hud.anchorA ? `${hud.anchorA.distance}m` : 'Not set'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-purple-400/90 font-semibold">ANCHOR B</span>
              <span className="font-mono-tabular text-slate-300">
                {hud.anchorB
                  ? `${hud.anchorB.distance}m`
                  : hud.anchorA
                    ? 'Ready'
                    : 'Locked'}
              </span>
            </div>
          </div>

          {/* Passive temporal gesture hint */}
          <div role="status"
            className={`pointer-events-none relative overflow-hidden min-h-[56px] px-5 py-3 rounded-none border font-semibold text-sm flex items-center gap-2.5 transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${
              canAnchor
                ? 'bg-[#2a104f]/95 border-purple-400/75 text-purple-50 hover:bg-[#361566] shadow-lg shadow-purple-950/60'
                : 'bg-[#120d21]/85 border-slate-700/70 text-slate-400 cursor-not-allowed'
            }`}
          >
            {cooldownPct > 0 && (
              <div
                className="absolute inset-0 bg-purple-950/75 origin-left pointer-events-none"
                style={{ transform: `scaleX(${cooldownPct / 100})` }}
              />
            )}
            <span className="relative z-10 flex items-center gap-2">
              {hud.anchorA ? (
                <RotateCcw className="w-5 h-5 text-purple-300" />
              ) : (
                <History className="w-5 h-5 text-purple-300" />
              )}
              <span>{canAnchor ? 'Tap: ' + hud.anchorActionLabel : hud.anchorBlocked ? 'Advance past anchor' : 'Recharging'}</span>
              <span className="hidden sm:inline text-xs font-mono-tabular text-purple-300/80 ml-1">
                [E]
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
