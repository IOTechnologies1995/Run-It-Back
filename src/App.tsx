import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import {
  AboutModal,
  GameOverOverlay,
  HowToPlayModal,
  MainMenuOverlay,
  ModalView,
  PauseOverlay,
  SettingsModal,
} from './components/MenuScreens';
import { RunItBackEngine } from './game/engine';
import {
  loadHighScores,
  loadSettings,
  resetHighScores,
  saveSettings,
} from './game/storage';
import {
  DeathCause,
  GameSettings,
  GameState,
  HighScoreData,
  HudSnapshot,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  state: GameState.MENU,
  score: 0,
  highScore: 0,
  distance: 0,
  speedKmh: 54,
  coinsCollected: 0,
  surgeEnergy: 0,
  surgeFlash: 0,
  rewindsUsed: 0,
  isStumbling: false,
  stumbleRemaining: 0,
  approachingFork: false,
  currentBranch: 'MAIN',
  anchorA: null,
  anchorB: null,
  anchorCooldown: 0,
  anchorActionLabel: 'Set Anchor A',
  echo: {
    active: false,
    distanceMeters: 0,
    sameBranch: true,
    branch: 'MAIN',
    threatLevel: 0,
  },
  deathCause: DeathCause.NONE,
  isNewHighScore: false,
  rewindProgress: 0,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RunItBackEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [highScores, setHighScores] = useState<HighScoreData>(() =>
    loadHighScores()
  );
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    highScore: loadHighScores().bestScore,
  }));
  const [launch, setLaunch] = useState<number | null>(null);
  const [intro, setIntro] = useState(false);
  const [modal, setModal] = useState<ModalView>('NONE');

  // Mount Three.js engine once inside isolated canvas ref container
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const initialSettings = loadSettings();
    const engine = new RunItBackEngine(
      container,
      initialSettings,
      (snapshot) => setHud(snapshot),
      (scores) => setHighScores(scores)
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handlePlay = useCallback(() => {
    setModal('NONE');
    setLaunch(3);
  }, []);

  useEffect(() => {
    if (launch === null) return;
    const timer = window.setTimeout(() => {
      if (launch > 1) setLaunch(launch - 1);
      else { setLaunch(null); engineRef.current?.startNewRun(); }
    }, 750);
    return () => window.clearTimeout(timer);
  }, [launch]);

  const beginMission = () => {
    if (localStorage.getItem('rib-recursion-intro') === 'seen') handlePlay();
    else setIntro(true);
  };
  const finishIntro = () => {
    localStorage.setItem('rib-recursion-intro','seen');
    setIntro(false);
    handlePlay();
  };

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleResume = useCallback(() => {
    setModal('NONE');
    engineRef.current?.resumeGame();
  }, []);

  const handleMainMenu = useCallback(() => {
    setModal('NONE');
    engineRef.current?.returnToMenu();
  }, []);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.applySettings(next);
  }, []);

  const handleResetScores = useCallback(() => {
    const cleared = resetHighScores();
    setHighScores(cleared);
    engineRef.current?.refreshHighScores(cleared);
  }, []);

  const showInGameHud =
    hud.state === GameState.PLAYING ||
    hud.state === GameState.REWINDING ||
    hud.state === GameState.SURGING ||
    hud.state === GameState.PAUSED;

  return (
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-[#060a14]">
      {/* Isolated WebGL Viewport Container */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 w-full h-full touch-none"
        aria-label="Run It Back 3D Game Viewport"
      />

      {/* In-Game HUD */}
      {showInGameHud && (
        <GameHud
          hud={hud}
          onPause={handlePause}
        />
      )}

      {/* Main Menu */}
      {hud.state === GameState.MENU && modal === 'NONE' && !intro && launch === null && (
        <MainMenuOverlay
          highScores={highScores}
          onPlay={beginMission}
          onOpenModal={setModal}
        />
      )}

      {intro && <div className="fixed inset-0 z-50 bg-[#050812] text-cyan-100 flex flex-col justify-center p-8 gap-5">
        <div className="text-xs tracking-[0.3em] text-cyan-400">CLASSIFIED // PROJECT RECURSION</div>
        <h1 className="text-3xl font-bold">Containment failure</h1>
        <div className="font-mono text-sm leading-relaxed space-y-3">
          <p>Subject 07 remains conscious. Temporal navigation device online.</p>
          <p>The experiment succeeded. Containment did not. The facility is caught in a reconstructing timeline.</p>
          <p className="text-rose-400">Duplicate temporal signature detected. Each rewind leaves an Echo. Contact will collapse your timeline.</p>
          <p>Recover tachyons. Tap to anchor and rewind. Collect 75 tachyons and double tap to Surge forward.</p>
          <p className="text-xl font-bold">RUN.</p>
        </div>
        <button className="bg-cyan-400 text-slate-950 rounded-none p-4 font-bold" onClick={finishIntro}>Begin escape</button>
      </div>}
      {launch !== null && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#041a30]/80" role="status">
        <div className="holo-pane p-8 w-[85%] text-center launch-panel">
          <p className="text-xs tracking-widest text-cyan-300">PROJECT RECURSION // 07</p>
          <h2 className="font-display text-xl mt-5">TEMPORAL SYNC</h2>
          <div key={launch} className="launch-digit font-mono text-7xl text-cyan-100 my-6">0{launch}</div>
          <div className="h-1 bg-cyan-950"><div className="h-full bg-cyan-300 transition-all" style={{width: ((4-launch)/3*100)+'%'}}/></div>
          <p className="text-xs text-cyan-200 mt-4">ESTABLISHING TIMELINE</p>
        </div>
      </div>}
      {/* Pause Menu */}
      {hud.state === GameState.PAUSED && modal === 'NONE' && (
        <PauseOverlay
          hud={hud}
          onResume={handleResume}
          onRestart={handlePlay}
          onOpenSettings={() => setModal('SETTINGS')}
          onMainMenu={handleMainMenu}
        />
      )}

      {/* Game Over Screen */}
      {hud.state === GameState.GAME_OVER && modal === 'NONE' && (
        <GameOverOverlay
          hud={hud}
          onRestart={handlePlay}
          onMainMenu={handleMainMenu}
        />
      )}

      {/* Settings / How to Play / About Modals */}
      {modal === 'SETTINGS' && (
        <SettingsModal
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onResetScores={handleResetScores}
          onClose={() => setModal('NONE')}
        />
      )}

      {modal === 'HOW_TO_PLAY' && (
        <HowToPlayModal onClose={() => setModal('NONE')} />
      )}

      {modal === 'ABOUT' && (
        <AboutModal highScores={highScores} onClose={() => setModal('NONE')} />
      )}
    </main>
  );
}
