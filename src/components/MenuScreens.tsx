import React, { useState } from 'react';
import {
  ArrowLeft,
  HelpCircle,
  Info,
  Play,
  RotateCcw,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DeathCause,
  GameSettings,
  GraphicsQuality,
  HighScoreData,
  HudSnapshot,
  SwipeSensitivity,
} from '../game/types';

export type ModalView = 'NONE' | 'SETTINGS' | 'HOW_TO_PLAY' | 'ABOUT';

interface MainMenuProps {
  highScores: HighScoreData;
  onPlay: () => void;
  onStory: () => void;
  onOpenModal: (view: ModalView) => void;
}

export const MainMenuOverlay: React.FC<MainMenuProps> = ({
  highScores,
  onPlay,
  onStory,
  onOpenModal,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between safe-pt safe-pb px-5 pointer-events-auto">
      <div className="continuum-menu-bg" aria-hidden="true"><div className="continuum-reactor"/><div className="continuum-grid"/></div>

      {/* Top Brand Header */}
      <div className="holo-pane p-5 mt-5 text-center max-w-md mx-auto w-full">
        <p className="text-xs font-medium tracking-widest uppercase text-cyan-400 mb-2">
          IO TechTronics
        </p>
        <img src="/recursion-icon.jpg" alt="Project RECURSION emblem" className="mx-auto mb-3 w-20 h-20 object-contain" />
        <h1 className="font-display text-4xl sm:text-5xl font-bold text-slate-50 tracking-wider text-balance">
          RUN IT BACK
        </h1>
        <p className="mt-2 text-xs text-slate-400">
          Run It Back - Alpha 8.3.5.1
        </p>

        {/* Clean Unboxed High Score Summary */}
        <div className="mt-5 flex items-center justify-center gap-3 text-xs text-slate-300 font-mono-tabular">
          <span>
            Best Score{' '}
            <strong className="text-amber-400">
              {highScores.bestScore.toLocaleString()}
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span>
            Best Distance{' '}
            <strong className="text-cyan-300">{highScores.bestDistance}m</strong>
          </span>
        </div>
      </div>

      {/* Bottom Ergonomic Thumb-Zone Menu Actions */}
      <div className="w-full max-w-sm mx-auto pb-4 flex flex-col gap-3">
        <button
          type="button"
          onClick={onPlay}
          className="w-full min-h-[54px] px-6 py-3.5 rounded-none bg-cyan-400 hover:bg-cyan-300 active:scale-[0.98] text-slate-950 font-display font-bold text-base tracking-wider flex items-center justify-center gap-2.5 transition-transform shadow-lg shadow-cyan-950/50 cursor-pointer"
        >
          <Play className="w-5 h-5 fill-slate-950" />
          <span>INITIATE RUN</span>
        </button>

        <button className="holo-pane p-3 text-cyan-100" onClick={onStory}>REPLAY STORY</button>
        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => onOpenModal('SETTINGS')}
            className="min-h-[48px] px-3 py-2.5 rounded-none holo-pane border border-cyan-500/40 hover:border-cyan-500/50 text-slate-200 text-xs font-medium flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform cursor-pointer"
          >
            <Settings className="w-4 h-4 text-cyan-400" />
            <span className="whitespace-nowrap">Settings</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('HOW_TO_PLAY')}
            className="min-h-[48px] px-3 py-2.5 rounded-none holo-pane border border-cyan-500/40 hover:border-cyan-500/50 text-slate-200 text-xs font-medium flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform cursor-pointer"
          >
            <HelpCircle className="w-4 h-4 text-purple-400" />
            <span className="whitespace-nowrap">How to Play</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('ABOUT')}
            className="min-h-[48px] px-3 py-2.5 rounded-none holo-pane border border-cyan-500/40 hover:border-cyan-500/50 text-slate-200 text-xs font-medium flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform cursor-pointer"
          >
            <Info className="w-4 h-4 text-amber-400" />
            <span className="whitespace-nowrap">About</span>
          </button>
        </div>

        <p className="text-center text-[11px] text-slate-400 pt-1">
          PROJECT RECURSION · Subject 07 · Tap to rewind · Double tap to Surge
        </p>
      </div>
    </div>
  );
};

interface PauseOverlayProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onMainMenu: () => void;
}

export const PauseOverlay: React.FC<PauseOverlayProps> = ({
  hud,
  onResume,
  onRestart,
  onOpenSettings,
  onMainMenu,
}) => {
  return (
    <div className="fixed inset-0 z-30 bg-[#050812]/82 flex items-center justify-center p-5 pointer-events-auto">
      <div className="w-full max-w-sm rounded-none holo-pane border border-cyan-500/40 p-6 flex flex-col gap-5">
        <div className="text-center">
          <h2 className="font-display text-2xl font-bold text-slate-50">
            Paused
          </h2>
          <p className="mt-1 text-xs text-slate-400 font-mono-tabular">
            Score {hud.score.toLocaleString()} · {hud.distance}m · {hud.rewindsUsed}{' '}
            rewinds
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[48px] px-5 py-3 rounded-none bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>Resume</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full min-h-[46px] px-5 py-2.5 rounded-none holo-pane hover:bg-[#1a2744] border border-cyan-500/40 text-slate-100 font-medium text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-cyan-400" />
            <span>Restart Run</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full min-h-[46px] px-5 py-2.5 rounded-none holo-pane hover:bg-[#1a2744] border border-cyan-500/40 text-slate-100 font-medium text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Settings className="w-4 h-4 text-slate-300" />
            <span>Settings</span>
          </button>

          <button
            type="button"
            onClick={onMainMenu}
            className="w-full min-h-[44px] px-5 py-2.5 rounded-none text-slate-400 hover:text-slate-100 text-sm font-medium cursor-pointer"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverOverlayProps {
  hud: HudSnapshot;
  onRestart: () => void;
  onMainMenu: () => void;
}

function describeDeathCause(cause: DeathCause): {
  title: string;
  detail: string;
  accentClass: string;
} {
  switch (cause) {
    case DeathCause.TEMPORAL_COLLAPSE:
      return {title:'Temporal Integrity Lost',detail:'Subject 07 could no longer maintain synchronization with the timeline. Existence terminated.',accentClass:'text-rose-400'};
    case DeathCause.TEMPORAL_PARADOX:
      return {
        title: 'Temporal Paradox',
        detail: 'Physical contact with The Echo collapsed your timeline.',
        accentClass: 'text-rose-400',
      };
    case DeathCause.FALL:
      return {
        title: 'Fell from Pathway',
        detail: 'Missed a chasm jump and dropped below the elevated conduit.',
        accentClass: 'text-amber-400',
      };
    case DeathCause.MAJOR_HAZARD:
    default:
      return {
        title: 'Major Hazard Impact',
        detail: 'Collided with a lethal temporal ripple.',
        accentClass: 'text-rose-400',
      };
  }
}

export const GameOverOverlay: React.FC<GameOverOverlayProps> = ({
  hud,
  onRestart,
  onMainMenu,
}) => {
  const cause = describeDeathCause(hud.deathCause);

  return (
    <div className="fixed inset-0 z-30 bg-[#050812]/84 flex items-center justify-center p-5 pointer-events-auto">
      <div className="w-full max-w-sm rounded-none holo-pane border border-cyan-500/40 p-6 flex flex-col gap-5">
        <div className="text-center">
          <p className={`text-xs font-semibold uppercase tracking-wider ${cause.accentClass}`}>
            Run Ended
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-slate-50">
            {cause.title}
          </h2>
          <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
            {cause.detail}
          </p>
        </div>

        <div className="border-y border-slate-800 py-4 grid grid-cols-2 gap-4 text-center">
          <div>
            <div className="text-xs text-slate-400">Final Score</div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-amber-400">
              {hud.score.toLocaleString()}
            </div>
            {hud.isNewHighScore && (
              <div className="mt-0.5 text-[11px] font-semibold text-cyan-300">
                New High SCORE
              </div>
            )}
          </div>

          <div>
            <div className="text-xs text-slate-400">Distance</div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-cyan-300">
              {hud.distance}m
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400 font-mono-tabular">
              Best {hud.highScore.toLocaleString()}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400">Tachyons</div>
            <div className="mt-0.5 font-mono-tabular text-base font-semibold text-slate-100">
              {hud.coinsCollected}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400">Temporal Jumps</div>
            <div className="mt-0.5 font-mono-tabular text-base font-semibold text-purple-300">
              {hud.rewindsUsed}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onRestart}
            className="w-full min-h-[50px] px-5 py-3 rounded-none bg-cyan-400 hover:bg-cyan-300 active:scale-[0.98] text-slate-950 font-display font-bold text-sm tracking-wider flex items-center justify-center gap-2 transition-transform cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Run It Back</span>
          </button>

          <button
            type="button"
            onClick={onMainMenu}
            className="w-full min-h-[44px] px-5 py-2.5 rounded-none holo-pane hover:bg-[#1a2744] border border-cyan-500/40 text-slate-200 font-medium text-sm cursor-pointer"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};

interface SettingsModalProps {
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onResetScores: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdateSettings,
  onResetScores,
  onClose,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="fixed inset-0 z-40 bg-[#050812]/88 flex items-center justify-center p-4 pointer-events-auto">
      <div className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-none holo-pane border border-cyan-500/40 p-5 flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-50">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-none text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label="Close settings"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        </div>

        {/* Graphics Quality */}
        <div>
          <div className="text-sm font-medium text-slate-200 mb-2">
            Graphics Quality
          </div>
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-none bg-[#070c18] border border-slate-800">
            {(
              [
                [GraphicsQuality.LOW, 'Low'],
                [GraphicsQuality.MEDIUM, 'Medium'],
                [GraphicsQuality.HIGH, 'High'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...settings, graphicsQuality: val })
                }
                className={`min-h-[40px] rounded-none text-xs font-semibold transition-colors cursor-pointer ${
                  settings.graphicsQuality === val
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            Lower quality reduces resolution scaling, shadows, and scenery density for older mobile devices.
          </p>
        </div>

        <div className="border-t border-slate-800 pt-3 text-sm text-slate-200">
          <h3 className="font-semibold text-cyan-200">Motion controls</h3>
          <label className="flex gap-3 my-2"><input type="checkbox" checked={settings.motionEnabled} onChange={e=>onUpdateSettings({...settings,motionEnabled:e.target.checked})}/> Tilt steering</label>
          {settings.motionEnabled && <div className="space-y-3 text-xs text-cyan-100">
            <p>Hold the phone comfortably upright when starting or resuming a run to calibrate neutral. Tilt gradually to move proportionally across the pathway; return to neutral for the center. Swipe controls remain available if sensors are unavailable.</p>
            <label className="block">Tilt sensitivity: {settings.motionSensitivity.toFixed(1)}<input className="block w-full" type="range" min=".5" max="2" step=".1" value={settings.motionSensitivity} onChange={e=>onUpdateSettings({...settings,motionSensitivity:Number(e.target.value)})}/></label>
            <label className="block">Neutral dead zone: {settings.motionDeadZone}°<input className="block w-full" type="range" min="3" max="15" step="1" value={settings.motionDeadZone} onChange={e=>onUpdateSettings({...settings,motionDeadZone:Number(e.target.value)})}/></label>
          </div>}
          <h3 className="font-semibold text-cyan-200">Camera perspective</h3>
          <div className="flex gap-2 my-3">{(['THIRD','FIRST'] as const).map(p=><button key={p} aria-pressed={settings.perspective===p} className={'flex-1 p-3 border '+(settings.perspective===p?'border-cyan-300 bg-cyan-950':'border-slate-600')} onClick={()=>onUpdateSettings({...settings,perspective:p})}>{p==='FIRST'?'First person':'Third person'}</button>)}</div>
          <label className="flex gap-3 my-3"><input type="checkbox" checked={settings.showViewArms} onChange={e=>onUpdateSettings({...settings,showViewArms:e.target.checked})}/> Show first-person arms</label>
          <h3 className="font-semibold text-cyan-200">Visual accessibility</h3>
          <p className="text-xs my-2">Bloom is disabled in this diagnostic build. Reduced effects limits camera shake, temporal flashes and distortion. This does not guarantee safety for photosensitive players.</p>
          <label className="flex gap-3"><input type="checkbox" checked={settings.reducedEffects} onChange={e=>onUpdateSettings({...settings,reducedEffects:e.target.checked})}/> Reduced visual effects</label>
        </div>
        <label className="flex gap-3 text-sm text-cyan-100"><input type="checkbox" checked={settings.storyEveryRun} onChange={e=>onUpdateSettings({...settings,storyEveryRun:e.target.checked})}/> Show story before every new run</label>
        {/* Swipe Sensitivity */}
        <div>
          <div className="text-sm font-medium text-slate-200 mb-2">
            Swipe Sensitivity
          </div>
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-none bg-[#070c18] border border-slate-800">
            {(
              [
                [SwipeSensitivity.LOW, 'Low'],
                [SwipeSensitivity.NORMAL, 'Normal'],
                [SwipeSensitivity.HIGH, 'High'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...settings, swipeSensitivity: val })
                }
                className={`min-h-[40px] rounded-none text-xs font-semibold transition-colors cursor-pointer ${
                  settings.swipeSensitivity === val
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Sound Effects */}
        <div className="flex flex-col gap-3 border-t border-slate-800 pt-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
              {settings.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-cyan-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-500" />
              )}
              <span>Procedural Sound Effects</span>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  soundEnabled: !settings.soundEnabled,
                })
              }
              className={`min-h-[36px] px-3.5 rounded-none text-xs font-semibold cursor-pointer ${
                settings.soundEnabled
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {settings.soundEnabled ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex flex-col gap-2">
            {(['masterVolume','ambienceVolume','echoVolume'] as const).map((key,i)=><div key={key} className="flex flex-col gap-2"><label htmlFor={key}>{['Master volume','Environmental ambience','Echo warning'][i]}: {Math.round(settings[key]*100)}%</label><input className="accent-cyan-400" id={key} type="range" min={0} max={100} value={Math.round(settings[key]*100)} onChange={e=>onUpdateSettings({...settings,[key]:Number(e.target.value)/100})}/></div>)}
            <button className="text-xs text-cyan-300 border border-cyan-800 p-2" onClick={()=>onUpdateSettings({...settings,masterVolume:1,ambienceVolume:1,echoVolume:1,musicVolume:.45,soundVolume:.75,soundEnabled:true})}>Restore audio defaults</button>
            <label htmlFor="music-volume">Music volume: {Math.round(settings.musicVolume*100)}%</label>
            <input id="music-volume" type="range" min={0} max={100} value={Math.round(settings.musicVolume*100)} onChange={e=>onUpdateSettings({...settings,musicVolume:Number(e.target.value)/100})}/>
          </div>
          {settings.soundEnabled && (
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400 w-14">Effects</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(settings.soundVolume * 100)}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    soundVolume: Number(e.target.value) / 100,
                  })
                }
                className="flex-1 accent-cyan-400 h-2 cursor-pointer"
              />
              <span className="font-mono-tabular text-xs text-slate-300 w-9 text-right">
                {Math.round(settings.soundVolume * 100)}%
              </span>
            </div>
          )}
        </div>

        {/* Haptic Feedback */}
        <div className="flex items-center justify-between border-t border-slate-800 pt-4">
          <div>
            <div className="text-sm font-medium text-slate-200">
              Haptic Feedback
            </div>
            <div className="text-xs text-slate-400">
              Vibration feedback on supported Android devices
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({
                ...settings,
                hapticsEnabled: !settings.hapticsEnabled,
              })
            }
            className={`min-h-[36px] px-3.5 rounded-none text-xs font-semibold cursor-pointer shrink-0 ${
              settings.hapticsEnabled
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            {settings.hapticsEnabled ? 'On' : 'Off'}
          </button>
        </div>

        {/* Reset Local Scores */}
        <div className="border-t border-slate-800 pt-4 flex items-center justify-between gap-3">
          <div className="text-xs text-slate-400">
            High scores are saved locally on this device.
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[40px] px-3.5 rounded-none border border-rose-500/40 text-rose-300 hover:bg-rose-950/40 text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              Reset Scores
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetScores();
                  setConfirmReset(false);
                }}
                className="min-h-[40px] px-3 rounded-none bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[40px] px-2.5 rounded-none bg-slate-800 text-slate-300 text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[46px] rounded-none bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
};

export const HowToPlayModal: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-40 bg-[#050812]/88 flex items-center justify-center p-4 pointer-events-auto">
      <div className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-none holo-pane border border-cyan-500/40 p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-50">
            How to Play
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-none text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label="Close guide"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col gap-4 text-sm text-slate-300 leading-relaxed">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-400 mb-1">
              Controls
            </h3>
            <p className="text-xs text-slate-300">
              Swipe Left or Right (or press A / D / Arrow keys) to change lanes and pick Left or Right pathways at fork junctions. Swipe Up (W / Space) to jump gaps and low hurdles. Swipe Down (S) to slide under overhead gates or fast-fall from a jump.
            </p>
          </div>

          <div className="border-t border-slate-800 pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-purple-400 mb-1">
              Rolling Temporal Anchors (ANCHOR A & ANCHOR B)
            </h3>
            <p className="text-xs text-slate-300">
              Temporal stability begins at 100% and drains during active running. Rewind before it reaches zero to restore stability. Travel at least 44m beyond the destination anchor before rewinding. Surge restores 15 percentage points. Tap the gameplay screen (or press E / Shift) to drop Point A. Tap again to set Point B and immediately rewind back to Point A, restoring your exact position and movement state. Setting another anchor replaces the oldest anchor and rewinds you to the preceding anchor. World layouts stay identical, and previously collected Tachyons cannot be collected twice.
            </p>
          </div>

          <div className="border-t border-slate-800 pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-rose-400 mb-1">
              The Echo & Temporal Paradox
            </h3>
            <p className="text-xs text-slate-300">
              Project RECURSION's containment failure trapped Subject 07 in a reconstructing timeline. Each rewind leaves a residual version of you, the Echo, which pursues its original counterpart. Physical contact with The Echo ends the run immediately via a Temporal Paradox. Take alternate branches at forks to split away from your Echo.
            </p>
          </div>

          <div className="border-t border-slate-800 pt-3">
            <h3 className="text-xs font-semibold text-cyan-400">Temporal Surge</h3>
            <p>Collect 75 Tachyons, then double tap (Q on keyboard) to leap forward through time. Your score remains intact. The Echo survives.</p>
          </div>
          <div className="border-t border-slate-800 pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-400 mb-1">
              Obstacles & Hazards
            </h3>
            <ul className="text-xs text-slate-300 space-y-1.5">
              <li>
                <strong className="text-amber-300">Amber Caution Hurdles:</strong>{' '}
                Jump over or avoid. Clipping one causes a stumble that temporarily reduces speed, letting The Echo close in.
              </li>
              <li>
                <strong className="text-rose-300">Crimson Gates & Bulkheads:</strong>{' '}
                Slide under overhead laser gates and switch lanes around full bulkheads. Direct impact ends the run.
              </li>
              <li>
                <strong className="text-cyan-300">Pathway Gaps:</strong>{' '}
                Jump across chasm gaps or switch to bridged lanes. Falling ends the run.
              </li>
            </ul>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[46px] mt-1 rounded-none bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-sm cursor-pointer"
        >
          Got It
        </button>
      </div>
    </div>
  );
};

export const AboutModal: React.FC<{
  highScores: HighScoreData;
  onClose: () => void;
}> = ({ highScores, onClose }) => {
  return (
    <div className="fixed inset-0 z-40 bg-[#050812]/88 flex items-center justify-center p-4 pointer-events-auto">
      <div className="w-full max-w-md rounded-none holo-pane border border-cyan-500/40 p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-50">
            About
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-none text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label="Close about"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        </div>

        <div>
          <div className="font-display text-xl font-bold text-cyan-300">
            Run It Back - Alpha 8.3.5.1
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            Developed by IO TechTronics
          </div>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Run It Back is a fully offline 3D sci-fi endless runner built with Three.js, TypeScript, and React. Designed for portrait Android play and Capacitor Android packaging, it combines deterministic branching corridors, object-pooled 60 FPS rendering, procedural Web Audio synthesis, rolling temporal anchors, and a movement-replaying hostile Echo.
        </p>

        <div className="border-t border-slate-800 pt-3 grid grid-cols-2 gap-3 text-xs">
          <div>
            <div className="text-slate-400">Runs Completed</div>
            <div className="font-mono-tabular text-sm font-semibold text-slate-100 mt-0.5">
              {highScores.runsPlayed}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Total Rewinds</div>
            <div className="font-mono-tabular text-sm font-semibold text-purple-300 mt-0.5">
              {highScores.totalRewinds}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[46px] mt-1 rounded-none bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
};
