import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  Volume2,
  VolumeX,
  Wrench,
  RotateCcw,
  Home,
  Megaphone,
  Smartphone,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Music,
  Wind,
  CloudFog,
  LogOut,
} from 'lucide-react';
import { SoundEngine } from './game/audio';
import { fmtNum, fmtRupees, getLevelConfig, STRINGS, UPGRADE_DEFS } from './game/data';
import { ChickenDeliveryEngine } from './game/engine';
import { loadSaveData, saveSaveData } from './game/storage';
import {
  FailReason,
  GameState,
  HudSnapshot,
  Language,
  RoundSummary,
  SaveData,
  UpgradeKey,
} from './game/types';
import { GameOverOverlay } from './components/GameOverOverlay';
import { UpgradeShop } from './components/UpgradeShop';

const TITLE_HERO_IMAGE = '/src/assets/images/himalayan_morning_bg_1798433355390.jpg';

const INITIAL_HUD: HudSnapshot = {
  timeRemaining: 48,
  timeLimit: 48,
  progress: 0,
  speedKmh: 0,
  eggsAlive: 0,
  eggsTotal: 4,
  chicksAlive: 0,
  eggsAirborne: 0,
  eggsBroken: 0,
  catches: 0,
  dogsScared: 0,
  hornCooldown: 0,
  wingCooldown: 0,
  scooterTiltDeg: 0,
  liveTipEstimate: 45,
  hasHatchWarning: false,
  level: getLevelConfig(1),
  comboFlash: 0,
  weather: 'clear',
  mistLevel: 0,
  windStrength: 0,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ChickenDeliveryEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);
  const gyroListenerRef = useRef<((e: DeviceOrientationEvent) => void) | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [loadedCount, setLoadedCount] = useState(0);
  const [showShop, setShowShop] = useState(false);
  const [summary, setSummary] = useState<RoundSummary | null>(null);
  const [failInfo, setFailInfo] = useState<{ reason: FailReason; eggsBroken: number; timeUsed: number }>({
    reason: 'eggs',
    eggsBroken: 0,
    timeUsed: 0,
  });
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [forceLandscape, setForceLandscape] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [tiltStatus, setTiltStatus] = useState<'off' | 'on' | 'unsupported'>('off');
  const [activeTouchGas, setActiveTouchGas] = useState(false);
  const [activeTouchBrake, setActiveTouchBrake] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [exitMode, setExitMode] = useState<'home' | 'leave_game'>('leave_game');
  const [noPrevPageNotice, setNoPrevPageNotice] = useState(false);

  const exitReturnPlayingRef = useRef(false);
  const guardPushedRef = useRef(false);
  const leavingWholeGameRef = useRef(false);
  const gameStateRef = useRef<GameState>(gameState);
  const showShopRef = useRef(showShop);
  const showExitConfirmRef = useRef(showExitConfirm);

  gameStateRef.current = gameState;
  showShopRef.current = showShop;
  showExitConfirmRef.current = showExitConfirm;

  const lang: Language = save.lang;

  // Persist save changes
  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      saveSaveData(next);
      return next;
    });
  }, []);

  // Detect mobile / portrait viewport to auto-rotate gameplay into wide landscape mode
  useEffect(() => {
    const updateViewportMode = () => {
      const touchCapable =
        'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
      const isPortraitMobile = window.innerHeight > window.innerWidth && window.innerWidth <= 900;
      setIsTouchDevice(touchCapable);
      setForceLandscape(isPortraitMobile);
    };
    updateViewportMode();
    window.addEventListener('resize', updateViewportMode);
    window.addEventListener('orientationchange', updateViewportMode);
    return () => {
      window.removeEventListener('resize', updateViewportMode);
      window.removeEventListener('orientationchange', updateViewportMode);
    };
  }, []);

  // Initialize audio & physics engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const sound = new SoundEngine();
    sound.setMuted(save.muted);
    sound.setMusicMuted(save.musicMuted);
    soundRef.current = sound;

    const engine = new ChickenDeliveryEngine(canvas, sound, {
      onHudUpdate: (snap) => setHud(snap),
      onRoundComplete: (roundSummary) => {
        setSummary(roundSummary);
        setGameState('ROUND_SUMMARY');
        updateSave((prev) => ({
          ...prev,
          money: prev.money + roundSummary.totalEarned,
          level: Math.max(prev.level, roundSummary.level + 1),
          totalDelivered: prev.totalDelivered + roundSummary.eggsDelivered,
          totalHatched: prev.totalHatched + roundSummary.chicksDelivered,
          totalCatches: prev.totalCatches + roundSummary.catches,
          bestEarnings: Math.max(prev.bestEarnings, roundSummary.totalEarned),
        }));
      },
      onGameOver: (reason, eggsBroken, timeUsed) => {
        setFailInfo({ reason, eggsBroken, timeUsed });
        setGameState('GAME_OVER');
      },
    });
    engine.setConfig(save.lang, save.upgrades);
    engine.prepareLevel(save.level, true);
    engine.setState('TITLE_MENU');
    engine.startLoop();
    engineRef.current = engine;

    return () => {
      engine.stopLoop();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep engine synced with language, upgrades, audio & music mute
  useEffect(() => {
    engineRef.current?.setConfig(save.lang, save.upgrades);
    soundRef.current?.setMuted(save.muted);
    soundRef.current?.setMusicMuted(save.musicMuted);
  }, [save.lang, save.upgrades, save.muted, save.musicMuted]);

  // Keyboard controls (PC: D/Right = speed up, A/Left = brake, W/S or Up/Down = lean, Space = catch, H = horn)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showExitConfirm) {
        if (e.key === 'Escape') {
          setShowExitConfirm(false);
          if (exitReturnPlayingRef.current) {
            exitReturnPlayingRef.current = false;
            engineRef.current?.setState('PLAYING');
            setGameState('PLAYING');
          }
        }
        return;
      }

      if (showShop) {
        if (e.key === 'Escape') setShowShop(false);
        return;
      }

      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        if (gameState === 'PLAYING') {
          engineRef.current?.setState('PAUSED');
          setGameState('PAUSED');
        } else if (gameState === 'PAUSED') {
          engineRef.current?.setState('PLAYING');
          setGameState('PLAYING');
        }
        return;
      }

      if (gameState === 'LOADING_EGGS') {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          const lvlCfg = getLevelConfig(save.level);
          if (loadedCount < lvlCfg.eggCount) {
            const count = engineRef.current?.loadNextEgg(true) ?? loadedCount;
            setLoadedCount(count);
          } else {
            engineRef.current?.beginRide();
            setGameState('PLAYING');
          }
        } else if (e.key.toLowerCase() === 'd' || e.key === 'ArrowRight') {
          engineRef.current?.beginRide();
          setGameState('PLAYING');
        }
        return;
      }

      if (gameState !== 'PLAYING') return;

      const k = e.key.toLowerCase();
      if (k === 'd' || e.key === 'ArrowRight') {
        engineRef.current?.setInput({ gas: true });
      } else if (k === 'a' || e.key === 'ArrowLeft') {
        engineRef.current?.setInput({ brake: true });
      } else if (k === 'w' || e.key === 'ArrowUp') {
        e.preventDefault();
        engineRef.current?.setInput({ leanBack: true });
      } else if (k === 's' || e.key === 'ArrowDown') {
        e.preventDefault();
        engineRef.current?.setInput({ leanForward: true });
      } else if (e.key === ' ') {
        e.preventDefault();
        engineRef.current?.triggerWingCatch();
      } else if (k === 'h' || k === 'e') {
        engineRef.current?.triggerHorn();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'd' || e.key === 'ArrowRight') {
        engineRef.current?.setInput({ gas: false });
      } else if (k === 'a' || e.key === 'ArrowLeft') {
        engineRef.current?.setInput({ brake: false });
      } else if (k === 'w' || e.key === 'ArrowUp') {
        engineRef.current?.setInput({ leanBack: false });
      } else if (k === 's' || e.key === 'ArrowDown') {
        engineRef.current?.setInput({ leanForward: false });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [gameState, loadedCount, save.level, showShop, showExitConfirm]);

  // Intercept browser/mobile Back button so leaving asks first and returns to the previous page without closing the tab
  useEffect(() => {
    const GUARD_FLAG = 'chickenDeliveryGuard';
    try {
      if (!window.history.state || !window.history.state[GUARD_FLAG]) {
        window.history.pushState({ [GUARD_FLAG]: true }, '');
        guardPushedRef.current = true;
      } else {
        guardPushedRef.current = true;
      }
    } catch {
      guardPushedRef.current = false;
    }

    const onPopState = () => {
      if (leavingWholeGameRef.current) return;

      try {
        window.history.pushState({ [GUARD_FLAG]: true }, '');
        guardPushedRef.current = true;
      } catch {
        // ignore
      }

      if (showShopRef.current) {
        setShowShop(false);
        return;
      }

      if (showExitConfirmRef.current) {
        setShowExitConfirm(false);
        setNoPrevPageNotice(false);
        if (exitReturnPlayingRef.current) {
          exitReturnPlayingRef.current = false;
          engineRef.current?.setState('PLAYING');
          setGameState('PLAYING');
        }
        return;
      }

      if (gameStateRef.current === 'PLAYING') {
        exitReturnPlayingRef.current = true;
        engineRef.current?.setState('PAUSED');
        setGameState('PAUSED');
      } else {
        exitReturnPlayingRef.current = false;
      }
      setNoPrevPageNotice(false);
      setExitMode('leave_game');
      setShowExitConfirm(true);
    };

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (leavingWholeGameRef.current) return;
      if (gameStateRef.current === 'PLAYING' || gameStateRef.current === 'LOADING_EGGS') {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('popstate', onPopState);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);

  // Clean up gyro listener on unmount
  useEffect(() => {
    return () => {
      if (gyroListenerRef.current) {
        window.removeEventListener('deviceorientation', gyroListenerRef.current);
      }
    };
  }, []);

  const toggleTilt = async () => {
    if (tiltStatus === 'on') {
      if (gyroListenerRef.current) {
        window.removeEventListener('deviceorientation', gyroListenerRef.current);
        gyroListenerRef.current = null;
      }
      engineRef.current?.setInput({ tiltAxis: 0 });
      setTiltStatus('off');
      return;
    }

    const DOE = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    try {
      if (typeof DOE !== 'undefined' && typeof DOE.requestPermission === 'function') {
        const res = await DOE.requestPermission();
        if (res !== 'granted') {
          setTiltStatus('unsupported');
          return;
        }
      }
      if (typeof window.DeviceOrientationEvent === 'undefined') {
        setTiltStatus('unsupported');
        return;
      }
      const handler = (ev: DeviceOrientationEvent) => {
        // When rotated into CSS landscape on a portrait phone, tilt along gamma feels forward/back
        const useLandscapeAxis = window.innerWidth > window.innerHeight && !forceLandscape;
        const angle = useLandscapeAxis ? ev.beta ?? 0 : ev.gamma ?? 0;
        const normalized = Math.max(-1, Math.min(1, angle / 22));
        engineRef.current?.setInput({ tiltAxis: normalized });
      };
      gyroListenerRef.current = handler;
      window.addEventListener('deviceorientation', handler);
      setTiltStatus('on');
    } catch {
      setTiltStatus('unsupported');
    }
  };

  const startLoadingPhase = useCallback(
    (levelNum: number) => {
      soundRef.current?.unlock();
      soundRef.current?.startMusic(0.5);
      // Try native landscape orientation lock on supported Android/mobile browsers too
      try {
        const orient = screen.orientation as unknown as { lock?: (mode: string) => Promise<void> };
        void orient?.lock?.('landscape')?.catch(() => {});
      } catch {
        // fallback is our seamless CSS rotated landscape wrapper
      }
      setShowShop(false);
      setSummary(null);
      engineRef.current?.setConfig(save.lang, save.upgrades);
      const lvl = engineRef.current?.prepareLevel(levelNum, false);
      if (lvl) {
        setHud((prev) => ({ ...prev, level: lvl, timeRemaining: lvl.timeLimit, timeLimit: lvl.timeLimit, eggsTotal: lvl.eggCount, eggsAlive: 0, progress: 0 }));
      }
      setLoadedCount(0);
      engineRef.current?.setState('LOADING_EGGS');
      setGameState('LOADING_EGGS');
    },
    [save.lang, save.upgrades]
  );

  const handleLoadOneEgg = () => {
    soundRef.current?.unlock();
    const count = engineRef.current?.loadNextEgg(true) ?? loadedCount;
    setLoadedCount(count);
  };

  const handleLoadAllEggs = () => {
    soundRef.current?.unlock();
    const target = getLevelConfig(save.level).eggCount;
    let c = loadedCount;
    while (c < target) {
      c = engineRef.current?.loadNextEgg(c === target - 1) ?? target;
    }
    setLoadedCount(c);
  };

  const handleBeginRide = () => {
    soundRef.current?.unlock();
    engineRef.current?.beginRide();
    setGameState('PLAYING');
  };

  const handleBuyUpgrade = (key: UpgradeKey) => {
    const def = UPGRADE_DEFS.find((d) => d.key === key);
    if (!def) return;
    const lvl = save.upgrades[key];
    if (lvl >= def.maxLevel) return;
    const cost = def.costs[lvl];
    if (save.money < cost) return;
    soundRef.current?.playUpgradeBuy();
    updateSave((prev) => ({
      ...prev,
      money: prev.money - cost,
      upgrades: {
        ...prev.upgrades,
        [key]: prev.upgrades[key] + 1,
      },
    }));
  };

  const toggleMute = () => {
    soundRef.current?.unlock();
    updateSave((prev) => ({ ...prev, muted: !prev.muted }));
  };

  const toggleMusic = () => {
    soundRef.current?.unlock();
    updateSave((prev) => {
      const nextMusicMuted = !prev.musicMuted;
      if (!nextMusicMuted && !prev.muted) {
        soundRef.current?.startMusic(gameState === 'PLAYING' ? 0.95 : 0.5);
      }
      return { ...prev, musicMuted: nextMusicMuted };
    });
  };

  const toggleLang = () => {
    updateSave((prev) => ({ ...prev, lang: prev.lang === 'ne' ? 'en' : 'ne' }));
  };

  const handleTouchZoneDown = (side: 'left' | 'right') => {
    if (gameState !== 'PLAYING') return;
    soundRef.current?.unlock();
    if (side === 'right') {
      setActiveTouchGas(true);
      engineRef.current?.setInput({ touchGas: true });
    } else {
      setActiveTouchBrake(true);
      engineRef.current?.setInput({ touchBrake: true });
    }
  };

  const handleTouchZoneUp = (side: 'left' | 'right') => {
    if (side === 'right') {
      setActiveTouchGas(false);
      engineRef.current?.setInput({ touchGas: false });
    } else {
      setActiveTouchBrake(false);
      engineRef.current?.setInput({ touchBrake: false });
    }
  };

  const requestExit = (mode: 'home' | 'leave_game' = 'home') => {
    if (gameState === 'PLAYING') {
      exitReturnPlayingRef.current = true;
      engineRef.current?.setState('PAUSED');
      setGameState('PAUSED');
    } else {
      exitReturnPlayingRef.current = false;
    }
    setNoPrevPageNotice(false);
    setExitMode(mode);
    setShowExitConfirm(true);
  };

  const cancelExit = () => {
    setShowExitConfirm(false);
    setNoPrevPageNotice(false);
    if (exitReturnPlayingRef.current) {
      exitReturnPlayingRef.current = false;
      engineRef.current?.setState('PLAYING');
      setGameState('PLAYING');
    }
  };

  const goHome = () => {
    setShowExitConfirm(false);
    setNoPrevPageNotice(false);
    exitReturnPlayingRef.current = false;
    setShowShop(false);
    engineRef.current?.prepareLevel(save.level, true);
    engineRef.current?.setState('TITLE_MENU');
    setGameState('TITLE_MENU');
  };

  // Navigate back to the previous page in this same tab (NEVER calls window.close())
  const leaveToPreviousPage = () => {
    const referrer = document.referrer;
    let safeReferrer: string | null = null;
    if (referrer) {
      try {
        const parsed = new URL(referrer);
        if (
          (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
          parsed.href !== window.location.href
        ) {
          safeReferrer = parsed.href;
        }
      } catch {
        safeReferrer = null;
      }
    }

    const stepsBack = guardPushedRef.current ? -2 : -1;
    const minHistoryNeeded = guardPushedRef.current ? 3 : 2;
    const hasPreviousHistory = window.history.length >= minHistoryNeeded;

    if (!hasPreviousHistory && !safeReferrer) {
      setNoPrevPageNotice(true);
      return;
    }

    leavingWholeGameRef.current = true;
    soundRef.current?.stopEngine();
    soundRef.current?.stopMusic();
    setShowExitConfirm(false);

    if (hasPreviousHistory) {
      window.history.go(stepsBack);
      // Fallback in case history entry stayed on same page
      if (safeReferrer) {
        const currentUrl = window.location.href;
        window.setTimeout(() => {
          if (window.location.href === currentUrl) {
            window.location.replace(safeReferrer);
          }
        }, 250);
      }
    } else if (safeReferrer) {
      window.location.replace(safeReferrer);
    }
  };

  const currentLevelCfg = getLevelConfig(save.level);
  const timeUrgent = hud.timeRemaining <= 10;

  return (
    <div className={forceLandscape ? 'mobile-landscape-rotated overflow-hidden bg-[#1e2620]' : 'relative w-full h-full overflow-hidden bg-[#1e2620]'}>
      {/* Live 2D Physics Game Canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full block"
      />

      {/* Mobile Touch Drive Zones (left = brake, right = gas, tap upper area or airborne eggs = catch) */}
      {gameState === 'PLAYING' && (
        <div className="absolute inset-0 z-10 flex flex-col pointer-events-auto">
          {/* Upper tap-to-catch zone */}
          <div
            className="h-[52%] w-full"
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              soundRef.current?.unlock();
              engineRef.current?.triggerWingCatch();
            }}
          />
          {/* Lower left/right hold zones for brake & gas */}
          <div className="flex flex-1 w-full">
            <div
              className="flex-1 h-full"
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                if (hud.eggsAirborne > 0) {
                  engineRef.current?.triggerWingCatch();
                }
                handleTouchZoneDown('left');
              }}
              onPointerUp={() => handleTouchZoneUp('left')}
              onPointerCancel={() => handleTouchZoneUp('left')}
              onPointerLeave={() => handleTouchZoneUp('left')}
            />
            <div
              className="flex-1 h-full"
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                if (hud.eggsAirborne > 0) {
                  engineRef.current?.triggerWingCatch();
                }
                handleTouchZoneDown('right');
              }}
              onPointerUp={() => handleTouchZoneUp('right')}
              onPointerCancel={() => handleTouchZoneUp('right')}
              onPointerLeave={() => handleTouchZoneUp('right')}
            />
          </div>
        </div>
      )}

      {/* ---------------- TITLE SCREEN ---------------- */}
      {gameState === 'TITLE_MENU' && (
        <div className="absolute inset-0 z-30 flex flex-col justify-between overflow-hidden">
          {/* Storybook Himalayan Village Backdrop */}
          {!heroImgFailed ? (
            <img
              src={TITLE_HERO_IMAGE}
              alt="Nepali Himalayan village road with prayer flags"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          ) : null}
          {/* Warm measured scrim for high legibility */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#19201b]/88 via-[#19201b]/42 to-[#19201b]/28" />

          {/* Minimal top utility row */}
          <div className="relative z-10 flex items-center justify-between px-5 sm:px-8 pt-5">
            <div className="text-sm font-semibold text-[#fdf6e7] tracking-wide drop-shadow-sm font-num">
              {STRINGS.dayPrefix[lang]} {fmtNum(save.level, lang)} · {fmtRupees(save.money, lang)}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={toggleLang}
                className="px-3.5 py-2 rounded-lg bg-[#1d241f]/65 hover:bg-[#1d241f]/85 text-[#fdf6e7] text-xs font-bold backdrop-blur-xs border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                {lang === 'ne' ? 'EN' : 'नेपाली'}
              </button>
              <button
                onClick={toggleMusic}
                aria-label={save.musicMuted ? 'Enable music' : 'Mute music'}
                title={lang === 'ne' ? 'संगीत' : 'Music'}
                className={`w-9 h-9 rounded-lg backdrop-blur-xs border flex items-center justify-center transition-colors cursor-pointer ${
                  save.musicMuted || save.muted
                    ? 'bg-[#1d241f]/50 text-[#b7ae9e] border-white/10'
                    : 'bg-[#1d241f]/75 text-[#ffd768] border-[#ffd768]/40'
                }`}
              >
                <Music className="w-4 h-4" />
              </button>
              <button
                onClick={toggleMute}
                aria-label={save.muted ? 'Unmute' : 'Mute'}
                className="w-9 h-9 rounded-lg bg-[#1d241f]/65 hover:bg-[#1d241f]/85 text-[#fdf6e7] flex items-center justify-center backdrop-blur-xs border border-white/15 transition-colors cursor-pointer"
              >
                {save.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => requestExit('leave_game')}
                aria-label={STRINGS.exitBtn[lang]}
                title={STRINGS.exitBtn[lang]}
                className="h-9 px-3 rounded-lg bg-[#1d241f]/65 hover:bg-[#b83f28]/85 text-[#fdf6e7] flex items-center gap-1.5 text-xs font-bold backdrop-blur-xs border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{STRINGS.exitBtn[lang]}</span>
              </button>
            </div>
          </div>

          {/* Center-bottom editorial title lockup (compact for landscape phones too!) */}
          <div className="relative z-10 px-5 sm:px-10 pb-5 sm:pb-10 max-w-2xl">
            <p className="text-base sm:text-2xl font-bold text-[#ffd768] drop-shadow-sm mb-1">
              {STRINGS.taglineNe}
            </p>
            <h1 className="font-display text-3xl sm:text-6xl font-extrabold text-[#fffaf0] leading-[1.05] tracking-tight drop-shadow-md text-balance">
              {lang === 'ne' ? STRINGS.titleNe : STRINGS.titleEn}
            </h1>
            <p className="mt-1.5 text-xs sm:text-base text-[#f0e8d7]/92 max-w-lg leading-snug sm:leading-relaxed drop-shadow-xs">
              {lang === 'ne'
                ? 'भाडा तिर्ने बेला भयो। स्कुटरमा अण्डा बाँधेर खाल्डा, झोलुङ्गे पुल र सुतेका कुकुर छल्दै घर पुर्‍याऊ!'
                : 'Rent is due. Strap your eggs to a tiny scooter and race over potholes, bridges, and sleeping dogs.'}
            </p>

            {/* Primary CTA + Upgrades */}
            <div className="mt-4 sm:mt-6 flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                onClick={() => startLoadingPhase(save.level)}
                className="flex items-center gap-2 px-6 py-2.5 sm:px-7 sm:py-3.5 rounded-xl bg-[#d95035] hover:bg-[#c24228] text-[#fffaf2] font-extrabold text-sm sm:text-lg shadow-lg active:scale-95 transition-all cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                {STRINGS.play[lang]}
              </button>
              <button
                onClick={() => setShowShop(true)}
                className="flex items-center gap-2 px-4 py-2.5 sm:px-5 sm:py-3.5 rounded-xl bg-[#f7f1e3]/95 hover:bg-white text-[#23201b] font-bold text-xs sm:text-base shadow-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <Wrench className="w-4 h-4 text-[#2a6f5b]" />
                {STRINGS.upgrades[lang]}
              </button>
            </div>

            <p className="mt-2.5 sm:mt-4 text-[11px] sm:text-xs text-[#e8dec8]/85 leading-relaxed">
              {isTouchDevice ? STRINGS.controlsMobile[lang] : STRINGS.controlsPc[lang]}
            </p>
          </div>
        </div>
      )}

      {/* ---------------- LOADING EGGS PHASE ---------------- */}
      {gameState === 'LOADING_EGGS' && (
        <div className="absolute inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 pointer-events-none">
          {/* Top info */}
          <div className="flex items-center justify-between gap-4 pointer-events-auto">
            <div className="bg-[#f8f2e4]/92 backdrop-blur-xs rounded-xl px-4 py-2.5 border border-[#e0d4be] shadow-sm">
              <div className="text-xs font-semibold text-[#6e6456]">
                {STRINGS.dayPrefix[lang]} {fmtNum(currentLevelCfg.id, lang)} ·{' '}
                {lang === 'ne' ? currentLevelCfg.nameNe : currentLevelCfg.nameEn}
              </div>
              <div className="text-sm font-bold text-[#1f1b16] mt-0.5">
                {STRINGS.rentDue[lang]}:{' '}
                <span className="font-num text-[#b83f28]">
                  {fmtRupees(currentLevelCfg.rentDue, lang)}
                </span>
              </div>
            </div>
            <button
              onClick={() => requestExit('home')}
              aria-label={STRINGS.home[lang]}
              className="w-10 h-10 rounded-xl bg-[#f8f2e4]/92 border border-[#e0d4be] text-[#2b2620] flex items-center justify-center hover:bg-white shadow-sm cursor-pointer"
            >
              <Home className="w-4 h-4" />
            </button>
          </div>

          {/* Interactive Egg Loading Straw Tray along the bottom */}
          <div className="mx-auto w-full max-w-lg bg-[#f8f2e4]/95 backdrop-blur-sm rounded-2xl p-3 sm:p-5 border border-[#ddd0b8] shadow-xl pointer-events-auto animate-fade-in-up">
            <div className="flex items-center justify-between gap-3 mb-1.5 sm:mb-3">
              <div>
                <h2 className="text-sm sm:text-lg font-extrabold text-[#1f1b16]">
                  {loadedCount >= currentLevelCfg.eggCount
                    ? STRINGS.loadReady[lang]
                    : STRINGS.loadHint[lang]}
                </h2>
                <p className="text-xs text-[#695f50] font-num">
                  {fmtNum(loadedCount, lang)} / {fmtNum(currentLevelCfg.eggCount, lang)}{' '}
                  {lang === 'ne' ? 'अण्डा टोकरीमा' : 'eggs in basket'}
                </p>
              </div>
              {loadedCount < currentLevelCfg.eggCount && (
                <button
                  onClick={handleLoadAllEggs}
                  className="px-3.5 py-2 rounded-lg bg-[#eae0cc] hover:bg-[#dfd3bb] text-[#2c251d] text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  {STRINGS.loadAll[lang]}
                </button>
              )}
            </div>

            {/* Egg slots to tap & drop into scooter basket */}
            <div className="flex items-center justify-center gap-2 sm:gap-3 py-1 min-h-[52px]">
              {Array.from({ length: currentLevelCfg.eggCount }).map((_, idx) => {
                const isLoaded = idx < loadedCount;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={isLoaded ? undefined : handleLoadOneEgg}
                    disabled={isLoaded}
                    aria-label={isLoaded ? 'Loaded egg' : 'Load egg into basket'}
                    className={`relative w-11 h-14 sm:w-12 sm:h-15 flex items-center justify-center transition-all ${
                      isLoaded
                        ? 'opacity-25 scale-90 cursor-default'
                        : 'cursor-pointer hover:-translate-y-1.5 active:scale-90 animate-egg-bob'
                    }`}
                    style={{ animationDelay: `${idx * 0.14}s` }}
                  >
                    <svg viewBox="0 0 40 52" className="w-full h-full drop-shadow-sm">
                      <ellipse
                        cx="20"
                        cy="27"
                        rx="15"
                        ry="20"
                        fill={idx % 2 === 0 ? '#f9efe0' : '#f1dfc2'}
                        stroke="#42301e"
                        strokeWidth="2.8"
                      />
                      <ellipse cx="15" cy="19" rx="4" ry="7" fill="rgba(255,255,255,0.65)" transform="rotate(14 15 19)" />
                    </svg>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-end gap-2.5">
              <button
                onClick={() => setShowShop(true)}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#e8decb] hover:bg-[#ddd0b8] text-[#2b251e] text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Wrench className="w-4 h-4" />
                {STRINGS.upgrades[lang]}
              </button>
              <button
                onClick={handleBeginRide}
                disabled={loadedCount === 0}
                className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-extrabold text-sm sm:text-base transition-all whitespace-nowrap ${
                  loadedCount > 0
                    ? 'bg-[#2a8f7c] hover:bg-[#237a69] text-[#fffaf2] cursor-pointer active:scale-95 shadow-md'
                    : 'bg-[#dfd6c4] text-[#8d8374] cursor-not-allowed'
                }`}
              >
                {STRINGS.go[lang]}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- ACTIVE PLAY HUD ---------------- */}
      {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
        <>
          <div className="absolute top-0 inset-x-0 z-20 p-3 sm:p-4 pointer-events-none">
            <div className="flex items-start justify-between gap-3">
              {/* Left HUD: Egg tally + Live Tip */}
              <div className="flex items-center gap-3 sm:gap-5 bg-[#1b221d]/76 backdrop-blur-xs text-[#fbf5e8] px-3.5 sm:px-4 py-2 rounded-xl border border-white/12">
                <div className="flex items-center gap-2">
                  <svg viewBox="0 0 24 30" className="w-4 h-5 shrink-0">
                    <ellipse cx="12" cy="15" rx="9" ry="12" fill="#f9efe0" stroke="#3c2b1a" strokeWidth="2" />
                  </svg>
                  <span className="font-num font-bold text-base sm:text-lg leading-none">
                    {fmtNum(hud.eggsAlive + hud.chicksAlive, lang)}
                    <span className="text-xs text-[#cfc5b2]">/{fmtNum(hud.eggsTotal, lang)}</span>
                  </span>
                </div>
                {hud.chicksAlive > 0 && (
                  <span className="text-xs font-bold text-[#ffe052] whitespace-nowrap">
                    🐥 {fmtNum(hud.chicksAlive, lang)}
                  </span>
                )}
                <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#e5dccb] border-l border-white/15 pl-4 font-num">
                  <span>{lang === 'ne' ? 'टिप' : 'Tip'}</span>
                  <span className="font-bold text-[#a7f3a0]">+{fmtRupees(hud.liveTipEstimate, lang)}</span>
                </div>
                {(hud.mistLevel > 0.25 || Math.abs(hud.windStrength) > 0.28) && (
                  <div className="hidden sm:flex items-center gap-2 text-[11px] font-semibold border-l border-white/15 pl-3 text-[#dbeeff]">
                    {hud.mistLevel > 0.25 && (
                      <span className="flex items-center gap-1 whitespace-nowrap">
                        <CloudFog className="w-3.5 h-3.5 text-[#cfe4f2]" />
                        {lang === 'ne' ? 'कुहिरो' : 'Mist'}
                      </span>
                    )}
                    {Math.abs(hud.windStrength) > 0.28 && (
                      <span className="flex items-center gap-1 whitespace-nowrap text-[#ffe3a3]">
                        <Wind className="w-3.5 h-3.5" />
                        {hud.windStrength >= 0 ? '→' : '←'}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Center HUD: Timer & compact route progress bar */}
              <div className="flex flex-col items-center gap-1.5 flex-1 max-w-[260px] pt-0.5">
                <div
                  className={`font-num text-xl sm:text-2xl font-extrabold leading-none drop-shadow-sm ${
                    timeUrgent ? 'text-[#ff785a]' : 'text-[#fffaf0]'
                  }`}
                >
                  {fmtNum(Math.ceil(hud.timeRemaining), lang)}s
                </div>
                <div className="relative w-full h-2 rounded-full bg-black/40 border border-white/15 overflow-visible">
                  <div
                    className="h-full rounded-full bg-[#ffd147] transition-all duration-100"
                    style={{ width: `${Math.round(hud.progress * 100)}%` }}
                  />
                  <span
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#fffaf0] border-2 border-[#c94a32] shadow-sm"
                    style={{ left: `${Math.round(hud.progress * 100)}%` }}
                  />
                </div>
              </div>

              {/* Right HUD: Music, Mute, Pause */}
              <div className="flex items-center gap-1.5 pointer-events-auto">
                <button
                  onClick={toggleMusic}
                  aria-label={save.musicMuted ? 'Enable music' : 'Mute music'}
                  className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center cursor-pointer ${
                    save.musicMuted || save.muted
                      ? 'bg-[#1b221d]/55 text-[#afa696] border-white/10'
                      : 'bg-[#1b221d]/76 text-[#ffd768] border-[#ffd768]/35'
                  }`}
                >
                  <Music className="w-4 h-4" />
                </button>
                <button
                  onClick={toggleMute}
                  aria-label={save.muted ? 'Unmute' : 'Mute'}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#1b221d]/76 hover:bg-[#1b221d]/92 text-[#fbf5e8] border border-white/12 flex items-center justify-center cursor-pointer"
                >
                  {save.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => {
                    const next = gameState === 'PLAYING' ? 'PAUSED' : 'PLAYING';
                    engineRef.current?.setState(next);
                    setGameState(next);
                  }}
                  aria-label={STRINGS.pause[lang]}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#1b221d]/76 hover:bg-[#1b221d]/92 text-[#fbf5e8] border border-white/12 flex items-center justify-center cursor-pointer"
                >
                  {gameState === 'PAUSED' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Subtle contextual hatch alert */}
            {hud.hasHatchWarning && (
              <div className="mt-2 flex justify-center">
                <span className="px-3 py-1 rounded-lg bg-[#ffd147] text-[#2a1f10] text-xs font-extrabold shadow-sm">
                  {STRINGS.hatchAlert[lang]}
                </span>
              </div>
            )}

          </div>

          {/* Ergonomic Two-Thumb Playing Controls (spacious left/right corners for mobile landscape & desktop) */}
          <div
            className="absolute bottom-0 inset-x-0 z-20 flex items-end justify-between gap-3 pointer-events-none"
            style={{
              paddingLeft: 'max(14px, env(safe-area-inset-left))',
              paddingRight: 'max(14px, env(safe-area-inset-right))',
              paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
            }}
          >
            {/* LEFT THUMB CLUSTER: Tilt toggle neatly above + Brake + Lean Back/Forward ALWAYS accessible */}
            <div className="flex flex-col items-start gap-2 pointer-events-auto">
              {isTouchDevice && (
                <button
                  type="button"
                  onClick={toggleTilt}
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border flex items-center gap-1 cursor-pointer transition-colors ${
                    tiltStatus === 'on'
                      ? 'bg-[#2a8f7c] text-white border-[#7fe0cc]'
                      : 'bg-[#1b221d]/68 text-[#e8decb] border-white/15'
                  }`}
                >
                  <Smartphone className="w-3 h-3" />
                  {tiltStatus === 'on' ? STRINGS.tiltOn[lang] : STRINGS.tiltOff[lang]}
                </button>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onPointerDown={() => handleTouchZoneDown('left')}
                  onPointerUp={() => handleTouchZoneUp('left')}
                  onPointerCancel={() => handleTouchZoneUp('left')}
                  onPointerLeave={() => handleTouchZoneUp('left')}
                  className={`h-14 min-w-[74px] sm:min-w-[88px] px-4 rounded-2xl font-extrabold text-sm border-2 shadow-lg transition-all cursor-pointer select-none ${
                    activeTouchBrake
                      ? 'bg-[#c94a32] text-white border-[#ffb09f] scale-95'
                      : 'bg-[#1b221d]/76 text-[#fbf5e8] border-white/22 backdrop-blur-xs'
                  }`}
                >
                  {STRINGS.brakeBtn[lang]}
                </button>

                {/* Lean buttons always visible on mobile AND desktop for crisp balance control */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Lean back"
                    onPointerDown={() => engineRef.current?.setInput({ leanBack: true })}
                    onPointerUp={() => engineRef.current?.setInput({ leanBack: false })}
                    onPointerCancel={() => engineRef.current?.setInput({ leanBack: false })}
                    onPointerLeave={() => engineRef.current?.setInput({ leanBack: false })}
                    className="w-11 h-12 sm:w-12 sm:h-13 rounded-xl bg-[#1b221d]/72 active:bg-[#35443a] text-[#fbf5e8] border border-white/20 flex items-center justify-center shadow-md cursor-pointer active:scale-95"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Lean forward"
                    onPointerDown={() => engineRef.current?.setInput({ leanForward: true })}
                    onPointerUp={() => engineRef.current?.setInput({ leanForward: false })}
                    onPointerCancel={() => engineRef.current?.setInput({ leanForward: false })}
                    onPointerLeave={() => engineRef.current?.setInput({ leanForward: false })}
                    className="w-11 h-12 sm:w-12 sm:h-13 rounded-xl bg-[#1b221d]/72 active:bg-[#35443a] text-[#fbf5e8] border border-white/20 flex items-center justify-center shadow-md cursor-pointer active:scale-95"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT THUMB CLUSTER: Horn + Wing Catch stacked neatly above large Gas pad */}
            <div className="flex flex-col items-end gap-2 pointer-events-auto">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerHorn()}
                  disabled={hud.hornCooldown > 0}
                  className={`h-11 px-3.5 rounded-xl font-bold text-xs border-2 flex items-center gap-1.5 shadow-md transition-all cursor-pointer whitespace-nowrap ${
                    save.upgrades.horn > 0
                      ? hud.hornCooldown > 0
                        ? 'bg-[#1b221d]/50 text-[#a69c8b] border-white/10'
                        : 'bg-[#f2bd32] text-[#261c0a] border-[#ffe38a] hover:bg-[#e5ae22] active:scale-95'
                      : 'bg-[#1b221d]/62 text-[#cfc5b2] border-white/15'
                  }`}
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  {STRINGS.hornBtn[lang]}
                </button>

                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.triggerWingCatch()}
                  className={`h-11 min-w-[78px] px-4 rounded-xl font-extrabold text-xs sm:text-sm border-2 shadow-md transition-all cursor-pointer whitespace-nowrap ${
                    hud.eggsAirborne > 0
                      ? 'bg-[#d95035] text-white border-[#ffcf9f] shadow-lg scale-105 animate-pulse'
                      : 'bg-[#f7f1e3]/92 text-[#23201b] border-[#d8ccb5] hover:bg-white active:scale-95'
                  }`}
                >
                  {STRINGS.catchBtn[lang]}
                </button>
              </div>

              <button
                type="button"
                onPointerDown={() => handleTouchZoneDown('right')}
                onPointerUp={() => handleTouchZoneUp('right')}
                onPointerCancel={() => handleTouchZoneUp('right')}
                onPointerLeave={() => handleTouchZoneUp('right')}
                className={`h-14 min-w-[108px] sm:min-w-[126px] px-6 rounded-2xl font-extrabold text-base border-2 shadow-lg transition-all cursor-pointer select-none ${
                  activeTouchGas
                    ? 'bg-[#2a8f7c] text-white border-[#8ce8d5] scale-95'
                    : 'bg-[#1f6f60]/88 text-[#fffaf2] border-[#6fd4c0]/60 backdrop-blur-xs'
                }`}
              >
                {STRINGS.gasBtn[lang]}
              </button>
            </div>
          </div>
        </>
      )}

      {/* ---------------- PAUSE MENU ---------------- */}
      {gameState === 'PAUSED' && !showShop && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/48 backdrop-blur-xs p-3 sm:p-4">
          <div className="w-full max-w-xs max-h-[92%] overflow-y-auto rounded-2xl bg-[#f7f2e7] text-[#1f1c17] p-5 sm:p-6 border border-[#dfd5c1] shadow-2xl text-center animate-fade-in-up">
            <h2 className="text-2xl font-extrabold">{STRINGS.pause[lang]}</h2>
            <p className="text-xs text-[#6e6456] mt-1">
              {STRINGS.dayPrefix[lang]} {fmtNum(hud.level.id, lang)} ·{' '}
              {lang === 'ne' ? hud.level.nameNe : hud.level.nameEn}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                onClick={() => {
                  engineRef.current?.setState('PLAYING');
                  setGameState('PLAYING');
                }}
                className="w-full py-3 rounded-xl bg-[#2a8f7c] hover:bg-[#237a69] text-white font-bold cursor-pointer"
              >
                {STRINGS.resume[lang]}
              </button>
              <button
                onClick={() => startLoadingPhase(hud.level.id)}
                className="w-full py-2.5 rounded-xl bg-[#e9dfcd] hover:bg-[#dfd2bc] text-[#26211b] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                {STRINGS.restart[lang]}
              </button>
              <button
                onClick={() => setShowShop(true)}
                className="w-full py-2.5 rounded-xl bg-[#e9dfcd] hover:bg-[#dfd2bc] text-[#26211b] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Wrench className="w-4 h-4" />
                {STRINGS.upgrades[lang]}
              </button>
              <button
                onClick={toggleLang}
                className="w-full py-2 text-xs font-semibold text-[#5f5648] hover:text-[#1f1c17] cursor-pointer"
              >
                {lang === 'ne' ? 'Switch to English' : 'नेपाली भाषामा'}
              </button>
              <button
                onClick={() => requestExit('home')}
                className="w-full py-2 text-xs font-semibold text-[#8c4838] hover:underline cursor-pointer"
              >
                {STRINGS.home[lang]}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- ROUND SUMMARY (DELIVERY COMPLETE) ---------------- */}
      {gameState === 'ROUND_SUMMARY' && summary && !showShop && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/52 backdrop-blur-xs p-3 sm:p-4">
          <div className="w-full max-w-md max-h-[92%] overflow-y-auto rounded-2xl bg-[#f7f2e7] text-[#1f1c17] border border-[#dfd5c1] shadow-2xl animate-fade-in-up">
            <div className="px-6 pt-6 pb-4 text-center border-b border-[#e4dac8]">
              <p className="text-xs font-bold text-[#2a6f5b]">
                {STRINGS.dayPrefix[lang]} {fmtNum(summary.level, lang)} ·{' '}
                {lang === 'ne' ? summary.levelNameNe : summary.levelNameEn}
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold mt-1 text-[#1c1915]">
                {STRINGS.summaryWin[lang]}
              </h2>
              <p className={`text-sm font-semibold mt-1 ${summary.rentPaid ? 'text-[#2a6f5b]' : 'text-[#b83f28]'}`}>
                {summary.rentPaid ? STRINGS.rentPaid[lang] : STRINGS.rentShort[lang]} ({STRINGS.rentDue[lang]}:{' '}
                <span className="font-num">{fmtRupees(summary.rentDue, lang)}</span>)
              </p>
            </div>

            <div className="px-6 py-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#5d5447]">
                  {STRINGS.eggsDelivered[lang]} ({fmtNum(summary.eggsDelivered, lang)}/{fmtNum(summary.eggsLoaded, lang)})
                </span>
                <span className="font-num font-semibold">{fmtRupees(summary.basePay, lang)}</span>
              </div>
              {summary.chicksDelivered > 0 && (
                <div className="flex justify-between text-[#8a5d10]">
                  <span>
                    {STRINGS.chicksDelivered[lang]} ({fmtNum(summary.chicksDelivered, lang)})
                  </span>
                  <span className="font-num font-semibold">+{fmtRupees(summary.chickBonus, lang)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#5d5447]">{STRINGS.speedTip[lang]}</span>
                <span className="font-num font-semibold">+{fmtRupees(summary.speedTip, lang)}</span>
              </div>
              {(summary.catches > 0 || summary.dogsScared > 0) && (
                <div className="flex justify-between">
                  <span className="text-[#5d5447]">
                    {STRINGS.catchTip[lang]} ({fmtNum(summary.catches, lang)} / {fmtNum(summary.dogsScared, lang)})
                  </span>
                  <span className="font-num font-semibold">+{fmtRupees(summary.catchTip, lang)}</span>
                </div>
              )}
              {summary.intactBonus > 0 && (
                <div className="flex justify-between text-[#2a6f5b]">
                  <span>{STRINGS.intactBonus[lang]}</span>
                  <span className="font-num font-semibold">+{fmtRupees(summary.intactBonus, lang)}</span>
                </div>
              )}

              <div className="pt-3 mt-2 border-t border-[#e2d8c5] flex justify-between items-baseline">
                <span className="font-extrabold text-base">{STRINGS.totalEarned[lang]}</span>
                <span className="font-num font-extrabold text-xl text-[#2a6f5b]">
                  +{fmtRupees(summary.totalEarned, lang)}
                </span>
              </div>

            </div>

            <div className="px-6 py-4 bg-[#efe7d8] border-t border-[#e2d8c5] flex flex-wrap items-center justify-between gap-2.5">
              <button
                onClick={() => setShowShop(true)}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#fcf8ee] hover:bg-white border border-[#d8ccb5] text-[#23201b] font-bold text-sm cursor-pointer whitespace-nowrap"
              >
                <Wrench className="w-4 h-4 text-[#2a6f5b]" />
                {STRINGS.upgrades[lang]} · <span className="font-num">{fmtRupees(save.money, lang)}</span>
              </button>
              <button
                onClick={() => startLoadingPhase(summary.level + 1)}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#d95035] hover:bg-[#c04228] text-[#fffaf2] font-extrabold text-sm cursor-pointer whitespace-nowrap"
              >
                {STRINGS.nextRide[lang]}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- DEADPAN COMEDY GAME OVER ---------------- */}
      {gameState === 'GAME_OVER' && !showShop && (
        <GameOverOverlay
          lang={lang}
          reason={failInfo.reason}
          eggsBroken={failInfo.eggsBroken}
          timeUsed={failInfo.timeUsed}
          onRetry={() => startLoadingPhase(save.level)}
          onOpenShop={() => setShowShop(true)}
          onHome={() => requestExit('home')}
        />
      )}

      {/* ---------------- UPGRADE SHOP MODAL ---------------- */}
      {showShop && (
        <UpgradeShop
          lang={lang}
          money={save.money}
          upgrades={save.upgrades}
          onBuy={handleBuyUpgrade}
          onClose={() => setShowShop(false)}
        />
      )}

      {/* ---------------- EXIT CONFIRMATION POPUP ---------------- */}
      {showExitConfirm && (
        <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/58 backdrop-blur-xs p-4">
          <div className="w-full max-w-xs sm:max-w-sm rounded-2xl bg-[#f7f2e7] text-[#1f1c17] p-5 sm:p-6 border border-[#dfd5c1] shadow-2xl text-center animate-fade-in-up">
            <h2 className="text-xl sm:text-2xl font-extrabold">
              {exitMode === 'home' ? STRINGS.exitHomeTitle[lang] : STRINGS.exitTitle[lang]}
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-[#5d5447] leading-relaxed">
              {noPrevPageNotice
                ? STRINGS.exitNoPrevPage[lang]
                : exitMode === 'home'
                ? STRINGS.exitHomeBody[lang]
                : STRINGS.exitBody[lang]}
            </p>
            <div className="mt-5 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={cancelExit}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#2a8f7c] hover:bg-[#237a69] text-white font-bold text-sm cursor-pointer active:scale-95 transition-all whitespace-nowrap"
              >
                {STRINGS.exitStay[lang]}
              </button>
              {exitMode === 'home' ? (
                <button
                  type="button"
                  onClick={goHome}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#d95035] hover:bg-[#c04228] text-white font-bold text-sm cursor-pointer active:scale-95 transition-all whitespace-nowrap"
                >
                  {STRINGS.exitConfirm[lang]}
                </button>
              ) : (
                !noPrevPageNotice && (
                  <button
                    type="button"
                    onClick={leaveToPreviousPage}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-[#d95035] hover:bg-[#c04228] text-white font-bold text-sm cursor-pointer active:scale-95 transition-all whitespace-nowrap"
                  >
                    {STRINGS.exitLeaveGame[lang]}
                  </button>
                )
              )}
            </div>
            {exitMode === 'home' && !noPrevPageNotice && (
              <button
                type="button"
                onClick={() => {
                  setExitMode('leave_game');
                  setNoPrevPageNotice(false);
                }}
                className="mt-3 text-xs font-semibold text-[#8c4838] hover:underline cursor-pointer"
              >
                {STRINGS.exitLeaveGame[lang]}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
