import { SoundEngine } from './audio';
import { fmtNum, getLevelConfig } from './data';
import { buildWorldLayout, getBridgeAt, getGroundHeight, getGroundSlopeAngle, WorldLayout } from './levels';
import { renderScene } from './renderer';
import {
  BrokenOmelette,
  EggEntity,
  FailReason,
  FloatingCallout,
  GameState,
  HornWave,
  HudSnapshot,
  InputState,
  Language,
  LevelConfig,
  Particle,
  RoundSummary,
  UpgradeLevels,
  WeatherType,
} from './types';

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onRoundComplete: (summary: RoundSummary) => void;
  onGameOver: (reason: FailReason, eggsBroken: number, timeUsed: number) => void;
}

const EGG_COLORS = ['#f9efe0', '#f3e1c6', '#e8c59e', '#fcf7ec', '#edd0ab'];

export class ChickenDeliveryEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sound: SoundEngine;
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastTs = 0;
  private time = 0;
  private hudTimer = 0;

  private state: GameState = 'TITLE_MENU';
  private lang: Language = 'ne';
  private upgrades: UpgradeLevels = { suspension: 0, basket: 0, helmet: 0, horn: 0 };
  private level: LevelConfig = getLevelConfig(1);
  private world: WorldLayout;

  private input: InputState = {
    gas: false,
    brake: false,
    leanBack: false,
    leanForward: false,
    tiltAxis: 0,
    touchGas: false,
    touchBrake: false,
  };

  private scooter = {
    x: 240,
    y: -15,
    vx: 0,
    vy: 0,
    angle: 0,
    angVel: 0,
    wheelRot: 0,
    susOffset: 0,
    susVel: 0,
    grounded: true,
    wingTimer: 0,
    wingDuration: 0.36,
    wingCooldown: 0,
    hornCooldown: 0,
    hornMaxCooldown: 2.5,
    honkFlash: 0,
    headBob: 0,
    blinkTimer: 0,
    nextBlink: 2.8,
    caughtSmileTimer: 0,
    hurtTimer: 0,
    prevVy: 0,
    prevVx: 0,
  };

  private camX = 240;
  private camY = 0;
  private shakeMag = 0;
  private shakeX = 0;
  private shakeY = 0;

  private eggs: EggEntity[] = [];
  private loadedCount = 0;
  private omelettes: BrokenOmelette[] = [];
  private particles: Particle[] = [];
  private callouts: FloatingCallout[] = [];
  private hornWaves: HornWave[] = [];

  private timeRemaining = 48;
  private catches = 0;
  private dogsScared = 0;
  private eggsBroken = 0;
  private comboFlash = 0;
  private hitstopTimer = 0;
  private exhaustTimer = 0;
  private nearFinishMemeShown = false;
  private wheelieMemeCooldown = 0;

  // Dynamic Himalayan weather state
  private weather: WeatherType = 'clear';
  private mistLevel = 0;
  private targetMist = 0;
  private windStrength = 0; // -1 headwind .. +1 tailwind
  private targetWind = 0;
  private weatherTimer = 9;
  private weatherMemeCooldown = 0;

  constructor(
    canvas: HTMLCanvasElement,
    sound: SoundEngine,
    callbacks: EngineCallbacks
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.sound = sound;
    this.callbacks = callbacks;
    this.world = buildWorldLayout(this.level);
    this.resetWorldEntities(this.level);
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();
    const tick = (ts: number) => {
      const rawDt = (ts - this.lastTs) / 1000;
      this.lastTs = ts;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      this.update(dt);
      this.draw();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.sound.stopEngine();
  }

  public setState(nextState: GameState): void {
    this.state = nextState;
    if (nextState === 'PLAYING') {
      this.sound.startEngine();
      this.sound.startMusic(0.95);
    } else if (nextState === 'GAME_OVER') {
      this.sound.playDeadpanSilenceCue();
    } else if (nextState === 'PAUSED') {
      this.sound.stopEngine();
      this.sound.setMusicDuck(0.3);
    } else if (nextState === 'ROUND_SUMMARY') {
      this.sound.stopEngine();
      this.sound.setMusicDuck(0.6);
    } else {
      this.sound.stopEngine();
      this.sound.setMusicDuck(0.5);
    }
  }

  public setConfig(lang: Language, upgrades: UpgradeLevels): void {
    this.lang = lang;
    this.upgrades = { ...upgrades };
    this.scooter.hornMaxCooldown =
      upgrades.horn === 3 ? 1.25 : upgrades.horn === 2 ? 2.0 : upgrades.horn === 1 ? 3.0 : 2.2;
  }

  public setInput(partial: Partial<InputState>): void {
    this.input = { ...this.input, ...partial };
  }

  public prepareLevel(levelNum: number, autoLoadAll = false): LevelConfig {
    this.level = getLevelConfig(levelNum);
    this.world = buildWorldLayout(this.level);
    this.resetWorldEntities(this.level);
    if (autoLoadAll) {
      while (this.loadedCount < this.level.eggCount) {
        this.loadNextEgg(false);
      }
    }
    this.pushHud();
    return this.level;
  }

  private resetWorldEntities(level: LevelConfig): void {
    const startY = getGroundHeight(this.world, this.world.startX);
    this.scooter.x = this.world.startX;
    this.scooter.y = startY - 15;
    this.scooter.vx = 0;
    this.scooter.vy = 0;
    this.scooter.angle = 0;
    this.scooter.angVel = 0;
    this.scooter.wheelRot = 0;
    this.scooter.susOffset = 0;
    this.scooter.susVel = 0;
    this.scooter.grounded = true;
    this.scooter.wingTimer = 0;
    this.scooter.wingCooldown = 0;
    this.scooter.hornCooldown = 0;
    this.scooter.honkFlash = 0;
    this.scooter.hurtTimer = 0;
    this.scooter.prevVx = 0;
    this.scooter.prevVy = 0;

    this.camX = this.scooter.x + 120;
    this.camY = this.scooter.y - 35;
    this.shakeMag = 0;

    this.eggs = [];
    this.loadedCount = 0;
    this.omelettes = [];
    this.particles = [];
    this.callouts = [];
    this.hornWaves = [];

    this.timeRemaining = level.timeLimit;
    this.catches = 0;
    this.dogsScared = 0;
    this.eggsBroken = 0;
    this.comboFlash = 0;
    this.hitstopTimer = 0;
    this.nearFinishMemeShown = false;
    this.wheelieMemeCooldown = 0;

    // Seed initial weather matching the stage mood
    if (level.skyTheme === 'breeze') {
      this.weather = 'gust';
      this.targetMist = 0.12;
      this.targetWind = 0.55;
      this.windStrength = 0.25;
      this.mistLevel = 0.08;
    } else if (level.skyTheme === 'morning' || level.skyTheme === 'twilight') {
      this.weather = 'mist';
      this.targetMist = 0.55;
      this.targetWind = -0.18;
      this.mistLevel = 0.28;
      this.windStrength = 0;
    } else {
      this.weather = 'clear';
      this.targetMist = 0;
      this.targetWind = 0.12;
      this.mistLevel = 0;
      this.windStrength = 0;
    }
    this.weatherTimer = 9 + Math.random() * 5;
    this.weatherMemeCooldown = 14;
  }

  public getLoadedCount(): number {
    return this.loadedCount;
  }

  public loadNextEgg(withAudio = true): number {
    if (this.loadedCount >= this.level.eggCount) return this.loadedCount;
    const idx = this.loadedCount;
    this.loadedCount++;

    const basketMaxHp = 100 + this.upgrades.basket * 45;
    const willHatch =
      (idx === this.level.eggCount - 1 && Math.random() < this.level.hatchChance) ||
      (idx > 0 && idx < this.level.eggCount - 1 && Math.random() < this.level.hatchChance * 0.25);
    const spreadX = (idx - (this.level.eggCount - 1) * 0.5) * 9.5;

    const egg: EggEntity = {
      id: idx + 1,
      state: 'basket',
      bx: Math.max(-18, Math.min(18, spreadX + (Math.random() - 0.5) * 4)),
      by: -32 - Math.random() * 8,
      bvx: 0,
      bvy: 120,
      wx: 0,
      wy: 0,
      wvx: 0,
      wvy: 0,
      angle: (Math.random() - 0.5) * 0.35,
      angVel: 0,
      hp: basketMaxHp,
      maxHp: basketMaxHp,
      color: EGG_COLORS[idx % EGG_COLORS.length],
      willHatch,
      hatchTimer: 10 + Math.random() * Math.max(8, this.level.timeLimit * 0.35),
      hatchProgress: 0,
      chickHopTimer: 0.9 + Math.random() * 0.8,
      chickDir: Math.random() > 0.5 ? 1 : -1,
      chickPhase: 0,
      caughtCount: 0,
      flashTimer: 0,
    };
    this.eggs.push(egg);

    // Subtle suspension dip when each egg plops into the basket
    this.scooter.susVel += 55;

    const basketPos = this.getBasketWorldPos();
    for (let i = 0; i < 4; i++) {
      this.particles.push({
        x: basketPos.x + (Math.random() - 0.5) * 26,
        y: basketPos.y - 10,
        vx: (Math.random() - 0.5) * 55,
        vy: -40 - Math.random() * 40,
        life: 0,
        maxLife: 0.45,
        size: 3.5,
        color: '#f0cd67',
        kind: 'confetti',
        angle: Math.random() * Math.PI,
        angVel: 4,
      });
    }

    if (withAudio) {
      this.sound.playEggPlop();
      if (this.loadedCount === this.level.eggCount) {
        this.sound.playCluck(1.18);
      } else {
        this.sound.playCluck(0.92 + Math.random() * 0.18);
      }
    }
    this.pushHud();
    return this.loadedCount;
  }

  public beginRide(): boolean {
    if (this.loadedCount === 0) {
      this.loadNextEgg(false);
    }
    this.setState('PLAYING');
    this.sound.playMemeStart();
    this.sound.playNepaliVoice('start', { delayMs: 260, cooldownMs: 800 });
    this.pushHud();
    return true;
  }

  public triggerWingCatch(): boolean {
    if (this.state !== 'PLAYING') return false;
    if (this.scooter.wingCooldown > 0) return false;

    this.scooter.wingTimer = this.scooter.wingDuration;
    this.scooter.wingCooldown = 0.42;
    this.sound.playWingSwoosh();

    // Immediate generous check for airborne eggs/chicks in wing arc!
    const caughtAny = this.checkWingCatchArc();
    if (caughtAny) {
      this.scooter.caughtSmileTimer = 0.9;
    }
    return caughtAny;
  }

  public triggerHorn(): boolean {
    if (this.state !== 'PLAYING') return false;
    if (this.scooter.hornCooldown > 0) return false;

    const hornLvl = this.upgrades.horn;
    this.scooter.hornCooldown = this.scooter.hornMaxCooldown;
    this.scooter.honkFlash = 0.35;

    if (hornLvl === 0) {
      // Hilarious rubber chicken squeak if horn not upgraded yet!
      this.sound.playMemeRubberChicken();
      return false;
    }

    this.sound.playHorn();
    this.sound.playNepaliVoice('horn', { cooldownMs: 4200, delayMs: 220 });
    const range = 270 + hornLvl * 115;
    this.hornWaves.push({
      x: this.scooter.x + 42,
      y: this.scooter.y - 56,
      radius: 16,
      maxRadius: range,
      life: 0,
      maxLife: 0.48,
    });

    // Scare sleeping dogs ahead!
    let scaredCount = 0;
    for (const dog of this.world.dogs) {
      if (dog.state !== 'sleeping') continue;
      const dist = dog.x - this.scooter.x;
      if (dist > -30 && dist < range) {
        dog.state = 'running';
        dog.runDir = 1;
        dog.vy = -210;
        dog.hitCooldown = 1.2;
        scaredCount++;
        this.dogsScared++;
        this.sound.playDogBark(true);
        this.addCallout(
          dog.x,
          getGroundHeight(this.world, dog.x) - 58,
          this.lang === 'ne' ? '+रु १०' : '+Rs.10',
          '#a7f3a0',
          0.95
        );
      }
    }
    if (scaredCount > 0) {
      this.pushHud();
    }
    return scaredCount > 0;
  }

  public getBasketWorldPos(): { x: number; y: number } {
    const sc = this.scooter;
    const lx = -33;
    const ly = -44 + sc.susOffset;
    const cos = Math.cos(sc.angle);
    const sin = Math.sin(sc.angle);
    return {
      x: sc.x + lx * cos - ly * sin,
      y: sc.y + lx * sin + ly * cos,
    };
  }

  private addCallout(x: number, y: number, text: string, color: string, scale = 1): void {
    this.callouts.push({
      x,
      y,
      vy: -48,
      text,
      color,
      life: 0,
      maxLife: 1.05,
      scale,
    });
  }

  private checkWingCatchArc(): boolean {
    let caught = false;
    const cos = Math.cos(this.scooter.angle);
    const sin = Math.sin(this.scooter.angle);
    // Wing scoop center sweeps above & behind scooter basket
    const lx = -32;
    const ly = -68 + this.scooter.susOffset;
    const cx = this.scooter.x + lx * cos - ly * sin;
    const cy = this.scooter.y + lx * sin + ly * cos;
    const catchRadius = 96;

    for (const egg of this.eggs) {
      if (egg.state !== 'air' && egg.state !== 'hatched_air') continue;
      const dist = Math.hypot(egg.wx - cx, egg.wy - cy);
      if (dist <= catchRadius) {
        egg.state = egg.state === 'hatched_air' ? 'hatched_basket' : 'basket';
        egg.bx = (Math.random() - 0.5) * 14;
        egg.by = -14;
        egg.bvx = 0;
        egg.bvy = 18;
        egg.angle = 0;
        egg.angVel = 0;
        egg.caughtCount++;
        this.catches++;
        this.comboFlash = 0.6;
        caught = true;

        this.sound.playCatch();
        this.sound.playNepaliVoice('catch', { force: true, delayMs: 80 });
        this.addCallout(
          egg.wx,
          egg.wy - 26,
          this.lang === 'ne' ? '+रु १५' : '+Rs.15',
          '#ffe052',
          1.02
        );
        for (let i = 0; i < 8; i++) {
          this.particles.push({
            x: egg.wx,
            y: egg.wy,
            vx: (Math.random() - 0.5) * 130,
            vy: -40 - Math.random() * 90,
            life: 0,
            maxLife: 0.65,
            size: 5,
            color: i % 2 === 0 ? '#f5dfb8' : '#e29e5f',
            kind: 'feather',
            angle: Math.random() * Math.PI * 2,
            angVel: (Math.random() - 0.5) * 6,
          });
        }
      }
    }
    return caught;
  }

  private update(dt: number): void {
    this.time += dt;

    // Gentle blinking animation for chicken
    if (this.scooter.blinkTimer > 0) {
      this.scooter.blinkTimer -= dt;
    } else {
      this.scooter.nextBlink -= dt;
      if (this.scooter.nextBlink <= 0) {
        this.scooter.blinkTimer = 0.14;
        this.scooter.nextBlink = 2.4 + Math.random() * 2.8;
      }
    }

    // Idle world preview when on title or loading screen
    if (this.state === 'TITLE_MENU' || this.state === 'LOADING_EGGS') {
      this.updateAmbientEffects(dt);
      if (this.state === 'LOADING_EGGS') {
        this.updateSuspensionIdle(dt);
        this.updateBasketEggsIdle(dt);
        this.camX += (this.scooter.x + 85 - this.camX) * Math.min(1, dt * 6);
        this.camY += (this.scooter.y - 36 - this.camY) * Math.min(1, dt * 6);
      } else {
        // Gentle scenic pan across Himalayan village
        this.camX = this.world.startX + 180 + Math.sin(this.time * 0.14) * 140;
        this.camY = -42;
      }
      return;
    }

    if (this.state === 'PAUSED' || this.state === 'GAME_OVER') {
      return;
    }

    if (this.state === 'ROUND_SUMMARY') {
      this.updateAmbientEffects(dt);
      this.scooter.vx *= Math.max(0, 1 - dt * 5);
      this.scooter.x += this.scooter.vx * dt;
      this.scooter.y = getGroundHeight(this.world, this.scooter.x) - 15;
      this.scooter.wheelRot += this.scooter.vx * dt / 15;
      this.updateBasketEggsIdle(dt);
      return;
    }

    // Brief comedy hitstop on big egg crack / dog bounce
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCameraShake(dt);
      return;
    }

    // ---- ACTIVE PLAY UPDATE ----
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    if (this.timeRemaining <= 0) {
      this.triggerGameOver('time');
      return;
    }

    this.updateWeather(dt);
    this.updateScooterPhysics(dt);
    this.updateBridges(dt);
    this.updatePotholes();
    this.updateDogs(dt);
    this.updateEggsPhysics(dt);
    this.updateAmbientEffects(dt);
    this.updateCamera(dt);

    // Sound engine pitch follows speed
    this.sound.updateEngine(Math.abs(this.scooter.vx) / 300, this.input.gas || this.input.touchGas);

    // Check wing sweep active catch window
    if (this.scooter.wingTimer > 0) {
      this.checkWingCatchArc();
    }

    // Meme sound cues for dramatic wheelie stunts & nearing the customer house!
    if (this.wheelieMemeCooldown > 0) this.wheelieMemeCooldown -= dt;
    if (this.wheelieMemeCooldown <= 0 && !this.scooter.grounded && this.scooter.vx > 240 && Math.abs(this.scooter.angle) > 0.34) {
      this.wheelieMemeCooldown = 7.5;
      this.sound.playMemeWheelie();
    }
    if (!this.nearFinishMemeShown && this.scooter.x > this.world.finishX - 620) {
      this.nearFinishMemeShown = true;
      this.sound.playMemeNearFinish();
    }

    // Check win condition (reach customer home with >=1 egg/chick still alive!)
    if (this.scooter.x >= this.world.finishX) {
      const aliveCount = this.eggs.filter(
        (e) => e.state === 'basket' || e.state === 'hatched_basket' || e.state === 'air' || e.state === 'hatched_air'
      ).length;
      if (aliveCount > 0) {
        this.completeRound();
      } else {
        this.triggerGameOver('eggs');
      }
      return;
    }

    // Check fail if all eggs broken
    const anyAlive = this.eggs.some(
      (e) => e.state === 'basket' || e.state === 'hatched_basket' || e.state === 'air' || e.state === 'hatched_air'
    );
    if (this.eggs.length > 0 && !anyAlive) {
      this.triggerGameOver('eggs');
      return;
    }

    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.08;
      this.pushHud();
    }
  }

  private updateSuspensionIdle(dt: number): void {
    const k = 150;
    const damp = 14;
    const force = -k * this.scooter.susOffset - damp * this.scooter.susVel;
    this.scooter.susVel += force * dt;
    this.scooter.susOffset += this.scooter.susVel * dt;
    this.scooter.susOffset = Math.max(-10, Math.min(10, this.scooter.susOffset));
  }

  private updateWeather(dt: number): void {
    this.weatherTimer -= dt;
    if (this.weatherMemeCooldown > 0) this.weatherMemeCooldown -= dt;

    if (this.weatherTimer <= 0) {
      const options: WeatherType[] = ['clear', 'mist', 'gust', 'mist_gust'];
      const nextChoices = options.filter((w) => w !== this.weather);
      const next = nextChoices[Math.floor(Math.random() * nextChoices.length)];
      this.weather = next;
      this.weatherTimer = 10 + Math.random() * 6;

      if (next === 'clear') {
        this.targetMist = 0;
        this.targetWind = (Math.random() - 0.5) * 0.22;
      } else if (next === 'mist') {
        this.targetMist = 0.58 + Math.random() * 0.3;
        this.targetWind = (Math.random() - 0.5) * 0.26;
      } else if (next === 'gust') {
        this.targetMist = 0.08 + Math.random() * 0.14;
        const dir = Math.random() > 0.45 ? 1 : -1;
        this.targetWind = dir * (0.58 + Math.random() * 0.34);
        this.sound.playWindGustCue();
        if (this.weatherMemeCooldown <= 0) {
          this.weatherMemeCooldown = 18;
          this.sound.playNepaliVoice('weather_gust', { cooldownMs: 5000, delayMs: 180 });
        }
      } else {
        this.targetMist = 0.52 + Math.random() * 0.3;
        const dir = Math.random() > 0.5 ? 1 : -1;
        this.targetWind = dir * (0.52 + Math.random() * 0.36);
        this.sound.playWindGustCue();
      }
    }

    // Subtle organic breathing modulation on active wind gusts
    const gustPulse =
      this.weather === 'gust' || this.weather === 'mist_gust'
        ? Math.sin(this.time * 1.45) * 0.18 + Math.sin(this.time * 0.65) * 0.12
        : Math.sin(this.time * 0.7) * 0.05;
    const effectiveTargetWind = Math.max(-1, Math.min(1, this.targetWind + gustPulse));

    this.mistLevel += (this.targetMist - this.mistLevel) * Math.min(1, dt * 0.65);
    this.windStrength += (effectiveTargetWind - this.windStrength) * Math.min(1, dt * 1.15);
  }

  private updateBasketEggsIdle(dt: number): void {
    for (const egg of this.eggs) {
      if (egg.state !== 'basket' && egg.state !== 'hatched_basket') continue;
      egg.bvy += 420 * dt;
      egg.by += egg.bvy * dt;
      if (egg.by > 0) {
        egg.by = 0;
        egg.bvy *= -0.32;
        if (Math.abs(egg.bvy) < 12) egg.bvy = 0;
      }
      egg.angle *= Math.max(0, 1 - dt * 5);
    }
  }

  private updateScooterPhysics(dt: number): void {
    const sc = this.scooter;
    const gas = this.input.gas || this.input.touchGas;
    const brake = this.input.brake || this.input.touchBrake;
    const leanInput = Math.max(
      -1,
      Math.min(
        1,
        (this.input.leanForward ? 1 : 0) - (this.input.leanBack ? 1 : 0) + this.input.tiltAxis
      )
    );

    const helmetLvl = this.upgrades.helmet;
    const susLvl = this.upgrades.suspension;

    // Acceleration & braking
    const accelPower = 365;
    const brakePower = 410;
    const maxSpeed = 355 + susLvl * 18;
    const maxReverse = -75;

    sc.prevVx = sc.vx;
    sc.prevVy = sc.vy;

    if (sc.grounded) {
      const slope = getGroundSlopeAngle(this.world, sc.x);
      // Gravity along hill slope
      sc.vx += Math.sin(slope) * 285 * dt;

      if (gas) {
        sc.vx += accelPower * dt;
      } else if (brake) {
        if (sc.vx > 18) {
          sc.vx -= brakePower * dt;
        } else {
          sc.vx -= 140 * dt;
        }
      } else {
        // Rolling friction (slightly slipperier on cool damp misty tarmac!)
        const dampFriction = 1.45 - this.mistLevel * 0.35;
        sc.vx *= Math.max(0, 1 - dt * dampFriction);
      }
      // Gentle mountain wind push / tailwind boost
      sc.vx += this.windStrength * 44 * dt;
    } else {
      sc.vx *= Math.max(0, 1 - dt * 0.25);
      // Stronger cross-gust effect while airborne over crests
      sc.vx += this.windStrength * 78 * dt;
    }

    sc.vx = Math.max(maxReverse, Math.min(maxSpeed, sc.vx));
    sc.x += sc.vx * dt;

    // Prevent backing off left edge of tea shop
    if (sc.x < this.world.startX - 40) {
      sc.x = this.world.startX - 40;
      sc.vx = Math.max(0, sc.vx);
    }

    // Ground height under rear & front wheels
    const rearGround = getGroundHeight(this.world, sc.x - 36);
    const frontGround = getGroundHeight(this.world, sc.x + 36);
    const targetGroundY = (rearGround + frontGround) * 0.5 - 15;
    const targetSlope = Math.atan2(frontGround - rearGround, 72);

    // Vertical physics (gravity + launching over steep crests!)
    sc.vy += 980 * dt;
    sc.y += sc.vy * dt;

    if (sc.y >= targetGroundY) {
      const impactVy = sc.vy;
      if (!sc.grounded && impactVy > 135) {
        const susAbsorb = 1 - susLvl * 0.21;
        sc.susVel += impactVy * 0.55 * susAbsorb;
        this.sound.playBump(Math.min(1.4, impactVy / 240));
        this.shakeMag = Math.max(this.shakeMag, Math.min(9, impactVy * 0.022 * susAbsorb));
        this.spawnDust(sc.x - 32, sc.y + 14, 5);
        this.spawnDust(sc.x + 32, sc.y + 14, 4);
      }
      sc.y = targetGroundY;
      // Preserve gentle crest jump velocity
      sc.vy = Math.min(0, Math.sin(targetSlope) * sc.vx * 0.55);
      sc.grounded = true;
    } else {
      sc.grounded = false;
    }

    // Angular pitch physics (wheelies, nose dips & lean balance!)
    const stability = 1 + helmetLvl * 0.25;
    const leanTorque = leanInput * (sc.grounded ? 4.4 : 5.4);
    const gasWheelieTorque = gas ? -1.45 : 0;
    const brakeDiveTorque = brake && sc.vx > 25 ? 1.8 : 0;

    if (sc.grounded) {
      const restore = (targetSlope - sc.angle) * (12.5 * stability);
      sc.angVel += (restore + leanTorque + gasWheelieTorque + brakeDiveTorque + this.windStrength * 0.28) * dt;
      sc.angVel *= Math.max(0, 1 - dt * (6.2 + helmetLvl * 0.8));
    } else {
      sc.angVel += (leanTorque * 0.85 + gasWheelieTorque * 0.6 + this.windStrength * 0.48) * dt;
      sc.angVel *= Math.max(0, 1 - dt * 1.4);
    }

    sc.angle += sc.angVel * dt;

    // Gentle helmet crash protection limit
    const maxFlipRad = ((104 + helmetLvl * 14) * Math.PI) / 180;
    if (Math.abs(sc.angle) > maxFlipRad) {
      // Helmet saves first extreme tilt with metallic CLANG meme sound!
      if (helmetLvl >= 1 && Math.abs(sc.angle) < maxFlipRad + 0.18) {
        sc.angle = Math.sign(sc.angle) * (maxFlipRad - 0.15);
        sc.angVel = -Math.sign(sc.angle) * 2.4;
        this.sound.playMemeHelmetSave();
      } else {
        this.triggerGameOver('crash');
        return;
      }
    }

    // Firm grounded suspension spring-damper simulation
    const susK = 165 + susLvl * 28;
    const susDamp = 12 + susLvl * 4.5;
    const roadShock = (sc.vy - sc.prevVy) * (0.045 - susLvl * 0.01);
    const susForce = -susK * sc.susOffset - susDamp * sc.susVel;
    sc.susVel += susForce * dt + roadShock;
    sc.susOffset += sc.susVel * dt;
    sc.susOffset = Math.max(-13, Math.min(13, sc.susOffset));

    // Wheel spin, head bob, timers
    sc.wheelRot += (sc.vx * dt) / 15;
    sc.headBob += dt * (4 + Math.abs(sc.vx) * 0.03);
    if (sc.wingTimer > 0) sc.wingTimer = Math.max(0, sc.wingTimer - dt);
    if (sc.wingCooldown > 0) sc.wingCooldown = Math.max(0, sc.wingCooldown - dt);
    if (sc.hornCooldown > 0) sc.hornCooldown = Math.max(0, sc.hornCooldown - dt);
    if (sc.honkFlash > 0) sc.honkFlash = Math.max(0, sc.honkFlash - dt);
    if (sc.caughtSmileTimer > 0) sc.caughtSmileTimer = Math.max(0, sc.caughtSmileTimer - dt);
    if (sc.hurtTimer > 0) sc.hurtTimer = Math.max(0, sc.hurtTimer - dt);
    if (this.comboFlash > 0) this.comboFlash = Math.max(0, this.comboFlash - dt);

    // Exhaust putt puffs
    this.exhaustTimer -= dt;
    if (this.exhaustTimer <= 0) {
      this.exhaustTimer = gas ? 0.09 : 0.22;
      const cos = Math.cos(sc.angle);
      const sin = Math.sin(sc.angle);
      const ex = sc.x - 53 * cos - (-10 + sc.susOffset) * sin;
      const ey = sc.y - 53 * sin + (-10 + sc.susOffset) * cos;
      this.particles.push({
        x: ex,
        y: ey,
        vx: -40 - sc.vx * 0.1 + (Math.random() - 0.5) * 16,
        vy: -12 - Math.random() * 18,
        life: 0,
        maxLife: 0.45,
        size: gas ? 5 : 3.5,
        color: 'rgba(240, 236, 224, 0.72)',
        kind: 'dust',
        angle: 0,
        angVel: 0,
      });
    }
  }

  private updateBridges(dt: number): void {
    const sc = this.scooter;
    const bridge = getBridgeAt(this.world, sc.x);

    for (const b of this.world.bridges) {
      let targetSag = 0;
      if (b === bridge && sc.grounded) {
        const u = (sc.x - b.x) / b.width;
        const speedFactor = 1 + Math.abs(sc.vx) / 280;
        targetSag = 18 * Math.sin(u * Math.PI) * speedFactor;
        // Funny rickety bridge wobble impulse!
        b.sagVel += Math.sin(this.time * 18) * 120 * dt;
      }
      const force = (targetSag - b.sag) * 42 - b.sagVel * 5.2;
      b.sagVel += force * dt;
      b.sag += b.sagVel * dt;
    }

    if (bridge && sc.grounded && Math.abs(sc.vx) > 90 && Math.random() < dt * 2.5) {
      const susAbsorb = 1 - this.upgrades.suspension * 0.2;
      sc.susVel += (Math.random() - 0.5) * 180 * susAbsorb;
    }
  }

  private updatePotholes(): void {
    const sc = this.scooter;
    if (!sc.grounded) return;
    const susAbsorb = 1 - this.upgrades.suspension * 0.22;

    for (const p of this.world.potholes) {
      if (p.hit) continue;
      if (Math.abs(sc.x - p.x) < p.width * 0.36) {
        p.hit = true;
        const speedRatio = Math.max(0.3, Math.abs(sc.vx) / 240);
        const jolt = (165 + p.depth * 14) * speedRatio * susAbsorb;

        sc.vy -= jolt * 0.55;
        sc.susVel += jolt * 0.9;
        sc.angVel += (Math.random() > 0.4 ? -1 : 1) * 1.65 * speedRatio * susAbsorb;
        this.shakeMag = Math.max(this.shakeMag, 6.5 * speedRatio * susAbsorb);
        this.sound.playBump(1.0 * speedRatio);
        if (speedRatio > 0.95) {
          const heavyPick = Math.random();
          if (heavyPick < 0.35) {
            this.sound.playMemeMetalPipe(0.15);
          } else if (heavyPick < 0.7) {
            this.sound.playMemeBruh(0.2);
          } else {
            this.sound.playMemeVineBoom(0.18);
          }
          this.sound.playNepaliVoice('pothole', { cooldownMs: 3600, delayMs: 120 });
        }
        this.spawnDust(p.x, getGroundHeight(this.world, p.x), 8);

        // Pop basket eggs slightly upward on a pothole slam!
        for (const egg of this.eggs) {
          if (egg.state === 'basket' || egg.state === 'hatched_basket') {
            egg.bvy -= jolt * (0.85 + Math.random() * 0.35);
            egg.bvx += (Math.random() - 0.5) * 95 * speedRatio * susAbsorb;
            egg.angVel += (Math.random() - 0.5) * 8;
          }
        }
      }
    }
  }

  private updateDogs(dt: number): void {
    const sc = this.scooter;
    const susAbsorb = 1 - this.upgrades.suspension * 0.18;

    for (const dog of this.world.dogs) {
      if (dog.hitCooldown > 0) dog.hitCooldown -= dt;

      if (dog.state === 'running') {
        dog.runOffset += dog.runDir * 285 * dt;
        dog.vy += 880 * dt;
        dog.yOffset += dog.vy * dt;
        if (dog.yOffset > 0) {
          dog.yOffset = 0;
          dog.vy = -120; // bouncy startled sprint!
        }
        continue;
      }

      if (dog.state === 'sleeping' && dog.hitCooldown <= 0) {
        const dx = Math.abs(sc.x - dog.x);
        if (dx < 46 && sc.grounded) {
          // Hit a sleeping dog! Hilarious bark & big bouncy pop!
          dog.state = 'running';
          dog.runDir = sc.vx >= 0 ? 1 : -1;
          dog.vy = -270;
          dog.hitCooldown = 1.5;

          // Iconic wooden BONK + cartoon dog yelp (plus occasional silly extra sting)!
          this.sound.playMemeBonk();
          if (Math.random() < 0.35) {
            this.sound.playMemeMetalPipe(0.14);
          } else if (Math.random() < 0.5) {
            this.sound.playMemeQuack();
          }
          this.sound.playDogBark(true);
          this.sound.playNepaliVoice('dog_hit', { force: true, delayMs: 90 });
          sc.vy -= 210 * susAbsorb;
          sc.angVel -= 2.9 * susAbsorb;
          sc.susVel += 240 * susAbsorb;
          sc.vx *= 0.68;
          sc.hurtTimer = 0.7;
          this.shakeMag = Math.max(this.shakeMag, 9.5);
          this.hitstopTimer = 0.045;

          // Launch eggs upward!
          for (const egg of this.eggs) {
            if (egg.state === 'basket' || egg.state === 'hatched_basket') {
              egg.bvy -= (250 + Math.random() * 110) * susAbsorb;
              egg.bvx += (-65 + Math.random() * 90) * susAbsorb;
              egg.angVel += (Math.random() - 0.5) * 14;
            }
          }
        }
      }
    }
  }

  private updateEggsPhysics(dt: number): void {
    const sc = this.scooter;
    const basketLvl = this.upgrades.basket;
    const rimH = 22 + basketLvl * 6;
    const basketHalfW = 22;
    const basketPos = this.getBasketWorldPos();

    // Instantaneous scooter acceleration for egg inertia!
    const accelX = (sc.vx - sc.prevVx) / Math.max(0.008, dt);
    const accelY = (sc.vy - sc.prevVy) / Math.max(0.008, dt);
    const cos = Math.cos(sc.angle);
    const sin = Math.sin(sc.angle);
    const cushionDamp = 0.3 + basketLvl * 0.09;

    for (const egg of this.eggs) {
      if (egg.flashTimer > 0) egg.flashTimer -= dt;

      if (egg.state === 'basket' || egg.state === 'hatched_basket') {
        // ---- Surprise mid-ride egg hatching twist! ----
        if (egg.state === 'basket' && egg.willHatch && sc.x > this.world.startX + 360) {
          egg.hatchTimer -= dt;
          if (egg.hatchTimer < 2.2 && egg.hatchTimer > 0) {
            egg.hatchProgress = 1 - egg.hatchTimer / 2.2;
          }
          if (egg.hatchTimer <= 0) {
            egg.state = 'hatched_basket';
            egg.hatchProgress = 0;
            egg.bvy -= 145;
            egg.bvx += (Math.random() - 0.5) * 70;
            // Dramatic DUN-DUN-DUUN or violin screech plot twist + chick peep!
            this.sound.playMemePlotTwistHatch();
            this.sound.playNepaliVoice('hatch', { force: true, delayMs: 320 });
            // Burst eggshell fragments!
            for (let i = 0; i < 8; i++) {
              this.particles.push({
                x: basketPos.x + egg.bx,
                y: basketPos.y - 12,
                vx: (Math.random() - 0.5) * 140,
                vy: -80 - Math.random() * 90,
                life: 0,
                maxLife: 0.75,
                size: 5,
                color: '#fcf7ec',
                kind: 'shell',
                angle: Math.random() * Math.PI,
                angVel: (Math.random() - 0.5) * 12,
              });
            }
          }
        }

        // ---- Hatched Chick actively hops around & ruins your balance! ----
        if (egg.state === 'hatched_basket') {
          egg.chickPhase += dt * 11;
          egg.chickHopTimer -= dt;
          if (egg.chickHopTimer <= 0) {
            egg.chickHopTimer = 1.0 + Math.random() * 1.1;
            egg.chickDir = egg.bx > 4 ? -1 : egg.bx < -4 ? 1 : Math.random() > 0.5 ? 1 : -1;
            egg.bvx += egg.chickDir * 118;
            egg.bvy -= 92;
            // Chick hop literally rocks the scooter pitch!
            sc.angVel += egg.chickDir * 0.72;
            this.sound.playChickPeep();
            // Push nearby eggs inside basket
            for (const other of this.eggs) {
              if (other === egg || (other.state !== 'basket' && other.state !== 'hatched_basket')) continue;
              if (Math.abs(other.bx - egg.bx) < 20) {
                other.bvx += egg.chickDir * 68;
                other.bvy -= 45;
              }
            }
          }
        }

        // Gravity & inertia mapped into scooter local frame
        const localGravX = 620 * sin;
        const localGravY = 620 * cos;
        const inertiaFactor = 0.24 * (1 - basketLvl * 0.14);
        const ax = localGravX - (accelX * cos + accelY * sin) * inertiaFactor;
        const ay = localGravY - (-accelX * sin + accelY * cos) * inertiaFactor;
        const windEggForce = this.windStrength * 52 * (1 - basketLvl * 0.14);

        egg.bvx += (ax + windEggForce) * dt;
        egg.bvy += ay * dt;
        // Basket bed friction
        egg.bvx *= Math.max(0, 1 - dt * (egg.by >= -1 ? 4.2 : 0.8));

        egg.bx += egg.bvx * dt;
        egg.by += egg.bvy * dt;
        egg.angle += egg.angVel * dt;
        egg.angVel *= Math.max(0, 1 - dt * 5);

        // Soft bottom collision
        if (egg.by > 0) {
          const hitSpeed = egg.bvy;
          egg.by = 0;
          if (hitSpeed > 155 && egg.state === 'basket') {
            const dmg = (hitSpeed - 140) * (0.34 - basketLvl * 0.065);
            if (dmg > 4) {
              egg.hp -= dmg;
              egg.flashTimer = 0.16;
              if (egg.hp <= 0) {
                this.breakEggAt(egg, basketPos.x + egg.bx, basketPos.y - 6);
                continue;
              }
            }
          }
          egg.bvy = -egg.bvy * (0.28 * (1 - cushionDamp * 0.4));
          if (Math.abs(egg.bvy) < 16) egg.bvy = 0;
          egg.angle *= 0.8;
        }

        // Side walls of basket (can jump OVER if higher than rim!)
        if (egg.by > -rimH) {
          if (egg.bx < -basketHalfW) {
            egg.bx = -basketHalfW;
            egg.bvx = Math.abs(egg.bvx) * (0.45 - cushionDamp * 0.18);
          } else if (egg.bx > basketHalfW) {
            egg.bx = basketHalfW;
            egg.bvx = -Math.abs(egg.bvx) * (0.45 - cushionDamp * 0.18);
          }
        }

        // Ejection check: if egg bounces high above rim or slips past wall while high
        const ejectHigh = egg.by < -rimH - 11;
        const ejectSide = egg.by < -rimH * 0.65 && Math.abs(egg.bx) > basketHalfW + 10;
        if (ejectHigh || ejectSide) {
          egg.state = egg.state === 'hatched_basket' ? 'hatched_air' : 'air';
          // Convert local position & velocity to world coordinates
          egg.wx = basketPos.x + egg.bx * cos - egg.by * sin;
          egg.wy = basketPos.y - 10 + egg.bx * sin + egg.by * cos;
          egg.wvx = sc.vx * 0.92 + (egg.bvx * cos - egg.bvy * sin) * 0.85;
          egg.wvy = sc.vy * 0.45 + Math.min(-150, (egg.bvx * sin + egg.bvy * cos) * 0.78);
          egg.angVel = (Math.random() - 0.5) * 9;
          // Slide whistle alarm when an egg flies out!
          this.sound.playMemeEggAir();
        }
      } else if (egg.state === 'air' || egg.state === 'hatched_air') {
        // Airborne projectile physics (slightly floatier gravity + wind gust drift!)
        egg.wvy += 510 * dt;
        egg.wvx += this.windStrength * 88 * dt;
        egg.wx += egg.wvx * dt;
        egg.wy += egg.wvy * dt;
        egg.angle += egg.angVel * dt;

        // If player lands back underneath it right into the basket, auto-save!
        const distToBasket = Math.hypot(egg.wx - basketPos.x, egg.wy - (basketPos.y - 12));
        if (egg.wvy > 60 && distToBasket < 28) {
          egg.state = egg.state === 'hatched_air' ? 'hatched_basket' : 'basket';
          egg.bx = (Math.random() - 0.5) * 12;
          egg.by = -8;
          egg.bvx = 0;
          egg.bvy = 15;
          this.sound.playEggPlop();
          continue;
        }

        const groundY = getGroundHeight(this.world, egg.wx);
        if (egg.wy >= groundY - 5) {
          if (egg.state === 'hatched_air') {
            // Chicks bounce cutely back up in comedic alarm — they're tough fluffy survivors!
            egg.wy = groundY - 8;
            egg.wvy = -210;
            egg.wvx = sc.vx * 0.78 + 40;
            this.sound.playChickPeep();
          } else {
            this.breakEggAt(egg, egg.wx, groundY);
          }
        }
      }
    }

    // Simple egg-to-egg bumping inside basket
    const inBasket = this.eggs.filter((e) => e.state === 'basket' || e.state === 'hatched_basket');
    for (let i = 0; i < inBasket.length; i++) {
      for (let j = i + 1; j < inBasket.length; j++) {
        const a = inBasket[i];
        const b = inBasket[j];
        const dx = b.bx - a.bx;
        const dy = b.by - a.by;
        const dist = Math.hypot(dx, dy);
        const minDist = 14;
        if (dist > 0.01 && dist < minDist) {
          const push = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const ny = dy / dist;
          a.bx -= nx * push;
          b.bx += nx * push;
          a.by -= ny * push * 0.3;
          b.by += ny * push * 0.3;
        }
      }
    }
  }

  private breakEggAt(egg: EggEntity, wx: number, wy: number): void {
    egg.state = 'broken';
    this.eggsBroken++;
    this.sound.playEggBreak();
    this.sound.playNepaliVoice('egg_break', { force: true, delayMs: 90 });
    this.shakeMag = Math.max(this.shakeMag, 8);
    this.hitstopTimer = 0.04;

    this.omelettes.push({
      wx,
      wy,
      angle: getGroundSlopeAngle(this.world, wx),
      scale: 0.9 + Math.random() * 0.25,
      smokeTimer: 2.8,
    });

    for (let i = 0; i < 10; i++) {
      this.particles.push({
        x: wx,
        y: wy - 4,
        vx: (Math.random() - 0.5) * 160,
        vy: -70 - Math.random() * 120,
        life: 0,
        maxLife: 0.72,
        size: i % 2 === 0 ? 5 : 4,
        color: i % 2 === 0 ? '#fcf7ec' : '#f5a623',
        kind: i % 2 === 0 ? 'shell' : 'yolk',
        angle: Math.random() * Math.PI,
        angVel: (Math.random() - 0.5) * 10,
      });
    }
    this.pushHud();
  }

  private completeRound(): void {
    this.setState('ROUND_SUMMARY');
    this.sound.playWinFanfare();
    this.sound.playNepaliVoice('win', { force: true, delayMs: 360 });

    const eggsDelivered = this.eggs.filter((e) => e.state === 'basket' || e.state === 'air').length;
    const chicksDelivered = this.eggs.filter((e) => e.state === 'hatched_basket' || e.state === 'hatched_air').length;

    const basePay = (eggsDelivered + chicksDelivered) * this.level.baseEggPay;
    const speedRatio = Math.max(0, Math.min(1, this.timeRemaining / this.level.timeLimit));
    const speedTip = Math.round(this.level.tipPool * speedRatio);
    const catchTip = this.catches * 15 + this.dogsScared * 10;
    const chickBonus = chicksDelivered * 25;
    const intactBonus = this.eggsBroken === 0 ? 35 : 0;
    const totalEarned = basePay + speedTip + catchTip + chickBonus + intactBonus;

    // Victory confetti!
    for (let i = 0; i < 42; i++) {
      this.particles.push({
        x: this.scooter.x + (Math.random() - 0.3) * 180,
        y: this.scooter.y - 60 - Math.random() * 80,
        vx: (Math.random() - 0.5) * 260,
        vy: -140 - Math.random() * 200,
        life: 0,
        maxLife: 2.2 + Math.random() * 0.8,
        size: 6,
        color: ['#f2bd32', '#d9483b', '#2f73c4', '#3f9154', '#fcfaf0'][i % 5],
        kind: 'confetti',
        angle: Math.random() * Math.PI,
        angVel: (Math.random() - 0.5) * 10,
      });
    }

    this.callbacks.onRoundComplete({
      level: this.level.id,
      levelNameNe: this.level.nameNe,
      levelNameEn: this.level.nameEn,
      eggsLoaded: this.loadedCount,
      eggsDelivered,
      chicksDelivered,
      eggsBroken: this.eggsBroken,
      catches: this.catches,
      dogsScared: this.dogsScared,
      timeRemaining: this.timeRemaining,
      basePay,
      speedTip,
      catchTip,
      chickBonus,
      intactBonus,
      totalEarned,
      rentDue: this.level.rentDue,
      rentPaid: totalEarned >= this.level.rentDue,
    });
  }

  private triggerGameOver(reason: FailReason): void {
    this.setState('GAME_OVER');
    this.sound.playNepaliVoice(reason === 'time' ? 'gameover_time' : 'gameover_eggs', {
      force: true,
      delayMs: 560,
    });
    this.callbacks.onGameOver(reason, this.eggsBroken, this.level.timeLimit - this.timeRemaining);
  }

  private updateAmbientEffects(dt: number): void {
    for (const om of this.omelettes) {
      if (om.smokeTimer > 0) om.smokeTimer = Math.max(0, om.smokeTimer - dt);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind !== 'dust') p.vy += 320 * dt;
      else p.vy -= 18 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.angVel * dt;
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life += dt;
      if (c.life >= c.maxLife) {
        this.callouts.splice(i, 1);
        continue;
      }
      c.y += c.vy * dt;
      c.vy *= Math.max(0, 1 - dt * 2.4);
    }

    for (let i = this.hornWaves.length - 1; i >= 0; i--) {
      const w = this.hornWaves[i];
      w.life += dt;
      if (w.life >= w.maxLife) {
        this.hornWaves.splice(i, 1);
        continue;
      }
      const t = w.life / w.maxLife;
      w.radius = 16 + (w.maxRadius - 16) * (1 - Math.pow(1 - t, 2.2));
    }

    this.updateCameraShake(dt);
  }

  private updateCameraShake(dt: number): void {
    if (this.shakeMag > 0.2) {
      this.shakeX = (Math.random() - 0.5) * this.shakeMag * 2;
      this.shakeY = (Math.random() - 0.5) * this.shakeMag * 2;
      this.shakeMag *= Math.max(0, 1 - dt * 11);
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
      this.shakeMag = 0;
    }
  }

  private updateCamera(dt: number): void {
    const lookAhead = Math.max(85, Math.min(200, this.scooter.vx * 0.45 + 100));
    const targetX = this.scooter.x + lookAhead;
    const targetY = this.scooter.y - 34;
    this.camX += (targetX - this.camX) * Math.min(1, dt * 6.2);
    this.camY += (targetY - this.camY) * Math.min(1, dt * 4.8);
  }

  private spawnDust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 90 - this.scooter.vx * 0.2,
        vy: -25 - Math.random() * 55,
        life: 0,
        maxLife: 0.48 + Math.random() * 0.2,
        size: 4 + Math.random() * 4,
        color: '#d4be98',
        kind: 'dust',
        angle: 0,
        angVel: 0,
      });
    }
  }

  private draw(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    // Use clientWidth/clientHeight (un-transformed layout box) so CSS 90deg mobile rotation renders sharply!
    const w = Math.max(1, Math.floor(this.canvas.clientWidth || window.innerWidth));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight || window.innerHeight));

    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    renderScene(this.ctx, w, h, {
      world: this.world,
      camX: this.camX,
      camY: this.camY,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      time: this.time,
      lang: this.lang,
      scooter: {
        x: this.scooter.x,
        y: this.scooter.y,
        angle: this.scooter.angle,
        wheelRot: this.scooter.wheelRot,
        susOffset: this.scooter.susOffset,
        vx: this.scooter.vx,
        wingTimer: this.scooter.wingTimer,
        wingDuration: this.scooter.wingDuration,
        headBob: this.scooter.headBob,
        blinkTimer: this.scooter.blinkTimer,
        leanInput:
          (this.input.leanForward ? 1 : 0) -
          (this.input.leanBack ? 1 : 0) +
          this.input.tiltAxis,
        honkFlash: this.scooter.honkFlash,
        caughtSmileTimer: this.scooter.caughtSmileTimer,
        hurtTimer: this.scooter.hurtTimer,
      },
      upgrades: this.upgrades,
      eggs: this.eggs,
      omelettes: this.omelettes,
      particles: this.particles,
      callouts: this.callouts,
      hornWaves: this.hornWaves,
      isLoadingEggs: this.state === 'LOADING_EGGS',
      isCelebrating: this.state === 'ROUND_SUMMARY',
      mistLevel: this.mistLevel,
      windStrength: this.windStrength,
    });
  }

  private pushHud(): void {
    const eggsAlive = this.eggs.filter((e) => e.state === 'basket' || e.state === 'air').length;
    const chicksAlive = this.eggs.filter((e) => e.state === 'hatched_basket' || e.state === 'hatched_air').length;
    const eggsAirborne = this.eggs.filter((e) => e.state === 'air' || e.state === 'hatched_air').length;
    const hasHatchWarning = this.eggs.some((e) => e.state === 'basket' && e.hatchProgress > 0.1);
    const progress = Math.max(0, Math.min(1, (this.scooter.x - this.world.startX) / this.level.length));
    const speedRatio = Math.max(0, Math.min(1, this.timeRemaining / this.level.timeLimit));
    const liveTipEstimate =
      Math.round(this.level.tipPool * speedRatio) + this.catches * 15 + this.dogsScared * 10 + chicksAlive * 25;

    this.callbacks.onHudUpdate({
      timeRemaining: this.timeRemaining,
      timeLimit: this.level.timeLimit,
      progress,
      speedKmh: Math.round(Math.abs(this.scooter.vx) * 0.12),
      eggsAlive,
      eggsTotal: this.loadedCount,
      chicksAlive,
      eggsAirborne,
      eggsBroken: this.eggsBroken,
      catches: this.catches,
      dogsScared: this.dogsScared,
      hornCooldown: this.scooter.hornMaxCooldown > 0 ? this.scooter.hornCooldown / this.scooter.hornMaxCooldown : 0,
      wingCooldown: this.scooter.wingCooldown / 0.42,
      scooterTiltDeg: Math.round((this.scooter.angle * 180) / Math.PI),
      liveTipEstimate,
      hasHatchWarning,
      level: this.level,
      comboFlash: this.comboFlash,
      weather: this.weather,
      mistLevel: this.mistLevel,
      windStrength: this.windStrength,
    });
  }

  // Expose helper to show clean Nepali digits when needed
  public formatTimer(): string {
    const secs = Math.ceil(this.timeRemaining);
    return fmtNum(secs, this.lang);
  }
}
