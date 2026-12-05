import {
  GameSettings,
  GraphicsQuality,
  HighScoreData,
  SwipeSensitivity,
} from './types';

const SETTINGS_KEY = 'run_it_back_alpha1_settings';
const SCORES_KEY = 'run_it_back_alpha1_scores';

export const DEFAULT_SETTINGS: GameSettings = {
  graphicsQuality: GraphicsQuality.HIGH,
  bloomIntensity: .22,
  reducedEffects: true,
  perspective: 'THIRD',
  showViewArms: true,
  motionEnabled: false,
  motionSensitivity: 1,
  motionDeadZone: 6,
  storyEveryRun: false,
  masterVolume: 1,
  ambienceVolume: 1,
  echoVolume: 1,
  musicVolume: .45,
  soundEnabled: true,
  soundVolume: 0.75,
  hapticsEnabled: true,
  swipeSensitivity: SwipeSensitivity.NORMAL,
};

export const DEFAULT_SCORES: HighScoreData = {
  bestScore: 0,
  bestDistance: 0,
  totalRewinds: 0,
  runsPlayed: 0,
};

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      motionEnabled: parsed.motionEnabled === true,
      motionSensitivity: typeof parsed.motionSensitivity==='number' && Number.isFinite(parsed.motionSensitivity)?Math.max(.5,Math.min(2,parsed.motionSensitivity)):1,
      motionDeadZone: typeof parsed.motionDeadZone==='number' && Number.isFinite(parsed.motionDeadZone)?Math.max(3,Math.min(15,parsed.motionDeadZone)):6,
      showViewArms: parsed.showViewArms !== false,
      perspective: parsed.perspective === 'FIRST' ? 'FIRST' : 'THIRD',
      reducedEffects: parsed.reducedEffects !== false,
      bloomIntensity: typeof parsed.bloomIntensity === 'number' && Number.isFinite(parsed.bloomIntensity) ? Math.max(0,Math.min(.55,parsed.bloomIntensity)) : .22,
      storyEveryRun: parsed.storyEveryRun === true,
      graphicsQuality:
        parsed.graphicsQuality &&
        Object.values(GraphicsQuality).includes(parsed.graphicsQuality)
          ? parsed.graphicsQuality
          : DEFAULT_SETTINGS.graphicsQuality,
      masterVolume: typeof parsed.masterVolume==='number' && Number.isFinite(parsed.masterVolume) ? Math.max(0,Math.min(1,parsed.masterVolume)) : DEFAULT_SETTINGS.masterVolume,
      ambienceVolume: typeof parsed.ambienceVolume==='number' && Number.isFinite(parsed.ambienceVolume) ? Math.max(0,Math.min(1,parsed.ambienceVolume)) : DEFAULT_SETTINGS.ambienceVolume,
      echoVolume: typeof parsed.echoVolume==='number' && Number.isFinite(parsed.echoVolume) ? Math.max(0,Math.min(1,parsed.echoVolume)) : DEFAULT_SETTINGS.echoVolume,
      musicVolume: typeof parsed.musicVolume==='number' && Number.isFinite(parsed.musicVolume) ? Math.max(0,Math.min(1,parsed.musicVolume)) : DEFAULT_SETTINGS.musicVolume,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_SETTINGS.soundEnabled,
      soundVolume:
        typeof parsed.soundVolume === 'number' &&
        parsed.soundVolume >= 0 &&
        parsed.soundVolume <= 1
          ? parsed.soundVolume
          : DEFAULT_SETTINGS.soundVolume,
      hapticsEnabled:
        typeof parsed.hapticsEnabled === 'boolean'
          ? parsed.hapticsEnabled
          : DEFAULT_SETTINGS.hapticsEnabled,
      swipeSensitivity:
        parsed.swipeSensitivity &&
        Object.values(SwipeSensitivity).includes(parsed.swipeSensitivity)
          ? parsed.swipeSensitivity
          : DEFAULT_SETTINGS.swipeSensitivity,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors in restricted WebViews
  }
}

export function loadHighScores(): HighScoreData {
  try {
    const raw = window.localStorage.getItem(SCORES_KEY);
    if (!raw) return { ...DEFAULT_SCORES };
    const parsed = JSON.parse(raw) as Partial<HighScoreData>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestDistance:
        typeof parsed.bestDistance === 'number' ? parsed.bestDistance : 0,
      totalRewinds:
        typeof parsed.totalRewinds === 'number' ? parsed.totalRewinds : 0,
      runsPlayed:
        typeof parsed.runsPlayed === 'number' ? parsed.runsPlayed : 0,
    };
  } catch {
    return { ...DEFAULT_SCORES };
  }
}

export function recordRunResult(
  score: number,
  distance: number,
  rewindsUsed: number
): { data: HighScoreData; isNewHighScore: boolean } {
  const prev = loadHighScores();
  const isNewHighScore = score > prev.bestScore && score > 0;
  const next: HighScoreData = {
    bestScore: Math.max(prev.bestScore, Math.floor(score)),
    bestDistance: Math.max(prev.bestDistance, Math.floor(distance)),
    totalRewinds: prev.totalRewinds + rewindsUsed,
    runsPlayed: prev.runsPlayed + 1,
  };
  try {
    window.localStorage.setItem(SCORES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return { data: next, isNewHighScore };
}

export function resetHighScores(): HighScoreData {
  const next = { ...DEFAULT_SCORES };
  try {
    window.localStorage.setItem(SCORES_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function triggerHaptic(
  enabled: boolean,
  pattern: number | number[]
): void {
  if (!enabled) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Haptics not supported on device
  }
}
