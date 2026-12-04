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
  speedKmh: 66,
  coinsCollected: 0,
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

  const handleTriggerAnchor = useCallback(() => {
    engineRef.current?.triggerAnchorAction();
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
          onTriggerAnchor={handleTriggerAnchor}
        />
      )}

      {/* Main Menu */}
      {hud.state === GameState.MENU && modal === 'NONE' && (
        <MainMenuOverlay
          highScores={highScores}
          onPlay={handlePlay}
          onOpenModal={setModal}
        />
      )}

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
