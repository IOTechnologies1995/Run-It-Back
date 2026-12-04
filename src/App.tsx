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
  speedKmh: 43,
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
    engineRef.current?.startNewRun();
  }, []);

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
      {hud.state === GameState.MENU && modal === 'NONE' && !intro && (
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
          <p>Recover temporal fragments. Tap to anchor and rewind. Collect 75 fragments and double tap to Surge forward.</p>
          <p className="text-xl font-bold">RUN.</p>
        </div>
        <button className="bg-cyan-400 text-slate-950 rounded-none p-4 font-bold" onClick={finishIntro}>Begin escape</button>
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
