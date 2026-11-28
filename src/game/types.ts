export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type PowerUpType = 'magnet' | 'jetpack' | 'sneakers' | 'multiplier';

export interface ActivePowerUp {
  type: PowerUpType;
  remaining: number;
  duration: number;
}

export interface RunnerStyle {
  id: string;
  name: string;
  hoodieColor: number;
  accentColor: number;
  capColor: number;
  boardColor: number;
  swatchHex: string;
}

export const RUNNER_STYLES: RunnerStyle[] = [
  {
    id: 'blaze',
    name: 'Blaze',
    hoodieColor: 0xe63946,
    accentColor: 0xffb703,
    capColor: 0x1d3557,
    boardColor: 0xff6b35,
    swatchHex: '#e63946',
  },
  {
    id: 'volt',
    name: 'Volt',
    hoodieColor: 0x0ea5e9,
    accentColor: 0xa3e635,
    capColor: 0x0f172a,
    boardColor: 0x22d3ee,
    swatchHex: '#0ea5e9',
  },
  {
    id: 'jade',
    name: 'Jade',
    hoodieColor: 0x10b981,
    accentColor: 0xf472b6,
    capColor: 0x312e81,
    boardColor: 0x34d399,
    swatchHex: '#10b981',
  },
];

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  highScore: number;
  coins: number;
  totalCoins: number;
  distance: number;
  multiplier: number;
  speedKmh: number;
  hoverboards: number;
  hoverboardActiveRemaining: number;
  hoverboardCooldown: number;
  activePowerUps: ActivePowerUp[];
  stumbleWarning: boolean;
  isNewBest: boolean;
  crashReason: string;
}
