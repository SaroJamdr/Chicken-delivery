export type GameState =
  | 'TITLE_MENU'
  | 'LOADING_EGGS'
  | 'PLAYING'
  | 'PAUSED'
  | 'ROUND_SUMMARY'
  | 'GAME_OVER';

export type Language = 'ne' | 'en';

export type UpgradeKey = 'suspension' | 'basket' | 'helmet' | 'horn';

export type UpgradeLevels = Record<UpgradeKey, number>;

export type FailReason = 'eggs' | 'time' | 'crash';

export type WeatherType = 'clear' | 'mist' | 'gust' | 'mist_gust';

export interface UpgradeDef {
  key: UpgradeKey;
  maxLevel: number;
  costs: number[];
  nameNe: string;
  nameEn: string;
  descNe: string;
  descEn: string;
  statLabelNe: string;
  statLabelEn: string;
}

export interface SaveData {
  money: number;
  level: number;
  totalDelivered: number;
  totalHatched: number;
  totalCatches: number;
  bestEarnings: number;
  upgrades: UpgradeLevels;
  muted: boolean;
  musicMuted: boolean;
  lang: Language;
  tiltEnabled: boolean;
}

export interface LevelConfig {
  id: number;
  nameNe: string;
  nameEn: string;
  length: number; // pixels
  timeLimit: number; // seconds
  eggCount: number;
  rentDue: number;
  baseEggPay: number;
  tipPool: number;
  potholeCount: number;
  bridgeCount: number;
  dogCount: number;
  hillAmp: number;
  hatchChance: number;
  skyTheme: 'morning' | 'day' | 'breeze' | 'sunset' | 'twilight';
}

export interface EggEntity {
  id: number;
  state: 'basket' | 'air' | 'hatched_basket' | 'hatched_air' | 'broken' | 'delivered';
  // Relative to basket center when in basket
  bx: number;
  by: number;
  bvx: number;
  bvy: number;
  // World coordinates when airborne
  wx: number;
  wy: number;
  wvx: number;
  wvy: number;
  angle: number;
  angVel: number;
  hp: number; // 0..100
  maxHp: number;
  color: string;
  willHatch: boolean;
  hatchTimer: number; // counts down during ride
  hatchProgress: number; // 0..1 shake phase before hatching
  chickHopTimer: number;
  chickDir: number;
  chickPhase: number;
  caughtCount: number;
  flashTimer: number;
}

export interface BrokenOmelette {
  wx: number;
  wy: number;
  angle: number;
  scale: number;
  smokeTimer: number;
}

export interface Pothole {
  x: number;
  width: number;
  depth: number;
  hit: boolean;
}

export interface Bridge {
  x: number;
  width: number;
  sag: number;
  sagVel: number;
  planks: number;
}

export interface SleepingDog {
  id: number;
  x: number;
  state: 'sleeping' | 'waking' | 'running' | 'bounced';
  runDir: number;
  runOffset: number;
  vy: number;
  yOffset: number;
  snorePhase: number;
  breedColor: string;
  spotColor: string;
  hitCooldown: number;
}

export interface PrayerFlagSpan {
  x1: number;
  x2: number;
  height1: number;
  height2: number;
}

export interface RoadsideProp {
  x: number;
  kind: 'tree' | 'marigold' | 'pole' | 'chorten' | 'sign' | 'haystack' | 'bush';
  scale: number;
  variant: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'dust' | 'feather' | 'shell' | 'yolk' | 'spark' | 'smoke' | 'confetti' | 'zzz' | 'note';
  angle: number;
  angVel: number;
  text?: string;
}

export interface FloatingCallout {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface HornWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
}

export interface RoundSummary {
  level: number;
  levelNameNe: string;
  levelNameEn: string;
  eggsLoaded: number;
  eggsDelivered: number;
  chicksDelivered: number;
  eggsBroken: number;
  catches: number;
  dogsScared: number;
  timeRemaining: number;
  basePay: number;
  speedTip: number;
  catchTip: number;
  chickBonus: number;
  intactBonus: number;
  totalEarned: number;
  rentDue: number;
  rentPaid: boolean;
}

export interface HudSnapshot {
  timeRemaining: number;
  timeLimit: number;
  progress: number; // 0..1
  speedKmh: number;
  eggsAlive: number;
  eggsTotal: number;
  chicksAlive: number;
  eggsAirborne: number;
  eggsBroken: number;
  catches: number;
  dogsScared: number;
  hornCooldown: number; // 0..1 (0 ready)
  wingCooldown: number; // 0..1
  scooterTiltDeg: number;
  liveTipEstimate: number;
  hasHatchWarning: boolean;
  level: LevelConfig;
  comboFlash: number;
  weather: WeatherType;
  mistLevel: number; // 0..1
  windStrength: number; // -1 (headwind) .. +1 (tailwind)
}

export interface InputState {
  gas: boolean;
  brake: boolean;
  leanBack: boolean;
  leanForward: boolean;
  tiltAxis: number; // -1 (lean back) to +1 (lean forward)
  touchGas: boolean;
  touchBrake: boolean;
}
