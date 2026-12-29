import { Bridge, LevelConfig, Pothole, PrayerFlagSpan, RoadsideProp, SleepingDog } from './types';

export interface WorldLayout {
  level: LevelConfig;
  startX: number;
  finishX: number;
  potholes: Pothole[];
  bridges: Bridge[];
  dogs: SleepingDog[];
  flags: PrayerFlagSpan[];
  props: RoadsideProp[];
  seed: number;
  baseGroundY: number;
}

// Simple deterministic PRNG for consistent stage layouts
function makeRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildWorldLayout(level: LevelConfig): WorldLayout {
  const seed = level.id * 1337 + 91;
  const rng = makeRng(seed);
  const startX = 240;
  const finishX = startX + level.length;
  const baseGroundY = 0; // relative Y baseline; camera centers vertically

  // Place bridges first so potholes and dogs don't overlap them
  const bridges: Bridge[] = [];
  const playableStart = startX + 580;
  const playableEnd = finishX - 520;
  const bridgeZone = (playableEnd - playableStart) / Math.max(1, level.bridgeCount);

  for (let i = 0; i < level.bridgeCount; i++) {
    const bw = 270 + Math.floor(rng() * 90);
    const zoneCenter = playableStart + bridgeZone * (i + 0.52);
    const bx = Math.round(zoneCenter - bw * 0.5 + (rng() - 0.5) * 140);
    bridges.push({
      x: Math.max(playableStart, Math.min(playableEnd - bw, bx)),
      width: bw,
      sag: 0,
      sagVel: 0,
      planks: Math.round(bw / 22),
    });
  }

  const isOnBridge = (x: number, pad = 90) =>
    bridges.some((b) => x > b.x - pad && x < b.x + b.width + pad);

  // Place potholes
  const potholes: Pothole[] = [];
  let attempts = 0;
  while (potholes.length < level.potholeCount && attempts < 200) {
    attempts++;
    const px = startX + 430 + rng() * (level.length - 820);
    if (isOnBridge(px, 85)) continue;
    if (potholes.some((p) => Math.abs(p.x - px) < 220)) continue;
    potholes.push({
      x: px,
      width: 68 + rng() * 34,
      depth: 13 + rng() * 11,
      hit: false,
    });
  }
  potholes.sort((a, b) => a.x - b.x);

  // Place sleeping Nepali street dogs (bhote/local mutts!)
  const dogPalette = [
    { breed: '#c68b52', spot: '#8d5b2d' },
    { breed: '#d8c3a5', spot: '#9e7c58' },
    { breed: '#5a4a42', spot: '#d8c3a5' },
    { breed: '#b97a45', spot: '#f2e8cf' },
  ];
  const dogs: SleepingDog[] = [];
  attempts = 0;
  while (dogs.length < level.dogCount && attempts < 200) {
    attempts++;
    const dx = startX + 620 + rng() * (level.length - 960);
    if (isOnBridge(dx, 95)) continue;
    if (dogs.some((d) => Math.abs(d.x - dx) < 280)) continue;
    if (potholes.some((p) => Math.abs(p.x - dx) < 95)) continue;
    const pal = dogPalette[Math.floor(rng() * dogPalette.length)];
    dogs.push({
      id: dogs.length,
      x: dx,
      state: 'sleeping',
      runDir: rng() > 0.2 ? 1 : -1,
      runOffset: 0,
      vy: 0,
      yOffset: 0,
      snorePhase: rng() * Math.PI * 2,
      breedColor: pal.breed,
      spotColor: pal.spot,
      hitCooldown: 0,
    });
  }
  dogs.sort((a, b) => a.x - b.x);

  // Prayer flag spans across hillside poles
  const flags: PrayerFlagSpan[] = [];
  for (let fx = startX - 180; fx < finishX + 360; fx += 460 + Math.floor(rng() * 140)) {
    const span = 290 + rng() * 120;
    flags.push({
      x1: fx,
      x2: fx + span,
      height1: 145 + rng() * 25,
      height2: 140 + rng() * 30,
    });
  }

  // Roadside Nepali props
  const props: RoadsideProp[] = [];
  const kinds: RoadsideProp['kind'][] = ['tree', 'marigold', 'bush', 'haystack', 'chorten', 'tree', 'bush'];
  let signIdx = 0;
  for (let rx = -150; rx < finishX + 700; rx += 130 + Math.floor(rng() * 110)) {
    if (Math.abs(rx - startX) < 140 || Math.abs(rx - finishX) < 160) continue;
    if (isOnBridge(rx, 55)) continue;
    const k = kinds[Math.floor(rng() * kinds.length)];
    props.push({
      x: rx,
      kind: k,
      scale: 0.78 + rng() * 0.48,
      variant: Math.floor(rng() * 3),
    });
  }

  // Place funny meme warning signboards ahead of potholes/dogs or along scenic stretches
  for (let sx = startX + 380; sx < finishX - 380; sx += 760) {
    if (isOnBridge(sx, 80)) continue;
    props.push({
      x: sx,
      kind: 'sign',
      scale: 1,
      variant: signIdx++,
    });
  }

  return {
    level,
    startX,
    finishX,
    potholes,
    bridges,
    dogs,
    flags,
    props,
    seed,
    baseGroundY,
  };
}

// Pure terrain height (without pothole dip or bridge sag)
export function getHillHeight(world: WorldLayout, x: number): number {
  const { startX, finishX, level, seed } = world;
  // Flat courtyard at tea shop start & customer home finish
  const startFade = Math.max(0, Math.min(1, (x - (startX + 120)) / 360));
  const endFade = Math.max(0, Math.min(1, (finishX - 140 - x) / 360));
  const env = startFade * startFade * (3 - 2 * startFade) * endFade * endFade * (3 - 2 * endFade);

  // Also flatten gently across bridges
  let bridgeFlatten = 1;
  for (const b of world.bridges) {
    const center = b.x + b.width * 0.5;
    const half = b.width * 0.5 + 90;
    const dist = Math.abs(x - center);
    if (dist < half) {
      const t = Math.max(0, Math.min(1, (dist - b.width * 0.5) / 90));
      const smooth = t * t * (3 - 2 * t);
      bridgeFlatten = Math.min(bridgeFlatten, smooth);
    }
  }

  const a = level.hillAmp;
  const h1 = Math.sin(x * 0.0021 + seed * 0.13) * a * 0.62;
  const h2 = Math.sin(x * 0.0052 + seed * 0.37) * a * 0.28;
  const h3 = Math.cos(x * 0.0095 + seed * 0.71) * a * 0.12;
  return (h1 + h2 + h3) * env * bridgeFlatten;
}

export function getBridgeAt(world: WorldLayout, x: number): Bridge | null {
  for (const b of world.bridges) {
    if (x >= b.x && x <= b.x + b.width) return b;
  }
  return null;
}

export function getGroundHeight(world: WorldLayout, x: number): number {
  let y = getHillHeight(world, x);

  // Dynamic wooden bridge sag
  const bridge = getBridgeAt(world, x);
  if (bridge) {
    const u = (x - bridge.x) / bridge.width;
    const arch = Math.sin(u * Math.PI);
    y += arch * bridge.sag;
    // Slight wooden plank texture ripple
    y += Math.sin(u * bridge.planks * Math.PI * 2) * 1.4;
    return y;
  }

  // Pothole dips
  for (const p of world.potholes) {
    const dist = Math.abs(x - p.x);
    const half = p.width * 0.5;
    if (dist < half) {
      const t = 1 - dist / half;
      y += t * t * p.depth;
    }
  }

  return y;
}

export function getGroundSlopeAngle(world: WorldLayout, x: number): number {
  const eps = 12;
  const y1 = getGroundHeight(world, x - eps);
  const y2 = getGroundHeight(world, x + eps);
  return Math.atan2(y2 - y1, eps * 2);
}
