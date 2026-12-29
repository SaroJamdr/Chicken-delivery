import { getGroundHeight, getHillHeight, WorldLayout } from './levels';
import {
  Bridge,
  BrokenOmelette,
  EggEntity,
  FloatingCallout,
  HornWave,
  Language,
  Particle,
  PrayerFlagSpan,
  RoadsideProp,
  SleepingDog,
  UpgradeLevels,
} from './types';
import { ROADSIDE_MEME_SIGNS } from './memes';

// Realistic Himalayan panoramic backdrops generated for morning/day & sunset/twilight stages
const BG_MORNING_SRC = '/src/assets/images/himalayan_morning_bg_1798433355390.jpg';
const BG_SUNSET_SRC = '/src/assets/images/himalayan_sunset_bg_1798433356696.jpg';

let morningImg: HTMLImageElement | null = null;
let sunsetImg: HTMLImageElement | null = null;
let imagesInitialized = false;

function ensureBackdropImages(): void {
  if (imagesInitialized || typeof Image === 'undefined') return;
  imagesInitialized = true;
  morningImg = new Image();
  morningImg.src = BG_MORNING_SRC;
  sunsetImg = new Image();
  sunsetImg.src = BG_SUNSET_SRC;
}

export interface RenderState {
  world: WorldLayout;
  camX: number;
  camY: number;
  shakeX: number;
  shakeY: number;
  time: number;
  lang: Language;
  scooter: {
    x: number;
    y: number;
    angle: number;
    wheelRot: number;
    susOffset: number;
    vx: number;
    wingTimer: number; // >0 while wing swoops
    wingDuration: number;
    headBob: number;
    blinkTimer: number;
    leanInput: number;
    honkFlash: number;
    caughtSmileTimer: number;
    hurtTimer: number;
  };
  upgrades: UpgradeLevels;
  eggs: EggEntity[];
  omelettes: BrokenOmelette[];
  particles: Particle[];
  callouts: FloatingCallout[];
  hornWaves: HornWave[];
  isLoadingEggs: boolean;
  isCelebrating: boolean;
  mistLevel: number;
  windStrength: number;
}

const SKY_THEMES = {
  morning: {
    skyTop: '#64a6d8',
    skyMid: '#b5dff0',
    skyHorizon: '#fce4b8',
    sunColor: '#fff0b3',
    sunGlow: 'rgba(255, 224, 130, 0.45)',
    farHill: '#749899',
    midHill: '#628e64',
    nearHill: '#79a85a',
    terraceLine: '#5c8442',
    dirt: '#9c7852',
    asphalt: '#4a4e52',
    asphaltTop: '#666b70',
  },
  day: {
    skyTop: '#4c95d4',
    skyMid: '#9cd2f2',
    skyHorizon: '#e9f3df',
    sunColor: '#fff7cc',
    sunGlow: 'rgba(255, 245, 190, 0.35)',
    farHill: '#6992a1',
    midHill: '#558761',
    nearHill: '#6ea354',
    terraceLine: '#4e7c39',
    dirt: '#96714c',
    asphalt: '#474c50',
    asphaltTop: '#646a6f',
  },
  breeze: {
    skyTop: '#5689b8',
    skyMid: '#a9cce3',
    skyHorizon: '#f2e1c6',
    sunColor: '#ffe9b8',
    sunGlow: 'rgba(255, 218, 140, 0.38)',
    farHill: '#6f8ea0',
    midHill: '#5b8264',
    nearHill: '#739b56',
    terraceLine: '#52733c',
    dirt: '#916c49',
    asphalt: '#464a4f',
    asphaltTop: '#60666c',
  },
  sunset: {
    skyTop: '#4d6199',
    skyMid: '#d98f70',
    skyHorizon: '#f8cb8d',
    sunColor: '#ffcf75',
    sunGlow: 'rgba(255, 168, 92, 0.45)',
    farHill: '#6e6d88',
    midHill: '#5d6b58',
    nearHill: '#6f7e47',
    terraceLine: '#4f5d30',
    dirt: '#8a5d42',
    asphalt: '#3e3d42',
    asphaltTop: '#59555b',
  },
  twilight: {
    skyTop: '#2c3d68',
    skyMid: '#72658e',
    skyHorizon: '#e3a688',
    sunColor: '#ffd4a1',
    sunGlow: 'rgba(255, 180, 120, 0.35)',
    farHill: '#4c516b',
    midHill: '#3f524c',
    nearHill: '#4f6942',
    terraceLine: '#384e2e',
    dirt: '#6f5140',
    asphalt: '#34363d',
    asphaltTop: '#4e5058',
  },
};

const PRAYER_FLAG_COLORS = ['#2f73c4', '#f7f4ec', '#d9483b', '#3f9154', '#f2bd32'];

export function renderScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  s: RenderState
): void {
  ensureBackdropImages();
  const theme = SKY_THEMES[s.world.level.skyTheme];
  const isWarmEvening = s.world.level.skyTheme === 'sunset' || s.world.level.skyTheme === 'twilight';
  const activeBg = isWarmEvening ? sunsetImg : morningImg;

  // 1. Base Sky fallback gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height * 0.85);
  skyGrad.addColorStop(0, theme.skyTop);
  skyGrad.addColorStop(0.56, theme.skyMid);
  skyGrad.addColorStop(1, theme.skyHorizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Realistic Himalayan Panoramic Backdrop with seamless mirrored parallax
  if (activeBg && activeBg.complete && activeBg.naturalWidth > 0) {
    const imgAspect = activeBg.naturalWidth / activeBg.naturalHeight;
    const drawH = Math.max(height * 0.88, 360);
    const drawW = drawH * imgAspect;
    const scroll = ((s.camX * 0.065) % (drawW * 2) + drawW * 2) % (drawW * 2);

    ctx.save();
    for (let k = -1; k <= Math.ceil((width + drawW) / drawW) + 1; k++) {
      const xPos = k * drawW - scroll;
      if (xPos + drawW < -20 || xPos > width + 20) continue;
      // Mirror every odd tile for a completely invisible horizon seam!
      const isMirrored = Math.abs(k) % 2 === 1;
      if (isMirrored) {
        ctx.save();
        ctx.translate(xPos + drawW, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(activeBg, 0, -height * 0.03, drawW + 1, drawH);
        ctx.restore();
      } else {
        ctx.drawImage(activeBg, xPos, -height * 0.03, drawW + 1, drawH);
      }
    }
    ctx.restore();

    // Subtle twilight tint when stage is twilight
    if (s.world.level.skyTheme === 'twilight') {
      ctx.fillStyle = 'rgba(34, 40, 74, 0.28)';
      ctx.fillRect(0, 0, width, height);
    } else if (s.world.level.skyTheme === 'day') {
      ctx.fillStyle = 'rgba(130, 195, 240, 0.08)';
      ctx.fillRect(0, 0, width, height);
    }

    // Soft atmospheric valley mist bridging the real photo into the playable midground
    const mistGrad = ctx.createLinearGradient(0, height * 0.44, 0, height * 0.88);
    mistGrad.addColorStop(0, 'rgba(244, 240, 228, 0)');
    mistGrad.addColorStop(
      0.55,
      isWarmEvening ? 'rgba(244, 200, 162, 0.24)' : 'rgba(220, 236, 238, 0.22)'
    );
    mistGrad.addColorStop(
      1,
      isWarmEvening ? 'rgba(182, 152, 118, 0.48)' : 'rgba(164, 192, 160, 0.44)'
    );
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, height * 0.44, width, height * 0.48);

    // Subtle golden diagonal sunlight beams across peaks
    drawSunShafts(ctx, width, height, isWarmEvening, s.time);

    // Gliding distant Himalayan birds/eagles
    drawDistantBirds(ctx, width, height, s.camX, s.time);
  } else {
    // Crisp fallback mountains before image finishes loading
    drawClouds(ctx, width, height, s.camX, s.time);
    drawHimalayas(ctx, width, height, s.camX);
    drawHillLayer(ctx, width, height, s.camX * 0.14, height * 0.56, 52, 0.0031, 1.2, theme.farHill, null);
  }

  // Soft misty near terraced hillside separating foreground road from real mountain backdrop
  drawHillLayer(
    ctx,
    width,
    height,
    s.camX * 0.34,
    height * 0.72,
    26,
    0.0046,
    4.2,
    isWarmEvening ? 'rgba(84, 98, 62, 0.86)' : 'rgba(82, 118, 70, 0.84)',
    isWarmEvening ? 'rgba(56, 68, 42, 0.7)' : 'rgba(54, 84, 46, 0.65)'
  );

  // Soft billowing Himalayan mountain mist banks drifting across midground valleys
  if (s.mistLevel > 0.04) {
    drawMountainMistLayer(ctx, width, height, s.camX * 0.16, s.time, s.mistLevel, false, isWarmEvening);
  }

  // World coordinate transform (balanced for mobile landscape sky headroom!)
  ctx.save();
  const originX = width * 0.34 - s.camX + s.shakeX;
  const originY = height * 0.67 - s.camY + s.shakeY;
  ctx.translate(originX, originY);

  const viewLeft = s.camX - width * 0.45 - 240;
  const viewRight = s.camX + width * 0.78 + 260;

  // 4. Prayer flags behind road (react dynamically to wind gusts!)
  for (const span of s.world.flags) {
    if (span.x2 < viewLeft || span.x1 > viewRight) continue;
    drawPrayerFlags(ctx, s.world, span, s.time, s.windStrength);
  }

  // 5. Roadside props (trees, marigolds, haystacks, chortens, meme signboards)
  for (const prop of s.world.props) {
    if (prop.x < viewLeft || prop.x > viewRight) continue;
    drawRoadsideProp(ctx, s.world, prop, s.time, s.lang, s.windStrength);
  }

  // 6. Start Tea Shop (चिया पसल) & Finish Customer House (ग्राहकको घर)
  if (s.world.startX > viewLeft - 260 && s.world.startX < viewRight + 260) {
    drawTeaShop(ctx, s.world, s.world.startX, s.time, s.lang);
  }
  if (s.world.finishX > viewLeft - 320 && s.world.finishX < viewRight + 320) {
    drawCustomerHouse(ctx, s.world, s.world.finishX, s.time, s.isCelebrating, s.lang);
  }

  // 7. Terrain, valleys under bridges, road ribbon & potholes
  drawTerrainAndRoad(ctx, s.world, viewLeft, viewRight, height, theme);

  // 8. Flexing wooden suspension bridges
  for (const bridge of s.world.bridges) {
    if (bridge.x + bridge.width < viewLeft || bridge.x > viewRight) continue;
    drawBridge(ctx, s.world, bridge);
  }

  // 9. Broken omelettes splattered on the road
  for (const om of s.omelettes) {
    if (om.wx < viewLeft || om.wx > viewRight) continue;
    drawOmelette(ctx, om, s.time);
  }

  // 10. Sleeping Nepali street dogs
  for (const dog of s.world.dogs) {
    const dx = dog.x + dog.runOffset;
    if (dx < viewLeft - 100 || dx > viewRight + 100) continue;
    drawDog(ctx, s.world, dog, s.time);
  }

  // 11. Horn sound blast waves
  for (const wave of s.hornWaves) {
    const alpha = Math.max(0, 1 - wave.life / wave.maxLife);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 200, 74, ${alpha * 0.9})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, wave.radius, -0.58, 0.58);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 245, 200, ${alpha * 0.75})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, wave.radius * 0.78, -0.45, 0.45);
    ctx.stroke();
    ctx.restore();
  }

  // 12. Scooter + Basket + Eggs in Basket + Chicken Rider!
  drawScooterAndChicken(ctx, s);

  // 13. Airborne eggs & chicks (in world coords, drawn on top so player sees them clearly!)
  for (const egg of s.eggs) {
    if (egg.state === 'air' || egg.state === 'hatched_air') {
      drawAirborneEggOrChick(ctx, egg, s.time);
    }
  }

  // 14. Particles
  drawParticles(ctx, s.particles);

  // 15. Floating comedy callouts
  drawCallouts(ctx, s.callouts);

  ctx.restore();

  // 16. Foreground drifting mist veil & crisp wind gust streaks/leaves in screen space
  if (s.mistLevel > 0.05) {
    drawMountainMistLayer(ctx, width, height, s.camX * 0.42, s.time, s.mistLevel, true, isWarmEvening);
  }
  if (Math.abs(s.windStrength) > 0.18) {
    drawWindGustStreaks(ctx, width, height, s.time, s.windStrength);
  }
}

function drawMountainMistLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scrollX: number,
  time: number,
  mistLevel: number,
  foreground: boolean,
  isWarmEvening: boolean
): void {
  ctx.save();
  const alphaBase = Math.min(1, mistLevel) * (foreground ? 0.28 : 0.46);
  const rgb = isWarmEvening ? '242, 224, 206' : '226, 236, 240';

  if (foreground) {
    // Soft luminous atmospheric haze across screen edges without obscuring the scooter road
    const veil = ctx.createLinearGradient(0, 0, 0, height);
    veil.addColorStop(0, `rgba(${rgb}, ${alphaBase * 0.92})`);
    veil.addColorStop(0.55, `rgba(${rgb}, ${alphaBase * 0.35})`);
    veil.addColorStop(1, `rgba(${rgb}, ${alphaBase * 0.55})`);
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, width, height);
  }

  // Rolling mist cloud banks
  const bankCount = foreground ? 4 : 6;
  const span = width + 520;
  for (let i = 0; i < bankCount; i++) {
    const speed = foreground ? 28 + i * 7 : 12 + i * 4;
    const rawX = ((i * 280 - scrollX + time * speed) % span + span) % span - 260;
    const yBase = foreground ? height * (0.28 + (i % 3) * 0.24) : height * (0.42 + (i % 3) * 0.1);
    const rx = foreground ? 220 + (i % 2) * 90 : 190 + (i % 3) * 70;
    const ry = foreground ? 64 + (i % 2) * 24 : 52 + (i % 2) * 22;

    const grad = ctx.createRadialGradient(rawX, yBase, 10, rawX, yBase, rx);
    grad.addColorStop(0, `rgba(${rgb}, ${alphaBase * 0.95})`);
    grad.addColorStop(0.55, `rgba(${rgb}, ${alphaBase * 0.45})`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(rawX, yBase, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawWindGustStreaks(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  windStrength: number
): void {
  const dir = windStrength >= 0 ? 1 : -1;
  const mag = Math.min(1, Math.abs(windStrength));
  ctx.save();
  ctx.lineCap = 'round';

  // Sweeping translucent wind ribbons
  const streakCount = Math.round(5 + mag * 7);
  for (let i = 0; i < streakCount; i++) {
    const speed = (280 + (i % 4) * 90) * (0.65 + mag * 0.9);
    const span = width + 260;
    const sx = (((i * 213 + time * speed * dir) % span) + span) % span - 130;
    const sy = height * (0.12 + ((i * 37) % 72) / 100) + Math.sin(time * 2.8 + i) * 14;
    const len = 55 + (i % 3) * 42 * (0.6 + mag * 0.7);
    const alpha = (0.18 + mag * 0.28) * (0.55 + Math.sin(time * 3.1 + i * 2) * 0.45);

    ctx.strokeStyle = `rgba(248, 250, 245, ${alpha})`;
    ctx.lineWidth = 1.4 + mag * 1.1;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + len * 0.5 * dir, sy - 6 * Math.sin(i + time * 4), sx + len * dir, sy + 2);
    ctx.stroke();
  }

  // Tumbling highland leaves/petals blown across screen
  const leafCount = Math.round(4 + mag * 6);
  for (let i = 0; i < leafCount; i++) {
    const speed = (170 + (i % 3) * 65) * (0.6 + mag * 0.9);
    const span = width + 140;
    const lx = (((i * 191 + time * speed * dir) % span) + span) % span - 70;
    const ly = height * (0.16 + ((i * 53) % 68) / 100) + Math.sin(time * 4.2 + i * 1.7) * 20;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(time * 5 * dir + i);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(218, 92, 68, 0.75)' : 'rgba(104, 148, 72, 0.72)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawSunShafts(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  isWarmEvening: boolean,
  time: number
): void {
  ctx.save();
  const baseAlpha = isWarmEvening ? 0.095 : 0.065;
  for (let i = 0; i < 3; i++) {
    const x = width * (0.52 + i * 0.16) + Math.sin(time * 0.25 + i) * 18;
    const grad = ctx.createLinearGradient(x, 0, x - 180, height * 0.75);
    grad.addColorStop(
      0,
      isWarmEvening ? `rgba(255, 206, 130, ${baseAlpha})` : `rgba(255, 246, 205, ${baseAlpha})`
    );
    grad.addColorStop(1, 'rgba(255, 240, 200, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 70, 0);
    ctx.lineTo(x - 130, height * 0.78);
    ctx.lineTo(x - 240, height * 0.78);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawDistantBirds(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  camX: number,
  time: number
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(42, 48, 56, 0.55)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    const span = width + 220;
    const bx = ((i * 290 + time * (18 + i * 4) - camX * 0.05) % span + span) % span - 110;
    const by = height * (0.16 + (i % 3) * 0.055) + Math.sin(time * 1.4 + i * 2) * 8;
    const flap = Math.sin(time * 6.5 + i * 1.8) * 3.5;
    ctx.beginPath();
    ctx.moveTo(bx - 7, by + flap);
    ctx.quadraticCurveTo(bx - 3, by - 3, bx, by);
    ctx.quadraticCurveTo(bx + 3, by - 3, bx + 7, by + flap);
    ctx.stroke();
  }
  ctx.restore();
}

function drawClouds(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  camX: number,
  time: number
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(255, 252, 244, 0.8)';
  const spacing = 360;
  const shift = (camX * 0.04 + time * 5) % spacing;
  for (let i = -1; i < Math.ceil(width / spacing) + 2; i++) {
    const cx = i * spacing - shift;
    const cy = height * 0.14 + Math.sin(i * 2.1) * 26;
    const scale = 0.85 + Math.abs(Math.sin(i * 1.4)) * 0.55;
    ctx.beginPath();
    ctx.arc(cx, cy, 24 * scale, 0, Math.PI * 2);
    ctx.arc(cx + 22 * scale, cy - 8 * scale, 28 * scale, 0, Math.PI * 2);
    ctx.arc(cx + 48 * scale, cy, 22 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHimalayas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  camX: number
): void {
  const baseLine = height * 0.62;
  const span = 1280;
  const shift = ((camX * 0.05) % span + span) % span;

  ctx.save();
  for (let tile = -1; tile <= Math.ceil(width / span) + 1; tile++) {
    const ox = tile * span - shift;
    const peaks = [
      { x: ox + 120, h: 165, w: 290, fishtail: false },
      { x: ox + 360, h: 215, w: 330, fishtail: false },
      { x: ox + 640, h: 255, w: 280, fishtail: true }, // Machhapuchhre vibe
      { x: ox + 930, h: 195, w: 340, fishtail: false },
      { x: ox + 1160, h: 170, w: 270, fishtail: false },
    ];

    for (const p of peaks) {
      // Main mountain silhouette
      ctx.beginPath();
      ctx.moveTo(p.x - p.w * 0.55, baseLine);
      ctx.lineTo(p.x - (p.fishtail ? 14 : 6), baseLine - p.h);
      if (p.fishtail) {
        ctx.lineTo(p.x + 8, baseLine - p.h + 18);
        ctx.lineTo(p.x + 22, baseLine - p.h + 6);
      }
      ctx.lineTo(p.x + p.w * 0.55, baseLine);
      ctx.closePath();
      ctx.fillStyle = '#8faec2';
      ctx.fill();

      // Sunlit snow cap on right side
      ctx.beginPath();
      ctx.moveTo(p.x - (p.fishtail ? 14 : 6), baseLine - p.h);
      if (p.fishtail) {
        ctx.lineTo(p.x + 8, baseLine - p.h + 18);
        ctx.lineTo(p.x + 22, baseLine - p.h + 6);
      }
      ctx.lineTo(p.x + p.w * 0.24, baseLine - p.h * 0.42);
      ctx.lineTo(p.x + 24, baseLine - p.h * 0.5);
      ctx.lineTo(p.x - 16, baseLine - p.h * 0.4);
      ctx.lineTo(p.x - p.w * 0.16, baseLine - p.h * 0.56);
      ctx.closePath();
      ctx.fillStyle = '#fbfaf5';
      ctx.fill();

      // Cool blue snow shadow on left face
      ctx.beginPath();
      ctx.moveTo(p.x - (p.fishtail ? 14 : 6), baseLine - p.h);
      ctx.lineTo(p.x - p.w * 0.26, baseLine - p.h * 0.46);
      ctx.lineTo(p.x - 12, baseLine - p.h * 0.44);
      ctx.lineTo(p.x + 4, baseLine - p.h * 0.62);
      ctx.closePath();
      ctx.fillStyle = '#d3e4f0';
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawHillLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scrollX: number,
  baseY: number,
  amp: number,
  freq: number,
  phase: number,
  fill: string,
  terraceColor: string | null
): void {
  ctx.beginPath();
  ctx.moveTo(0, height);
  const step = 18;
  for (let sx = 0; sx <= width + step; sx += step) {
    const wx = sx + scrollX;
    const y = baseY + Math.sin(wx * freq + phase) * amp + Math.cos(wx * freq * 1.9 + phase) * amp * 0.32;
    ctx.lineTo(sx, y);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();

  if (terraceColor) {
    ctx.save();
    ctx.strokeStyle = terraceColor;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 2;
    for (let row = 1; row <= 3; row++) {
      ctx.beginPath();
      for (let sx = 0; sx <= width + step; sx += step) {
        const wx = sx + scrollX;
        const y =
          baseY +
          row * 24 +
          Math.sin(wx * freq + phase) * amp +
          Math.cos(wx * freq * 1.9 + phase) * amp * 0.32;
        if (sx === 0) ctx.moveTo(sx, y);
        else ctx.lineTo(sx, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPrayerFlags(
  ctx: CanvasRenderingContext2D,
  world: WorldLayout,
  span: PrayerFlagSpan,
  time: number,
  windStrength: number
): void {
  const y1 = getHillHeight(world, span.x1);
  const y2 = getHillHeight(world, span.x2);
  const top1 = y1 - span.height1;
  const top2 = y2 - span.height2;

  // Bamboo poles
  ctx.strokeStyle = '#5c4632';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(span.x1, y1 + 4);
  ctx.lineTo(span.x1, top1);
  ctx.moveTo(span.x2, y2 + 4);
  ctx.lineTo(span.x2, top2);
  ctx.stroke();

  // Catenary rope
  const midX = (span.x1 + span.x2) * 0.5;
  const sagY = Math.max(top1, top2) + 36;
  ctx.strokeStyle = '#4a3d31';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(span.x1, top1 + 4);
  ctx.quadraticCurveTo(midX, sagY, span.x2, top2 + 4);
  ctx.stroke();

  // Fluttering cloth flags (billow noticeably harder in Himalayan wind gusts!)
  const count = 16;
  const windBias = windStrength * 9;
  const windFreq = 4.5 + Math.abs(windStrength) * 6.5;
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const inv = 1 - t;
    const fx = inv * inv * span.x1 + 2 * inv * t * midX + t * t * span.x2;
    const fy = inv * inv * (top1 + 4) + 2 * inv * t * sagY + t * t * (top2 + 4);
    const flutter = windBias + Math.sin(time * windFreq + i * 0.7 + span.x1 * 0.01) * (4 + Math.abs(windStrength) * 4);

    ctx.fillStyle = PRAYER_FLAG_COLORS[i % PRAYER_FLAG_COLORS.length];
    ctx.beginPath();
    ctx.moveTo(fx - 5, fy);
    ctx.lineTo(fx + 5, fy);
    ctx.lineTo(fx + 5 + flutter, fy + 15 - Math.abs(windStrength) * 4);
    ctx.lineTo(fx - 5 + flutter * 0.7, fy + 14 - Math.abs(windStrength) * 3);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRoadsideProp(
  ctx: CanvasRenderingContext2D,
  world: WorldLayout,
  prop: RoadsideProp,
  time: number,
  lang: Language,
  windStrength: number
): void {
  const y = getHillHeight(world, prop.x);
  ctx.save();
  ctx.translate(prop.x, y);
  ctx.scale(prop.scale, prop.scale);

  if (prop.kind === 'tree') {
    // Hillside pine / banyan leaning gently with live wind gusts
    ctx.fillStyle = '#5a3e28';
    ctx.fillRect(-5, -52, 10, 56);
    const sway = windStrength * 11 + Math.sin(time * (1.4 + Math.abs(windStrength) * 2.2) + prop.x * 0.02) * (2.5 + Math.abs(windStrength) * 3.5);
    if (prop.variant === 0) {
      ctx.fillStyle = '#3f6d3e';
      ctx.beginPath();
      ctx.moveTo(sway, -108);
      ctx.lineTo(-32, -48);
      ctx.lineTo(32, -48);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#4e8349';
      ctx.beginPath();
      ctx.moveTo(sway, -116);
      ctx.lineTo(-24, -70);
      ctx.lineTo(24, -70);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#427340';
      ctx.beginPath();
      ctx.arc(-14 + sway, -58, 22, 0, Math.PI * 2);
      ctx.arc(14 + sway, -56, 20, 0, Math.PI * 2);
      ctx.arc(sway, -76, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5c914d';
      ctx.beginPath();
      ctx.arc(4 + sway, -78, 17, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (prop.kind === 'marigold') {
    // Clay pot with Nepali Sayapatri (marigold) blooms
    ctx.fillStyle = '#b45a36';
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(-13, -14);
    ctx.lineTo(13, -14);
    ctx.lineTo(10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3d6f3b';
    ctx.beginPath();
    ctx.arc(0, -18, 12, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#f29f18';
    [
      [-7, -21],
      [0, -25],
      [7, -20],
    ].forEach(([mx, my]) => {
      ctx.beginPath();
      ctx.arc(mx, my, 5, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (prop.kind === 'haystack') {
    ctx.fillStyle = '#d9b25f';
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.quadraticCurveTo(-20, -40, 0, -48);
    ctx.quadraticCurveTo(20, -40, 24, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#735334';
    ctx.fillRect(-2, -55, 4, 14);
  } else if (prop.kind === 'chorten') {
    // Small whitewashed hillside stupa
    ctx.fillStyle = '#ece6d8';
    ctx.strokeStyle = '#47433b';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-18, -14, 36, 14);
    ctx.strokeRect(-18, -14, 36, 14);
    ctx.beginPath();
    ctx.arc(0, -20, 13, Math.PI, 0);
    ctx.lineTo(13, -14);
    ctx.lineTo(-13, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d8a638';
    ctx.beginPath();
    ctx.moveTo(-5, -33);
    ctx.lineTo(0, -48);
    ctx.lineTo(5, -33);
    ctx.closePath();
    ctx.fill();
  } else if (prop.kind === 'sign') {
    // Hilarious Nepali hillside road meme signboard!
    const sign = ROADSIDE_MEME_SIGNS[prop.variant % ROADSIDE_MEME_SIGNS.length];
    const text = lang === 'ne' ? sign.ne : sign.en;

    // Weathered steel/wood post
    ctx.fillStyle = '#534942';
    ctx.fillRect(-3.5, -72, 7, 74);
    ctx.fillStyle = '#2d2622';
    ctx.fillRect(-1.5, -72, 2, 74);

    // Measure sign width nicely
    ctx.font = '700 11.5px "Noto Sans Devanagari", "Bricolage Grotesque", sans-serif';
    const textW = ctx.measureText(text).width;
    const boxW = Math.max(88, textW + 20);
    const boxH = 30;
    const boxY = -92;

    // Shadow behind sign plate
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.roundRect(-boxW * 0.5 + 2, boxY + 2, boxW, boxH, 5);
    ctx.fill();

    // Classic Nepali roadside yellow/white warning sign styling
    const isYellow = prop.variant % 2 === 0;
    ctx.fillStyle = isYellow ? '#f4c531' : '#f7f3e8';
    ctx.strokeStyle = isYellow ? '#2b2418' : '#256047';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-boxW * 0.5, boxY, boxW, boxH, 5);
    ctx.fill();
    ctx.stroke();

    // Inner hairline border
    ctx.strokeStyle = isYellow ? 'rgba(43,36,24,0.25)' : 'rgba(37,96,71,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-boxW * 0.5 + 3, boxY + 3, boxW - 6, boxH - 6, 3);
    ctx.stroke();

    ctx.fillStyle = isYellow ? '#1f1910' : '#183d2e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, boxY + boxH * 0.5 + 0.5);
  } else {
    // Roadside bush
    ctx.fillStyle = '#4c7e44';
    ctx.beginPath();
    ctx.arc(-10, -6, 12, Math.PI, 0);
    ctx.arc(8, -8, 14, Math.PI, 0);
    ctx.arc(0, -14, 12, Math.PI, 0);
    ctx.fill();
  }

  ctx.restore();
}

function drawTeaShop(
  ctx: CanvasRenderingContext2D,
  world: WorldLayout,
  startX: number,
  time: number,
  lang: Language
): void {
  const y = getHillHeight(world, startX - 75);
  ctx.save();
  ctx.translate(startX - 115, y);

  // Brick/mud wall body
  ctx.fillStyle = '#d9b98c';
  ctx.strokeStyle = '#3b2c20';
  ctx.lineWidth = 2.5;
  ctx.fillRect(-75, -108, 150, 108);
  ctx.strokeRect(-75, -108, 150, 108);

  // Red ochre lower band (Nepali village house style!)
  ctx.fillStyle = '#9c4331';
  ctx.fillRect(-75, -34, 150, 34);
  ctx.strokeRect(-75, -34, 150, 34);

  // Corrugated tin roof
  ctx.fillStyle = '#385d75';
  ctx.beginPath();
  ctx.moveTo(-92, -104);
  ctx.lineTo(0, -138);
  ctx.lineTo(92, -104);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Shop awning
  ctx.fillStyle = '#cf5236';
  ctx.beginPath();
  ctx.moveTo(-76, -78);
  ctx.lineTo(76, -78);
  ctx.lineTo(86, -60);
  ctx.lineTo(-86, -60);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Awning stripes
  ctx.fillStyle = '#f5ead6';
  for (let sx = -60; sx <= 50; sx += 28) {
    ctx.beginPath();
    ctx.moveTo(sx, -78);
    ctx.lineTo(sx + 13, -78);
    ctx.lineTo(sx + 16, -60);
    ctx.lineTo(sx + 2, -60);
    ctx.closePath();
    ctx.fill();
  }

  // Serving window
  ctx.fillStyle = '#402c20';
  ctx.fillRect(-38, -56, 76, 30);
  ctx.strokeStyle = '#6c4931';
  ctx.lineWidth = 3;
  ctx.strokeRect(-38, -56, 76, 30);

  // Steaming kettle
  ctx.fillStyle = '#c8c8cc';
  ctx.beginPath();
  ctx.arc(14, -33, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  for (let k = 0; k < 2; k++) {
    const sy = ((time * 18 + k * 14) % 24);
    ctx.globalAlpha = 1 - sy / 24;
    ctx.beginPath();
    ctx.arc(14 + Math.sin(time * 4 + k) * 3, -44 - sy, 3.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Hanging signboard
  ctx.fillStyle = '#f7ebd2';
  ctx.strokeStyle = '#3b2c20';
  ctx.lineWidth = 2;
  ctx.fillRect(-46, -101, 92, 20);
  ctx.strokeRect(-46, -101, 92, 20);
  ctx.fillStyle = '#8b2f1d';
  ctx.font = '700 12px "Noto Sans Devanagari", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(lang === 'ne' ? 'चिया पसल' : 'TEA SHOP', 0, -91);

  ctx.restore();
}

function drawCustomerHouse(
  ctx: CanvasRenderingContext2D,
  world: WorldLayout,
  finishX: number,
  time: number,
  isCelebrating: boolean,
  lang: Language
): void {
  const y = getHillHeight(world, finishX + 40);
  ctx.save();
  ctx.translate(finishX + 68, y);

  // Finish pole / checkered welcome arch
  ctx.save();
  ctx.translate(-74, 0);
  ctx.strokeStyle = '#3b2c20';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -148);
  ctx.stroke();

  // Marigold garland banner
  ctx.strokeStyle = '#e8931a';
  ctx.lineWidth = 7;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(-4, -138);
  ctx.quadraticCurveTo(38, -118, 78, -136);
  ctx.stroke();
  ctx.setLineDash([]);

  // Checkered finish flag
  const wave = Math.sin(time * 5) * 4;
  ctx.fillStyle = '#fcfaf2';
  ctx.strokeStyle = '#2d2926';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -148);
  ctx.lineTo(42, -146 + wave);
  ctx.lineTo(42, -118 + wave);
  ctx.lineTo(0, -120);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1f241f';
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      if ((r + c) % 2 === 0) {
        ctx.fillRect(2 + c * 10, -146 + r * 9 + wave * (c / 4), 10, 9);
      }
    }
  }
  ctx.restore();

  // Traditional stone-and-brick Nepali customer home
  ctx.fillStyle = '#e8d7be';
  ctx.strokeStyle = '#3b2c20';
  ctx.lineWidth = 2.5;
  ctx.fillRect(-52, -124, 152, 124);
  ctx.strokeRect(-52, -124, 152, 124);

  // Terracotta base
  ctx.fillStyle = '#a44b35';
  ctx.fillRect(-52, -36, 152, 36);
  ctx.strokeRect(-52, -36, 152, 36);

  // Carved wooden door & window
  ctx.fillStyle = '#6b4226';
  ctx.fillRect(-16, -62, 36, 62);
  ctx.strokeRect(-16, -62, 36, 62);
  ctx.fillStyle = '#f9e1a0';
  ctx.fillRect(36, -92, 32, 30);
  ctx.strokeStyle = '#6b4226';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, -92, 32, 30);

  // Slate pitched roof
  ctx.fillStyle = '#5c463c';
  ctx.strokeStyle = '#3b2c20';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-70, -120);
  ctx.lineTo(24, -162);
  ctx.lineTo(118, -120);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Signboard
  ctx.fillStyle = '#f9edd6';
  ctx.fillRect(-26, -118, 98, 22);
  ctx.strokeRect(-26, -118, 98, 22);
  ctx.fillStyle = '#2f5f3b';
  ctx.font = '700 12px "Noto Sans Devanagari", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(lang === 'ne' ? 'ग्राहकको घर' : 'CUSTOMER', 23, -107);

  // Waiting happy customer waving outside!
  const hop = isCelebrating ? Math.abs(Math.sin(time * 12)) * 12 : 0;
  ctx.save();
  ctx.translate(-34, -hop);
  // Legs
  ctx.strokeStyle = '#384664';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-4, -16);
  ctx.lineTo(-5, 0);
  ctx.moveTo(4, -16);
  ctx.lineTo(5, 0);
  ctx.stroke();
  // Body (warm shawl/kurta)
  ctx.fillStyle = '#d65d3b';
  ctx.strokeStyle = '#3b2c20';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-10, -40, 20, 26, 6);
  ctx.fill();
  ctx.stroke();
  // Waving arm
  const armWave = Math.sin(time * (isCelebrating ? 14 : 4)) * 0.45;
  ctx.save();
  ctx.translate(-9, -35);
  ctx.rotate(-2.2 + armWave);
  ctx.strokeStyle = '#c48660';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(18, 0);
  ctx.stroke();
  ctx.restore();
  // Head
  ctx.fillStyle = '#c48660';
  ctx.beginPath();
  ctx.arc(0, -50, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Dhaka topi!
  ctx.fillStyle = '#9e2a2b';
  ctx.beginPath();
  ctx.moveTo(-9, -54);
  ctx.lineTo(-7, -64);
  ctx.lineTo(8, -61);
  ctx.lineTo(9, -54);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawTerrainAndRoad(
  ctx: CanvasRenderingContext2D,
  world: WorldLayout,
  viewLeft: number,
  viewRight: number,
  viewHeight: number,
  theme: typeof SKY_THEMES.morning
): void {
  const step = 8;
  const bottomY = viewHeight + 380;

  // Separate road segments across bridges for real deep mountain ravines
  const sortedBridges = [...world.bridges].sort((a, b) => a.x - b.x);
  const segments: Array<[number, number]> = [];
  let cursor = viewLeft;

  for (const b of sortedBridges) {
    if (b.x + b.width < viewLeft || b.x > viewRight) continue;
    if (b.x > cursor) {
      segments.push([cursor, Math.min(viewRight, b.x)]);
    }
    // Realistic deep Himalayan river gorge beneath each suspension bridge
    const by = getHillHeight(world, b.x);
    const ravineGrad = ctx.createLinearGradient(0, by, 0, by + 230);
    ravineGrad.addColorStop(0, 'rgba(64, 98, 88, 0.72)');
    ravineGrad.addColorStop(0.42, 'rgba(38, 62, 54, 0.92)');
    ravineGrad.addColorStop(0.76, '#2f5f7a');
    ravineGrad.addColorStop(1, '#1d445d');
    ctx.fillStyle = ravineGrad;
    ctx.fillRect(b.x, by + 6, b.width, bottomY - by);

    // Subtle river rapids highlights
    ctx.fillStyle = 'rgba(210, 238, 252, 0.34)';
    ctx.fillRect(b.x + 8, by + 150, b.width - 16, 4);
    ctx.fillStyle = 'rgba(235, 248, 255, 0.25)';
    ctx.fillRect(b.x + 26, by + 162, b.width * 0.45, 3);
    ctx.fillRect(b.x + b.width * 0.56, by + 170, b.width * 0.28, 3);

    cursor = Math.max(cursor, b.x + b.width);
  }
  if (cursor < viewRight) {
    segments.push([cursor, viewRight]);
  }

  const isInsidePothole = (x: number, pad = 6) =>
    world.potholes.some((p) => Math.abs(x - p.x) < p.width * 0.5 + pad);

  for (const [xStart, xEnd] of segments) {
    if (xEnd - xStart < 2) continue;

    // 1. Deep hillside cliff & soil base below road
    ctx.beginPath();
    ctx.moveTo(xStart, bottomY);
    for (let x = xStart; x <= xEnd; x += step) {
      ctx.lineTo(x, getGroundHeight(world, x));
    }
    ctx.lineTo(xEnd, getGroundHeight(world, xEnd));
    ctx.lineTo(xEnd, bottomY);
    ctx.closePath();
    const cliffGrad = ctx.createLinearGradient(0, -30, 0, bottomY * 0.52);
    cliffGrad.addColorStop(0, '#5a5650');
    cliffGrad.addColorStop(0.18, '#6a5b47');
    cliffGrad.addColorStop(0.5, '#4b4032');
    cliffGrad.addColorStop(1, '#2b241d');
    ctx.fillStyle = cliffGrad;
    ctx.fill();

    // 2. Fitted Nepali stone masonry retaining wall band right beneath the roadbed (26px -> 98px deep)
    const wallTopOff = 26;
    const wallBotOff = 98;
    ctx.save();
    ctx.beginPath();
    for (let x = xStart; x <= xEnd; x += step) {
      const y = getGroundHeight(world, x) + wallTopOff;
      if (x === xStart) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let x = xEnd; x >= xStart; x -= step) {
      ctx.lineTo(x, getGroundHeight(world, x) + wallBotOff);
    }
    ctx.closePath();
    const wallGrad = ctx.createLinearGradient(0, wallTopOff, 0, wallBotOff + 40);
    wallGrad.addColorStop(0, '#7c7569');
    wallGrad.addColorStop(0.55, '#666056');
    wallGrad.addColorStop(1, '#4c463e');
    ctx.fillStyle = wallGrad;
    ctx.fill();
    ctx.clip();

    // Horizontal stone courses + staggered vertical mortar seams
    const courseRows = [44, 62, 80];
    ctx.strokeStyle = 'rgba(34, 30, 26, 0.45)';
    ctx.lineWidth = 1.6;
    for (const rowOff of courseRows) {
      ctx.beginPath();
      for (let x = xStart; x <= xEnd; x += step) {
        const y = getGroundHeight(world, x) + rowOff;
        if (x === xStart) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    const stoneW = 36;
    for (let row = 0; row < 4; row++) {
      const rTop = wallTopOff + row * 18;
      const rBot = rTop + 18;
      const stagger = row % 2 === 0 ? 0 : stoneW * 0.5;
      for (let sx = Math.floor((xStart - stagger) / stoneW) * stoneW + stagger; sx < xEnd; sx += stoneW) {
        const gyTop = getGroundHeight(world, sx) + rTop;
        const gyBot = getGroundHeight(world, sx) + rBot;
        const shade = Math.sin(sx * 0.09 + row * 2.1);
        ctx.fillStyle = shade > 0.2 ? 'rgba(255,250,238,0.08)' : shade < -0.2 ? 'rgba(0,0,0,0.14)' : 'rgba(0,0,0,0)';
        ctx.fillRect(sx + 1, gyTop + 1, stoneW - 2, rBot - rTop - 2);
        ctx.strokeStyle = 'rgba(28, 25, 22, 0.42)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx, gyTop);
        ctx.lineTo(sx, gyBot);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 3. Soft dark cast shadow under the road curb overhang
    ctx.beginPath();
    for (let x = xStart; x <= xEnd; x += step) {
      const y = getGroundHeight(world, x) + 27;
      if (x === xStart) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(22, 18, 14, 0.55)';
    ctx.lineWidth = 5;
    ctx.stroke();

    // 4. Compact dusty gravel sub-shoulder strip (between asphalt and stone wall)
    ctx.beginPath();
    for (let x = xStart; x <= xEnd; x += step) {
      const y = getGroundHeight(world, x) + 20;
      if (x === xStart) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let x = xEnd; x >= xStart; x -= step) {
      ctx.lineTo(x, getGroundHeight(world, x) + 28);
    }
    ctx.closePath();
    ctx.fillStyle = '#9a8b74';
    ctx.fill();

    // 5. Realistic Dark Tarmac Roadway (crisp 23px cross-section with vertical wear sheen)
    ctx.save();
    ctx.beginPath();
    for (let x = xStart; x <= xEnd; x += step) {
      const y = getGroundHeight(world, x);
      if (x === xStart) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineTo(xEnd, getGroundHeight(world, xEnd));
    for (let x = xEnd; x >= xStart; x -= step) {
      ctx.lineTo(x, getGroundHeight(world, x) + 23);
    }
    ctx.closePath();
    const roadGrad = ctx.createLinearGradient(0, -30, 0, 60);
    roadGrad.addColorStop(0, '#5a6066');
    roadGrad.addColorStop(0.5, theme.asphalt);
    roadGrad.addColorStop(1, '#32363b');
    ctx.fillStyle = roadGrad;
    ctx.fill();
    ctx.clip();

    // Fine realistic asphalt mineral aggregate speckles
    for (let gx = Math.floor(xStart / 11) * 11; gx < xEnd; gx += 11) {
      const hash = Math.sin(gx * 12.9898) * 43758.5453;
      const frac = hash - Math.floor(hash);
      const gy = getGroundHeight(world, gx) + 2 + frac * 18;
      ctx.fillStyle = frac > 0.5 ? 'rgba(255, 250, 238, 0.13)' : 'rgba(15, 16, 18, 0.28)';
      ctx.fillRect(gx, gy, 2, 1.5);
    }

    // Subtle sunlit top tire-track bevel
    ctx.beginPath();
    for (let x = xStart; x <= xEnd; x += step) {
      const y = getGroundHeight(world, x) + 1.5;
      if (x === xStart) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(240, 240, 235, 0.24)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Painted roadside white edge stripe (cleanly following slope)
    ctx.beginPath();
    for (let x = xStart; x <= xEnd; x += step) {
      const y = getGroundHeight(world, x) + 18.5;
      if (x === xStart) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(246, 242, 230, 0.58)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // 6. Painted amber-yellow center dashes (CLEANLY skipped across potholes!)
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 198, 66, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    const dashLen = 26;
    const period = 62;
    for (let dx = Math.floor(xStart / period) * period; dx < xEnd; dx += period) {
      const segA = Math.max(xStart, dx);
      const segB = Math.min(xEnd, dx + dashLen);
      if (segB - segA < 6) continue;
      if (isInsidePothole(segA) || isInsidePothole(segB) || isInsidePothole((segA + segB) * 0.5)) continue;
      ctx.beginPath();
      ctx.moveTo(segA, getGroundHeight(world, segA) + 10);
      ctx.lineTo((segA + segB) * 0.5, getGroundHeight(world, (segA + segB) * 0.5) + 10);
      ctx.lineTo(segB, getGroundHeight(world, segB) + 10);
      ctx.stroke();
    }
    ctx.restore();

    // 7. Delicate mossy grass tufts & wildflowers perched along the curb shoulder
    ctx.strokeStyle = '#5d8d3f';
    ctx.lineWidth = 1.6;
    for (let fx = Math.floor(xStart / 54) * 54; fx < xEnd; fx += 54) {
      if (isInsidePothole(fx, 18)) continue;
      const fy = getGroundHeight(world, fx) + 27;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx - 3.5, fy - 7);
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + 0.5, fy - 9);
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + 4, fy - 6.5);
      ctx.stroke();
      if (Math.abs(Math.sin(fx * 0.19)) > 0.72) {
        ctx.fillStyle = fx % 108 === 0 ? '#f4c430' : '#f7f3e8';
        ctx.beginPath();
        ctx.arc(fx + 1, fy - 8.5, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 8. Properly carved recessed potholes with broken asphalt rim, exposed gravel & sky puddle!
  for (const p of world.potholes) {
    if (p.x + p.width < viewLeft || p.x - p.width > viewRight) continue;
    const baseY = getHillHeight(world, p.x);
    const dipY = baseY + p.depth * 0.65;
    const hw = p.width * 0.48;
    ctx.save();

    // Exposed cracked gravel basin following the terrain depression
    ctx.beginPath();
    ctx.moveTo(p.x - hw, baseY + 1);
    ctx.quadraticCurveTo(p.x - hw * 0.4, dipY + 5, p.x, dipY + 6);
    ctx.quadraticCurveTo(p.x + hw * 0.4, dipY + 5, p.x + hw, baseY + 1);
    ctx.lineTo(p.x + hw * 0.85, dipY + 12);
    ctx.lineTo(p.x - hw * 0.85, dipY + 12);
    ctx.closePath();
    ctx.fillStyle = '#332b23';
    ctx.fill();

    // Crisp broken asphalt lip shadow
    ctx.strokeStyle = '#1b1816';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(p.x - hw, baseY + 1.5);
    ctx.quadraticCurveTo(p.x, dipY + 5.5, p.x + hw, baseY + 1.5);
    ctx.stroke();

    // Realistic muddy rainwater puddle inside bottom of pothole
    ctx.beginPath();
    ctx.ellipse(p.x, dipY + 1, hw * 0.64, Math.max(3, p.depth * 0.24), 0, 0, Math.PI * 2);
    ctx.fillStyle = '#627c8c';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.x - hw * 0.14, dipY, hw * 0.34, Math.max(1.8, p.depth * 0.11), 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(218, 240, 252, 0.55)';
    ctx.fill();

    // Hairline radial asphalt cracks on sides
    ctx.strokeStyle = 'rgba(20, 18, 16, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(p.x - hw + 2, baseY + 2);
    ctx.lineTo(p.x - hw - 10, baseY + 8);
    ctx.moveTo(p.x + hw - 2, baseY + 2);
    ctx.lineTo(p.x + hw + 9, baseY + 7);
    ctx.stroke();

    ctx.restore();
  }
}

function drawBridge(
  ctx: CanvasRenderingContext2D,
  world: WorldLayout,
  bridge: Bridge
): void {
  const yL = getHillHeight(world, bridge.x);
  const yR = getHillHeight(world, bridge.x + bridge.width);

  ctx.save();

  // Heavy masonry stone abutments anchored into cliff edges
  for (const [ax, ay] of [
    [bridge.x - 22, yL - 2],
    [bridge.x + bridge.width - 8, yR - 2],
  ]) {
    ctx.fillStyle = '#6b655b';
    ctx.strokeStyle = '#2e2a25';
    ctx.lineWidth = 2;
    ctx.fillRect(ax, ay, 30, 86);
    ctx.strokeRect(ax, ay, 30, 86);
    ctx.strokeStyle = 'rgba(30,27,24,0.45)';
    ctx.lineWidth = 1.4;
    for (let cy = 18; cy < 80; cy += 18) {
      ctx.beginPath();
      ctx.moveTo(ax, ay + cy);
      ctx.lineTo(ax + 30, ay + cy);
      ctx.stroke();
    }
  }

  // Steel-truss Nepali झोलुङ्गे पुल towers
  for (const tx of [bridge.x - 4, bridge.x + bridge.width - 8]) {
    const ty = tx < bridge.x + 10 ? yL : yR;
    ctx.fillStyle = '#53626c';
    ctx.strokeStyle = '#21272b';
    ctx.lineWidth = 2;
    ctx.fillRect(tx, ty - 88, 12, 90);
    ctx.strokeRect(tx, ty - 88, 12, 90);
    ctx.strokeStyle = '#9aa8b2';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(tx + 2, ty - 82);
    ctx.lineTo(tx + 10, ty - 60);
    ctx.moveTo(tx + 10, ty - 82);
    ctx.lineTo(tx + 2, ty - 60);
    ctx.moveTo(tx + 2, ty - 56);
    ctx.lineTo(tx + 10, ty - 34);
    ctx.moveTo(tx + 10, ty - 56);
    ctx.lineTo(tx + 2, ty - 34);
    ctx.stroke();
    ctx.fillStyle = '#c94a32';
    ctx.fillRect(tx - 2, ty - 93, 16, 6);
  }

  // Main suspension catenary cable
  const midX = bridge.x + bridge.width * 0.5;
  const cableSagY = (yL + yR) * 0.5 - 24 + bridge.sag * 0.85;
  ctx.strokeStyle = '#282c30';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(bridge.x + 2, yL - 80);
  ctx.quadraticCurveTo(midX, cableSagY, bridge.x + bridge.width - 2, yR - 80);
  ctx.stroke();

  // Secondary safety cable
  ctx.strokeStyle = 'rgba(50, 56, 62, 0.72)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(bridge.x + 2, yL - 32);
  ctx.quadraticCurveTo(midX, (yL + yR) * 0.5 - 20 + bridge.sag * 0.96, bridge.x + bridge.width - 2, yR - 32);
  ctx.stroke();

  // Vertical steel suspender rods & weathered timber deck planks
  const step = bridge.width / bridge.planks;
  for (let i = 0; i < bridge.planks; i++) {
    const px = bridge.x + i * step;
    const u = (px + step * 0.5 - bridge.x) / bridge.width;
    const deckY = getGroundHeight(world, px + step * 0.5);

    if (i % 2 === 0) {
      const inv = 1 - u;
      const cx = inv * inv * (bridge.x + 2) + 2 * inv * u * midX + u * u * (bridge.x + bridge.width - 2);
      const cy = inv * inv * (yL - 80) + 2 * inv * u * cableSagY + u * u * (yR - 80);
      ctx.strokeStyle = 'rgba(42, 46, 50, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(px + step * 0.5, deckY);
      ctx.stroke();
    }

    ctx.fillStyle = '#3b4248';
    ctx.fillRect(px, deckY + 8, step, 5);

    ctx.fillStyle = i % 3 === 0 ? '#9c6e3f' : i % 2 === 0 ? '#8c6137' : '#a87948';
    ctx.strokeStyle = '#3a2716';
    ctx.lineWidth = 1.4;
    ctx.fillRect(px + 0.8, deckY, step - 1.6, 10);
    ctx.strokeRect(px + 0.8, deckY, step - 1.6, 10);
    ctx.fillStyle = 'rgba(255, 240, 210, 0.2)';
    ctx.fillRect(px + 1.5, deckY + 1, step - 3, 2);
  }

  ctx.restore();
}

function drawOmelette(
  ctx: CanvasRenderingContext2D,
  om: BrokenOmelette,
  time: number
): void {
  ctx.save();
  ctx.translate(om.wx, om.wy + 2);
  ctx.rotate(om.angle);
  ctx.scale(om.scale, om.scale * 0.45);

  // White splat
  ctx.fillStyle = '#fcfaf0';
  ctx.strokeStyle = '#d8ccb2';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.bezierCurveTo(-24, -18, -8, -22, 2, -16);
  ctx.bezierCurveTo(14, -22, 26, -12, 22, 4);
  ctx.bezierCurveTo(20, 18, 4, 20, -6, 14);
  ctx.bezierCurveTo(-18, 18, -24, 10, -22, 0);
  ctx.fill();
  ctx.stroke();

  // Golden sunny-side-up yolk
  ctx.fillStyle = '#f5a623';
  ctx.beginPath();
  ctx.arc(1, -1, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.arc(-2, -4, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Tiny comedic steam puff
  if (om.smokeTimer > 0) {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 250, 240, ${Math.min(0.45, om.smokeTimer * 0.25)})`;
    ctx.lineWidth = 2;
    const s = Math.sin(time * 4 + om.wx) * 4;
    ctx.beginPath();
    ctx.moveTo(om.wx, om.wy - 4);
    ctx.quadraticCurveTo(om.wx + s, om.wy - 16, om.wx - s * 0.6, om.wy - 26);
    ctx.stroke();
    ctx.restore();
  }
}

function drawDog(
  ctx: CanvasRenderingContext2D,
  world: WorldLayout,
  dog: SleepingDog,
  time: number
): void {
  const dx = dog.x + dog.runOffset;
  const groundY = getGroundHeight(world, dx);
  ctx.save();
  ctx.translate(dx, groundY + dog.yOffset);

  if (dog.state === 'sleeping') {
    const breath = 1 + Math.sin(time * 2.2 + dog.snorePhase) * 0.06;
    ctx.scale(1, breath);

    // Shadow
    ctx.fillStyle = 'rgba(25, 20, 15, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, -1, 28, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Curled sleeping Nepali street dog body
    ctx.fillStyle = dog.breedColor;
    ctx.strokeStyle = '#33261d';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-2, -12, 23, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Spot patch
    ctx.fillStyle = dog.spotColor;
    ctx.beginPath();
    ctx.ellipse(-8, -14, 9, 6, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Tail tucked
    ctx.strokeStyle = dog.breedColor;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-22, -10);
    ctx.quadraticCurveTo(-30, -20, -20, -21);
    ctx.stroke();

    // Resting head
    ctx.fillStyle = dog.breedColor;
    ctx.strokeStyle = '#33261d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(18, -9, 12, 9, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Floppy ear
    ctx.fillStyle = dog.spotColor;
    ctx.beginPath();
    ctx.ellipse(14, -12, 5, 8, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Closed sleeping eye + black nose
    ctx.strokeStyle = '#241c16';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(19, -11);
    ctx.lineTo(24, -11);
    ctx.stroke();
    ctx.fillStyle = '#241c16';
    ctx.beginPath();
    ctx.arc(29, -8, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Floating Zzz
    const zPhase = (time * 0.9 + dog.snorePhase) % 1;
    ctx.fillStyle = `rgba(255, 250, 232, ${1 - zPhase})`;
    ctx.font = '700 13px "Bricolage Grotesque", sans-serif';
    ctx.fillText('Z', 24 + zPhase * 12, -26 - zPhase * 22);
    ctx.font = '700 10px "Bricolage Grotesque", sans-serif';
    ctx.fillText('z', 34 + zPhase * 18, -36 - zPhase * 26);
  } else {
    // Awake, startled & sprinting dog!
    ctx.scale(dog.runDir, 1);
    const legSwing = Math.sin(time * 26) * 8;

    // Legs
    ctx.strokeStyle = '#33261d';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12, -16);
    ctx.lineTo(-14 - legSwing, -2);
    ctx.moveTo(10, -16);
    ctx.lineTo(12 + legSwing, -2);
    ctx.stroke();

    // Body
    ctx.fillStyle = dog.breedColor;
    ctx.strokeStyle = '#33261d';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, -21, 21, 11, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Upward startled tail
    ctx.strokeStyle = dog.breedColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-19, -24);
    ctx.quadraticCurveTo(-28, -38, -22, -44);
    ctx.stroke();

    // Head
    ctx.fillStyle = dog.breedColor;
    ctx.strokeStyle = '#33261d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(19, -28, 11, 9, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Wide startled eye & bark mouth
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(22, -30, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d1815';
    ctx.beginPath();
    ctx.arc(23, -30, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Exclamation mark!
    if (dog.state === 'running' || dog.state === 'waking') {
      ctx.fillStyle = '#d9483b';
      ctx.font = '800 18px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', 20, -47);
    }
  }

  ctx.restore();
}

function drawScooterAndChicken(ctx: CanvasRenderingContext2D, s: RenderState): void {
  const sc = s.scooter;
  const basketLvl = s.upgrades.basket;
  const susLvl = s.upgrades.suspension;
  const helmetLvl = s.upgrades.helmet;
  const hornLvl = s.upgrades.horn;

  ctx.save();
  ctx.translate(sc.x, sc.y);
  ctx.rotate(sc.angle);

  // Subtle drop shadow near wheels
  ctx.fillStyle = 'rgba(28, 22, 16, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 54, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wheels (mounted below suspension travel!)
  const wheelY = 0;
  drawWheel(ctx, -38, wheelY, 15, sc.wheelRot, susLvl);
  drawWheel(ctx, 38, wheelY, 15, sc.wheelRot, susLvl);

  // Scooter chassis (affected by susOffset)
  ctx.save();
  ctx.translate(0, sc.susOffset);

  // Suspension coil springs (visually thicker & gold at higher upgrades!)
  ctx.strokeStyle = susLvl >= 2 ? '#e3a528' : susLvl === 1 ? '#5f7382' : '#555';
  ctx.lineWidth = 2.5 + susLvl * 0.7;
  ctx.beginPath();
  for (const wx of [-32, 34]) {
    ctx.moveTo(wx, -16);
    ctx.lineTo(wx - 4, -10 - sc.susOffset * 0.25);
    ctx.lineTo(wx + 4, -5 - sc.susOffset * 0.5);
    ctx.lineTo(wx, 0 - sc.susOffset);
  }
  ctx.stroke();

  // Exhaust pipe
  ctx.fillStyle = '#6d7378';
  ctx.strokeStyle = '#2a2e30';
  ctx.lineWidth = 2;
  ctx.fillRect(-52, -13, 24, 6);
  ctx.strokeRect(-52, -13, 24, 6);

  // Vintage mint/crimson scooter body
  const bodyColor = '#2a8f7c';
  const trimColor = '#f5ecd8';
  ctx.fillStyle = bodyColor;
  ctx.strokeStyle = '#1f2926';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-44, -16);
  ctx.quadraticCurveTo(-48, -32, -24, -34);
  ctx.lineTo(-4, -30);
  ctx.lineTo(14, -15);
  ctx.lineTo(24, -15);
  ctx.lineTo(30, -48);
  ctx.quadraticCurveTo(38, -50, 42, -38);
  ctx.lineTo(44, -14);
  ctx.lineTo(-44, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cream racing stripe
  ctx.fillStyle = trimColor;
  ctx.beginPath();
  ctx.roundRect(-36, -24, 34, 6, 3);
  ctx.fill();

  // Front mudguard
  ctx.fillStyle = '#d9483b';
  ctx.beginPath();
  ctx.arc(38, -6, 17, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  ctx.fill();

  // Seat
  ctx.fillStyle = '#6e3f24';
  ctx.strokeStyle = '#241812';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-12, -41, 28, 9, 4);
  ctx.fill();
  ctx.stroke();

  // Steering column & handlebars
  ctx.strokeStyle = '#2c3032';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(31, -46);
  ctx.lineTo(24, -66);
  ctx.stroke();
  // Headlight
  ctx.fillStyle = '#fff3b8';
  ctx.strokeStyle = '#1f241f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(35, -52, 7.5, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.lineTo(30, -59.5);
  ctx.lineTo(30, -44.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Brass Horn upgrade (visible on handlebar!)
  if (hornLvl > 0) {
    ctx.save();
    ctx.translate(32, -63);
    const scaleHorn = 0.9 + hornLvl * 0.14 + (sc.honkFlash > 0 ? 0.28 : 0);
    ctx.scale(scaleHorn, scaleHorn);
    ctx.fillStyle = hornLvl === 3 ? '#ffcb38' : '#dfa72c';
    ctx.strokeStyle = '#3b2810';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-2, -3);
    ctx.lineTo(13, -7);
    ctx.lineTo(13, 7);
    ctx.lineTo(-2, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Red squeeze bulb
    ctx.fillStyle = '#d9483b';
    ctx.beginPath();
    ctx.arc(-6, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // ---- BACK BASKET & EGGS ----
  const rimH = 22 + basketLvl * 6;
  const basketCx = -33;
  const basketBottomY = -34;
  const basketHalfW = 25;

  // Back wall of bamboo basket
  ctx.fillStyle = '#b98643';
  ctx.strokeStyle = '#473014';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(basketCx - basketHalfW - 4, basketBottomY - rimH);
  ctx.lineTo(basketCx + basketHalfW + 4, basketBottomY - rimH);
  ctx.lineTo(basketCx + basketHalfW, basketBottomY);
  ctx.lineTo(basketCx - basketHalfW, basketBottomY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Padded quilt cushion lining if upgraded!
  if (basketLvl > 0) {
    const padColor = basketLvl === 3 ? '#d9483b' : basketLvl === 2 ? '#e69f24' : '#f2dfba';
    ctx.fillStyle = padColor;
    ctx.fillRect(basketCx - basketHalfW + 2, basketBottomY - rimH + 2, basketHalfW * 2 - 4, rimH - 5);
  }

  // Straw hay nest at bottom of basket
  ctx.strokeStyle = '#f0cd67';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(basketCx - basketHalfW + 3, basketBottomY - 5);
  ctx.quadraticCurveTo(basketCx, basketBottomY - 12, basketCx + basketHalfW - 3, basketBottomY - 5);
  ctx.stroke();

  // Eggs & hatched chicks inside basket!
  for (const egg of s.eggs) {
    if (egg.state === 'basket' || egg.state === 'hatched_basket') {
      ctx.save();
      ctx.translate(basketCx + egg.bx, basketBottomY - 10 + egg.by);
      ctx.rotate(egg.angle);
      if (egg.state === 'hatched_basket') {
        drawChickSprite(ctx, egg.chickDir, egg.chickPhase, s.time);
      } else {
        drawEggSprite(ctx, egg, s.time);
      }
      ctx.restore();
    }
  }

  // Front lattice rim of bamboo basket (drawn IN FRONT of egg bottoms!)
  ctx.save();
  ctx.fillStyle = 'rgba(201, 149, 77, 0.92)';
  ctx.strokeStyle = '#473014';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(basketCx - basketHalfW - 3, basketBottomY - rimH * 0.62);
  ctx.lineTo(basketCx + basketHalfW + 3, basketBottomY - rimH * 0.62);
  ctx.lineTo(basketCx + basketHalfW, basketBottomY);
  ctx.lineTo(basketCx - basketHalfW, basketBottomY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bamboo weave cross-hatches
  ctx.strokeStyle = '#6f481f';
  ctx.lineWidth = 1.4;
  for (let wx = -20; wx <= 20; wx += 10) {
    ctx.beginPath();
    ctx.moveTo(basketCx + wx, basketBottomY - rimH * 0.6);
    ctx.lineTo(basketCx + wx * 0.92, basketBottomY);
    ctx.stroke();
  }
  ctx.restore();

  // Cushion rim trim for upgraded basket
  if (basketLvl > 0) {
    ctx.strokeStyle = basketLvl === 3 ? '#fff3d6' : '#f2c14e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(basketCx - basketHalfW - 5, basketBottomY - rimH);
    ctx.lineTo(basketCx + basketHalfW + 5, basketBottomY - rimH);
    ctx.stroke();
  }

  // ---- CHICKEN RIDER ----
  drawChickenRider(ctx, sc, helmetLvl, s.time);

  ctx.restore(); // end chassis
  ctx.restore(); // end scooter
}

function drawWheel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  susLvl: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);

  // Tire
  ctx.fillStyle = '#242628';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Whitewall rim
  ctx.fillStyle = susLvl >= 2 ? '#f4e8c4' : '#e5e0d4';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  ctx.fill();

  // Hub & spokes
  ctx.strokeStyle = '#474a4d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.56, 0);
  ctx.lineTo(r * 0.56, 0);
  ctx.moveTo(0, -r * 0.56);
  ctx.lineTo(0, r * 0.56);
  ctx.stroke();

  ctx.fillStyle = '#d9483b';
  ctx.beginPath();
  ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawChickenRider(
  ctx: CanvasRenderingContext2D,
  sc: RenderState['scooter'],
  helmetLvl: number,
  time: number
): void {
  ctx.save();
  ctx.translate(5, -42);
  const leanAngle = sc.leanInput * 0.24;
  ctx.rotate(leanAngle);

  // Tail feathers flapping back
  const tailBob = Math.sin(time * 12) * 3;
  ctx.fillStyle = '#9c5a2c';
  ctx.strokeStyle = '#2d1e12';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-12, -16);
  ctx.quadraticCurveTo(-28, -32 + tailBob, -24, -12 + tailBob);
  ctx.quadraticCurveTo(-30, -8, -12, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Plump body
  ctx.fillStyle = '#e7c697';
  ctx.beginPath();
  ctx.ellipse(0, -15, 16, 19, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Warm brown chest feather tuft
  ctx.fillStyle = '#bd7b42';
  ctx.beginPath();
  ctx.arc(-5, -18, 9, 0.2, Math.PI * 1.4);
  ctx.fill();

  // Head
  const headY = -36 + Math.sin(sc.headBob) * 2;
  ctx.save();
  ctx.translate(4, headY);

  // Red wattle
  ctx.fillStyle = '#d9382b';
  ctx.beginPath();
  ctx.ellipse(12, 6, 3.2, 5.2, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Red comb
  ctx.beginPath();
  ctx.arc(-2, -11, 5, Math.PI * 0.7, Math.PI * 2.1);
  ctx.arc(4, -13, 5.5, Math.PI * 0.8, Math.PI * 2.2);
  ctx.arc(9, -10, 4, Math.PI * 0.8, Math.PI * 2.1);
  ctx.fill();
  ctx.stroke();

  // Head sphere
  ctx.fillStyle = '#d99e63';
  ctx.beginPath();
  ctx.arc(2, 0, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Golden beak (opens when honking/catching!)
  ctx.fillStyle = '#f2b724';
  ctx.beginPath();
  if (sc.honkFlash > 0 || sc.wingTimer > 0) {
    ctx.moveTo(11, -3);
    ctx.lineTo(22, -4);
    ctx.lineTo(13, 1);
    ctx.lineTo(21, 5);
    ctx.lineTo(11, 4);
  } else {
    ctx.moveTo(11, -3);
    ctx.lineTo(22, 1);
    ctx.lineTo(11, 5);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Eye (expressive wide/blink!)
  const isBlinking = sc.blinkTimer > 0;
  if (isBlinking) {
    ctx.strokeStyle = '#1f1a15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(5, -2);
    ctx.lineTo(10, -2);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(7, -2.5, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1c1814';
    const pupilOffset = sc.wingTimer > 0 ? -1.5 : 1.1;
    ctx.beginPath();
    ctx.arc(7 + pupilOffset, -2.5, sc.hurtTimer > 0 ? 1.2 : 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Headgear: Dhaka Topi (default) OR gleaming Chicken Helmet (upgrades 1..3!)
  if (helmetLvl === 0) {
    ctx.fillStyle = '#a8292b';
    ctx.beginPath();
    ctx.moveTo(-8, -7);
    ctx.lineTo(-6, -16);
    ctx.lineTo(8, -14);
    ctx.lineTo(8, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f2c14e';
    ctx.fillRect(-5, -11, 11, 2.5);
  } else {
    const hColor = helmetLvl === 3 ? '#f4b924' : helmetLvl === 2 ? '#d9483b' : '#2e6da4';
    ctx.fillStyle = hColor;
    ctx.beginPath();
    ctx.arc(1, -2, 13.2, Math.PI * 0.95, Math.PI * 2.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // White racing stripe & visor
    ctx.fillStyle = '#fcfaf2';
    ctx.fillRect(-3, -15, 7, 5);
    ctx.fillStyle = 'rgba(215, 240, 255, 0.72)';
    ctx.beginPath();
    ctx.roundRect(7, -7, 8, 7, 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore(); // head

  // Wing! (Resting on handlebars OR swooping dramatically backwards to catch eggs!)
  if (sc.wingTimer > 0) {
    const p = 1 - sc.wingTimer / sc.wingDuration; // 0..1
    const sweepAngle = Math.sin(p * Math.PI) * 2.2;
    ctx.save();
    ctx.translate(-4, -22);
    ctx.rotate(-0.4 - sweepAngle);

    // Motion arc swoosh
    ctx.strokeStyle = `rgba(255, 244, 210, ${Math.sin(p * Math.PI) * 0.75})`;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 52, -0.3, 0.55);
    ctx.stroke();

    // Outstretched feathered wing!
    ctx.fillStyle = '#f5dfb8';
    ctx.strokeStyle = '#332215';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-24, -18, -56, -4);
    ctx.quadraticCurveTo(-40, 12, -20, 10);
    ctx.quadraticCurveTo(-8, 12, 0, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Feather tips
    ctx.strokeStyle = '#9c6230';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-24, -4);
    ctx.lineTo(-42, 0);
    ctx.moveTo(-20, 2);
    ctx.lineTo(-36, 6);
    ctx.stroke();

    ctx.restore();
  } else {
    // Wing reaching forward holding handlebar
    ctx.fillStyle = '#d49a60';
    ctx.strokeStyle = '#332215';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(12, -19, 13, 6.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawEggSprite(ctx: CanvasRenderingContext2D, egg: EggEntity, time: number): void {
  const wobble = egg.hatchProgress > 0 ? Math.sin(time * 42) * egg.hatchProgress * 0.28 : 0;
  ctx.save();
  ctx.rotate(wobble);

  // Subtle glow ring if egg is about to hatch!
  if (egg.hatchProgress > 0.15) {
    ctx.strokeStyle = `rgba(255, 210, 68, ${egg.hatchProgress * 0.85})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, -1, 13, 16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = egg.flashTimer > 0 ? '#ffe7d1' : egg.color;
  ctx.strokeStyle = '#3f2e1f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 9.2, 12.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Specular highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.beginPath();
  ctx.ellipse(-3, -4.5, 2.6, 4.4, 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Cracks from low HP or hatching wiggle!
  const damage = 1 - egg.hp / egg.maxHp;
  if (damage > 0.28 || egg.hatchProgress > 0.25) {
    ctx.strokeStyle = '#47301c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-4, -3);
    ctx.lineTo(0, 1);
    ctx.lineTo(5, -2);
    if (damage > 0.55 || egg.hatchProgress > 0.55) {
      ctx.moveTo(0, 1);
      ctx.lineTo(-2, 6);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawChickSprite(
  ctx: CanvasRenderingContext2D,
  dir: number,
  hopPhase: number,
  time: number
): void {
  const hopY = -Math.abs(Math.sin(hopPhase)) * 5;
  ctx.save();
  ctx.translate(0, hopY);
  ctx.scale(dir, 1);

  // Cute fluffy yellow body!
  ctx.fillStyle = '#ffe04d';
  ctx.strokeStyle = '#4a3514';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Tiny tuft
  ctx.beginPath();
  ctx.moveTo(-2, -10);
  ctx.lineTo(0, -15);
  ctx.lineTo(3, -10);
  ctx.fill();

  // Tiny flapping side wing
  const flap = Math.sin(time * 18) * 0.4;
  ctx.save();
  ctx.translate(-3, 0);
  ctx.rotate(flap);
  ctx.fillStyle = '#f5c72e';
  ctx.beginPath();
  ctx.ellipse(0, 1, 5.5, 3.2, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Beak & bright eye
  ctx.fillStyle = '#f0821d';
  ctx.beginPath();
  ctx.moveTo(9, -2);
  ctx.lineTo(15, 0.5);
  ctx.lineTo(9, 3);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#1f1810';
  ctx.beginPath();
  ctx.arc(5, -3, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawAirborneEggOrChick(
  ctx: CanvasRenderingContext2D,
  egg: EggEntity,
  time: number
): void {
  ctx.save();
  ctx.translate(egg.wx, egg.wy);

  // Urgent halo so player spots airborne egg immediately to catch with wing!
  const pulse = 0.5 + Math.sin(time * 20) * 0.35;
  ctx.strokeStyle = `rgba(255, 224, 92, ${pulse})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.stroke();

  ctx.rotate(egg.angle);
  if (egg.state === 'hatched_air') {
    drawChickSprite(ctx, egg.chickDir, time * 14, time);
  } else {
    drawEggSprite(ctx, egg, time);
  }
  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  for (const p of particles) {
    const t = p.life / p.maxLife;
    const alpha = Math.max(0, 1 - t);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    if (p.kind === 'feather') {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#6e4e2e';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 1.5, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'shell') {
      ctx.fillStyle = '#f8f2e4';
      ctx.strokeStyle = '#5a442d';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-p.size, p.size * 0.4);
      ctx.lineTo(0, -p.size);
      ctx.lineTo(p.size, p.size * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'confetti') {
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size * 0.8, -p.size * 0.5, p.size * 1.6, p.size);
    } else if (p.kind === 'note' && p.text) {
      ctx.fillStyle = p.color;
      ctx.font = '800 15px "Noto Sans Devanagari", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.text, 0, 0);
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (p.kind === 'dust' ? 1 + t * 0.8 : 1), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawCallouts(ctx: CanvasRenderingContext2D, callouts: FloatingCallout[]): void {
  for (const c of callouts) {
    const t = c.life / c.maxLife;
    const alpha = t < 0.15 ? t / 0.15 : Math.max(0, 1 - (t - 0.15) / 0.85);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(c.x, c.y);
    const pop = t < 0.16 ? 0.75 + (t / 0.16) * 0.35 : 1.0;
    ctx.scale(c.scale * pop, c.scale * pop);
    ctx.font = '800 19px "Noto Sans Devanagari", "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(28, 22, 18, 0.85)';
    ctx.strokeText(c.text, 0, 0);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, 0, 0);
    ctx.restore();
  }
}
