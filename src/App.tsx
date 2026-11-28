import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coins,
  Magnet,
  Pause,
  Play,
  Rocket,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { SubwayGameEngine } from './game/engine';
import { RUNNER_STYLES, type HudSnapshot, type PowerUpType, type RunnerStyle } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  score: 0,
  highScore: 0,
  coins: 0,
  totalCoins: 0,
  distance: 0,
  multiplier: 1,
  speedKmh: 64,
  hoverboards: 3,
  hoverboardActiveRemaining: 0,
  hoverboardCooldown: 0,
  activePowerUps: [],
  stumbleWarning: false,
  isNewBest: false,
  crashReason: '',
};

const POWERUP_META: Record<PowerUpType, { label: string; barClass: string }> = {
  magnet: { label: 'Coin Magnet', barClass: 'bg-rose-500' },
  jetpack: { label: 'Jetpack', barClass: 'bg-orange-500' },
  sneakers: { label: 'Super Sneakers', barClass: 'bg-cyan-400' },
  multiplier: { label: '2x Score', barClass: 'bg-violet-500' },
};

function PowerUpIcon({ type }: { type: PowerUpType }) {
  if (type === 'magnet') return <Magnet className="w-4 h-4 text-rose-400" />;
  if (type === 'jetpack') return <Rocket className="w-4 h-4 text-orange-400" />;
  if (type === 'sneakers') return <Zap className="w-4 h-4 text-cyan-300" />;
  return <span className="font-display text-xs font-extrabold text-violet-300">2X</span>;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SubwayGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedStyle, setSelectedStyle] = useState<RunnerStyle>(RUNNER_STYLES[0]);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new SubwayGameEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectStyle = (style: RunnerStyle) => {
    setSelectedStyle(style);
    engineRef.current?.setRunnerStyle(style);
  };

  const handleToggleMute = () => {
    if (!engineRef.current) return;
    const next = engineRef.current.toggleMute();
    setMuted(next);
  };

  const handleStart = () => {
    engineRef.current?.startRun();
  };

  const handlePause = () => {
    engineRef.current?.pauseGame();
  };

  const handleResume = () => {
    engineRef.current?.resumeGame();
  };

  const handleMainMenu = () => {
    engineRef.current?.returnToTitle();
  };

  const handleHoverboard = () => {
    engineRef.current?.activateHoverboard();
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* TITLE SCREEN OVERLAY */}
      {hud.phase === 'title' && (
        <div className="absolute inset-0 z-10 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
          {/* Top bar: Audio toggle + persistent stats */}
          <div className="flex items-start justify-between">
            <div className="pointer-events-auto bg-slate-950/85 border border-white/15 rounded-xl px-4 py-2.5 flex items-center gap-4 text-sm text-slate-200">
              <div>
                <span className="text-slate-400 text-xs block">Best Score</span>
                <span className="font-mono-num font-bold text-white text-base">
                  {hud.highScore.toLocaleString()}
                </span>
              </div>
              <span className="text-slate-600" aria-hidden="true">/</span>
              <div className="flex items-center gap-2">
                <Coins className="w-4 h-4 text-amber-400" />
                <div>
                  <span className="text-slate-400 text-xs block">Stash</span>
                  <span className="font-mono-num font-bold text-amber-300 text-base">
                    {hud.totalCoins.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="pointer-events-auto w-11 h-11 rounded-xl bg-slate-950/85 border border-white/15 flex items-center justify-center text-white hover:bg-slate-900 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-5 h-5 text-slate-400" /> : <Volume2 className="w-5 h-5 text-amber-400" />}
            </button>
          </div>

          {/* Center-Top Title Lockup leaving center track visible */}
          <div className="flex flex-col items-center text-center my-auto pt-4">
            <svg
              viewBox="0 0 540 150"
              className="w-full max-w-[460px] h-auto drop-shadow-[0_10px_24px_rgba(2,6,23,0.75)]"
              role="img"
              aria-label="Metro Dash"
            >
              <defs>
                <linearGradient id="dashGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#facc15" />
                  <stop offset="55%" stopColor="#fb923c" />
                  <stop offset="100%" stopColor="#ef4444" />
                </linearGradient>
                <linearGradient id="metroGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="100%" stopColor="#cbd5e1" />
                </linearGradient>
              </defs>
              {/* Rail badge backing */}
              <polygon
                points="28,26 516,14 498,128 14,138"
                fill="#0f172a"
                fillOpacity="0.88"
                stroke="#facc15"
                strokeWidth="4"
              />
              <polygon points="36,118 492,108 486,120 32,130" fill="#ef4444" />
              <text
                x="270"
                y="72"
                textAnchor="middle"
                fill="url(#metroGrad)"
                fontFamily="Outfit, sans-serif"
                fontWeight="900"
                fontSize="52"
                letterSpacing="4"
              >
                METRO
              </text>
              <text
                x="270"
                y="114"
                textAnchor="middle"
                fill="url(#dashGrad)"
                fontFamily="Outfit, sans-serif"
                fontWeight="900"
                fontSize="44"
                letterSpacing="7"
              >
                DASH
              </text>
            </svg>

            {/* Runner colorway selector + Start CTA */}
            <div className="mt-6 flex flex-col items-center gap-4 pointer-events-auto">
              <div className="flex items-center gap-2 bg-slate-950/88 border border-white/15 rounded-xl p-1.5">
                {RUNNER_STYLES.map((style) => {
                  const active = selectedStyle.id === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => handleSelectStyle(style)}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white text-slate-950'
                          : 'text-slate-300 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-sm border border-black/20"
                        style={{ backgroundColor: style.swatchHex }}
                      />
                      {style.name}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleStart}
                className="px-10 py-4 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-display font-black text-xl tracking-wide shadow-[0_8px_24px_rgba(251,191,36,0.4)] transition-transform cursor-pointer flex items-center gap-3"
              >
                <Play className="w-6 h-6 fill-slate-950" />
                Tap or Press Space to Run
              </button>
            </div>
          </div>

          {/* Flat control hint line */}
          <div className="flex justify-center">
            <p className="bg-slate-950/85 border border-white/10 rounded-lg px-4 py-2 text-xs md:text-sm text-slate-300 text-center">
              A/D or Arrow Keys Switch Lane · W/Up Jump · S/Down Roll · Space Hoverboard · Esc Pause
            </p>
          </div>
        </div>
      )}

      {/* ACTIVE GAMEPLAY HUD */}
      {hud.phase === 'playing' && (
        <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-6">
          {/* Top Perimeter Clusters */}
          <div className="flex items-start justify-between gap-4">
            {/* Top-Left: Score, Multiplier, Distance & Active Powerups */}
            <div className="flex flex-col gap-2">
              <div className="bg-slate-950/85 border border-white/15 rounded-xl px-4 py-2.5 flex items-center gap-4">
                <div>
                  <div className="font-mono-num text-2xl md:text-3xl font-extrabold text-white leading-none">
                    {hud.score.toLocaleString()}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-300 font-mono-num">
                    <span>{hud.distance}m</span>
                    <span aria-hidden="true">·</span>
                    <span>{hud.speedKmh} km/h</span>
                  </div>
                </div>
                <div className="bg-amber-400 text-slate-950 font-display font-black text-sm px-2.5 py-1 rounded-lg">
                  x{hud.multiplier}
                </div>
              </div>

              {/* Active Hoverboard & Power-Up Timers */}
              {(hud.hoverboardActiveRemaining > 0 || hud.activePowerUps.length > 0) && (
                <div className="flex flex-col gap-1.5 max-w-[210px]">
                  {hud.hoverboardActiveRemaining > 0 && (
                    <div className="bg-slate-950/85 border border-emerald-400/40 rounded-lg px-3 py-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-emerald-300 mb-1">
                        <span className="flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5" />
                          Hoverboard
                        </span>
                        <span className="font-mono-num">{hud.hoverboardActiveRemaining.toFixed(1)}s</span>
                      </div>
                      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-400"
                          style={{ width: `${(hud.hoverboardActiveRemaining / 16) * 100}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {hud.activePowerUps.map((pu) => {
                    const meta = POWERUP_META[pu.type];
                    return (
                      <div key={pu.type} className="bg-slate-950/85 border border-white/15 rounded-lg px-3 py-1.5">
                        <div className="flex items-center justify-between text-xs font-semibold text-white mb-1">
                          <span className="flex items-center gap-1.5">
                            <PowerUpIcon type={pu.type} />
                            {meta.label}
                          </span>
                          <span className="font-mono-num">{pu.remaining.toFixed(1)}s</span>
                        </div>
                        <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${meta.barClass}`}
                            style={{ width: `${(pu.remaining / pu.duration) * 100}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {hud.stumbleWarning && (
                <div className="bg-rose-950/90 border border-rose-400/50 rounded-lg px-3 py-1.5 text-xs font-semibold text-rose-200">
                  Inspector closing in — avoid another hit!
                </div>
              )}
            </div>

            {/* Top-Right: Coins + Audio + Pause */}
            <div className="flex items-center gap-2.5 pointer-events-auto">
              <div className="bg-slate-950/85 border border-white/15 rounded-xl px-3.5 py-2.5 flex items-center gap-2">
                <Coins className="w-4 h-4 text-amber-400" />
                <span className="font-mono-num font-bold text-amber-300 text-lg leading-none">
                  {hud.coins}
                </span>
              </div>

              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="w-11 h-11 rounded-xl bg-slate-950/85 border border-white/15 flex items-center justify-center text-white hover:bg-slate-900 transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-5 h-5 text-slate-400" /> : <Volume2 className="w-5 h-5 text-amber-400" />}
              </button>

              <button
                type="button"
                onClick={handlePause}
                aria-label="Pause game"
                className="w-11 h-11 rounded-xl bg-slate-950/85 border border-white/15 flex items-center justify-center text-white hover:bg-slate-900 transition-colors cursor-pointer"
              >
                <Pause className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Bottom Perimeter: Touch Controls (mobile) & Hoverboard Shield Button */}
          <div className="flex items-end justify-between gap-4">
            {/* Compact D-Pad for touch / mouse accessibility */}
            <div className="pointer-events-auto flex md:hidden items-center gap-1.5">
              <button
                type="button"
                onClick={() => engineRef.current?.triggerControl('left')}
                aria-label="Move Left"
                className="w-12 h-12 rounded-xl bg-slate-950/85 border border-white/15 flex items-center justify-center text-white active:bg-slate-800"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerControl('jump')}
                  aria-label="Jump"
                  className="w-12 h-11 rounded-xl bg-slate-950/85 border border-white/15 flex items-center justify-center text-white active:bg-slate-800"
                >
                  <ChevronUp className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerControl('roll')}
                  aria-label="Roll"
                  className="w-12 h-11 rounded-xl bg-slate-950/85 border border-white/15 flex items-center justify-center text-white active:bg-slate-800"
                >
                  <ChevronDown className="w-6 h-6" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.triggerControl('right')}
                aria-label="Move Right"
                className="w-12 h-12 rounded-xl bg-slate-950/85 border border-white/15 flex items-center justify-center text-white active:bg-slate-800"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </div>

            <div className="hidden md:block text-xs text-white/75 bg-slate-950/75 border border-white/10 rounded-lg px-3 py-1.5">
              Swipe or use Arrow Keys / WASD · Space for Hoverboard
            </div>

            {/* Hoverboard Trigger */}
            <button
              type="button"
              onClick={handleHoverboard}
              disabled={hud.hoverboards <= 0 || hud.hoverboardActiveRemaining > 0 || hud.hoverboardCooldown > 0}
              className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border font-semibold text-sm transition-colors cursor-pointer ${
                hud.hoverboardActiveRemaining > 0
                  ? 'bg-emerald-500/90 border-emerald-300 text-slate-950'
                  : hud.hoverboards > 0
                    ? 'bg-slate-950/88 border-cyan-400/50 text-white hover:bg-slate-900'
                    : 'bg-slate-950/70 border-white/10 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Shield className="w-5 h-5 text-cyan-300" />
              <span className="whitespace-nowrap">
                {hud.hoverboardActiveRemaining > 0 ? 'Shield Active' : 'Hoverboard'}
              </span>
              <span className="font-mono-num bg-white/15 px-2 py-0.5 rounded text-xs">
                {hud.hoverboards}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-white/15 rounded-2xl p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-black text-white">Paused</h2>
            <p className="mt-1 text-sm text-slate-400 font-mono-num">
              {hud.score.toLocaleString()} pts · {hud.distance}m · {hud.coins} coins
            </p>

            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={handleResume}
                className="w-full py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-base cursor-pointer flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5 fill-slate-950" />
                Resume Run
              </button>
              <button
                type="button"
                onClick={handleStart}
                className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm cursor-pointer flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Restart
              </button>
              <button
                type="button"
                onClick={handleMainMenu}
                className="w-full py-3 rounded-xl border border-white/15 hover:bg-white/5 text-slate-300 font-semibold text-sm cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {hud.phase === 'gameover' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-md bg-slate-900 border border-white/15 rounded-2xl p-6 md:p-7 text-center shadow-2xl">
            {hud.isNewBest && (
              <div className="text-xs font-bold text-amber-400 tracking-wider uppercase mb-1">
                New High Score
              </div>
            )}
            <h2 className="font-display text-3xl font-black text-white">Wiped Out</h2>
            <p className="mt-1 text-sm text-slate-400">{hud.crashReason || 'Caught by the station inspector'}</p>

            <div className="mt-5 grid grid-cols-3 gap-3 bg-slate-950/80 border border-white/10 rounded-xl p-4">
              <div>
                <div className="text-xs text-slate-400">Score</div>
                <div className="font-mono-num text-xl font-extrabold text-white mt-0.5">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Distance</div>
                <div className="font-mono-num text-xl font-extrabold text-cyan-300 mt-0.5">
                  {hud.distance}m
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Coins</div>
                <div className="font-mono-num text-xl font-extrabold text-amber-300 mt-0.5">
                  +{hud.coins}
                </div>
              </div>
            </div>

            <div className="mt-3 text-xs text-slate-400 font-mono-num">
              Best: {hud.highScore.toLocaleString()} · Total Stash: {hud.totalCoins.toLocaleString()} coins
            </div>

            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={handleStart}
                className="w-full py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-black text-lg cursor-pointer flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-5 h-5" />
                Run Again
              </button>
              <button
                type="button"
                onClick={handleMainMenu}
                className="w-full py-3 rounded-xl border border-white/15 hover:bg-white/5 text-slate-300 font-semibold text-sm cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
