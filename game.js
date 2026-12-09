'use strict';

(() => {
  const GAME_TITLE = 'Cinder Aperture';
  const MAX_DEVICE_PIXEL_RATIO = 2;
  const LOW_TIME_WARNING_SECONDS = 15;
  const LEVEL_COMPLETION_SCORE = 100;
  const TIME_BONUS_PER_SECOND = 10;
  const STREAK_BONUS_PER_LEVEL = 25;
  const MAX_STREAK_BONUS = 250;
  const LEVEL_MILESTONE_INTERVAL = 5;
  const LEVEL_MILESTONE_BONUS = 250;
  const AUTO_ADVANCE_DELAY_MS = 2200;
  const GAME_PROGRESS_STORAGE_KEY = 'cinder-aperture-progress';
  const LEGACY_UNLOCKED_LEVEL_STORAGE_KEY = 'cinder-aperture-unlocked-level';
  const SHUTTER_BLADE_COUNTS = Object.freeze([6, 8, 10, 12]);
  const DIFFICULTY_PROFILES = Object.freeze({
    easy: Object.freeze({
      label: 'Easy',
      description: 'Gentle pace, fewer blades, and plenty of time.',
      rotationLevel: 3,
      shapeLevel: 6,
      ringsLevel: 10,
      bladeLevelsPerStep: 8,
      openingLevelsPerStep: 5,
      shapeLevelsPerStep: 5,
      gearLevelsPerStep: 8,
      maxBladeIndex: 2,
      maxRingCount: 4,
      baseTimeLimitSeconds: 240,
      rotationRampLevels: 8,
    }),
    normal: Object.freeze({
      label: 'Normal',
      description: 'A steady introduction to each puzzle mechanic.',
      rotationLevel: 2,
      shapeLevel: 4,
      ringsLevel: 7,
      bladeLevelsPerStep: 4,
      openingLevelsPerStep: 3,
      shapeLevelsPerStep: 4,
      gearLevelsPerStep: 5,
      maxBladeIndex: 3,
      maxRingCount: 6,
      baseTimeLimitSeconds: 210,
      rotationRampLevels: 6,
    }),
    challenging: Object.freeze({
      label: 'Challenging',
      description: 'Mechanics arrive sooner, with faster puzzle growth.',
      rotationLevel: 2,
      shapeLevel: 3,
      ringsLevel: 5,
      bladeLevelsPerStep: 3,
      openingLevelsPerStep: 2,
      shapeLevelsPerStep: 3,
      gearLevelsPerStep: 4,
      maxBladeIndex: 3,
      maxRingCount: 6,
      baseTimeLimitSeconds: 180,
      rotationRampLevels: 5,
    }),
  });
  const APERTURE_OPENINGS = Object.freeze([
    0.08, 0.16, 0.24, 0.32, 0.4, 0.48, 0.56, 0.64, 0.72, 0.8,
  ]);
  const APERTURE_SHAPES = Object.freeze([0, 0.25, 0.5, 0.75, 1]);
  const SILHOUETTE_NAMES = Object.freeze([
    'Cinder Bloom',
    'Ember Star',
    'Anvil Burst',
    'Ashen Crown',
    'Forge Spiral',
    'Molten Crest',
    'Gilded Comet',
    'Furnace Eye',
    'Black Anvil',
    'First Spark',
  ]);
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
  const AUDIO_ASSETS = Object.freeze({
    ambience: {
      src: 'assets/audio/workshop-ambience.wav',
      loop: true,
      volume: 0.18,
    },
    fire: {
      src: 'assets/audio/furnace-fire.wav',
      loop: true,
      volume: 0.24,
    },
    gear: {
      src: 'assets/audio/gear-turn.wav',
      volume: 0.32,
      voices: 3,
      cooldownMs: 110,
    },
    shutter: {
      src: 'assets/audio/shutter-move.wav',
      volume: 0.3,
      voices: 2,
      cooldownMs: 100,
    },
    button: {
      src: 'assets/audio/button-click.wav',
      volume: 0.24,
      cooldownMs: 35,
    },
    success: {
      src: 'assets/audio/puzzle-success.wav',
      volume: 0.34,
      cooldownMs: 250,
    },
    failure: {
      src: 'assets/audio/puzzle-failure.wav',
      volume: 0.3,
      cooldownMs: 250,
    },
  });
  const RING_GEAR_TOOTH_COUNTS = Object.freeze([18, 24, 30, 36, 42, 48]);
  const RING_RADIUS_LAYOUTS = Object.freeze({
    1: Object.freeze([0.8]),
    2: Object.freeze([0.52, 0.8]),
    3: Object.freeze([0.4, 0.6, 0.8]),
    4: Object.freeze([0.34, 0.49, 0.64, 0.79]),
    5: Object.freeze([0.3, 0.42, 0.54, 0.66, 0.78]),
    6: Object.freeze([0.27, 0.38, 0.49, 0.6, 0.71, 0.82]),
  });

  const GameState = Object.freeze({
    LOADING: 'loading',
    MENU: 'menu',
    PLAYING: 'playing',
    PAUSED: 'paused',
    LEVEL_COMPLETE: 'level_complete',
    GAME_OVER: 'game_over',
  });

  /**
   * Charcoal, dark brown, copper, and orange color palette for Cinder Aperture.
   */
  const PALETTE = Object.freeze({
    charcoalDeep: '#0c0a0b',
    charcoalDark: '#151214',
    charcoalMid: '#211c1e',
    charcoalLight: '#31292c',
    charcoalRim: '#483c40',

    brownDeep: '#170f0b',
    brownDark: '#261811',
    brownMid: '#382318',
    brownLight: '#4e3121',
    brownHighlight: '#69432d',

    brickDark: '#1b110d',
    brickMid: '#271813',
    brickWarm: '#331f17',
    brickHighlight: '#452a1e',

    copperDeep: '#6e3519',
    copperDark: '#944a24',
    copperMid: '#bf6836',
    copperLight: '#df8b53',
    copperBright: '#f2b27c',

    orangeDeep: '#cf420c',
    orangeMid: '#ff6a1a',
    orangeBright: '#ff9636',
    amberGlow: '#ffc266',
    cinderCore: '#ffe6ab',

    textWarm: '#f4e6d6',
    textMuted: '#bfa590',
  });

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function getRingRatios(ringCount, gearToothCounts = RING_GEAR_TOOTH_COUNTS) {
    if (
      !Number.isInteger(ringCount) ||
      ringCount < 0 ||
      (ringCount > 0 && !RING_RADIUS_LAYOUTS[ringCount])
    ) {
      throw new RangeError(`Unsupported puzzle ring count: ${ringCount}`);
    }
    if (
      !Array.isArray(gearToothCounts) ||
      gearToothCounts.length < ringCount ||
      !gearToothCounts
        .slice(0, ringCount)
        .every((toothCount) => RING_GEAR_TOOTH_COUNTS.includes(toothCount))
    ) {
      throw new RangeError(`Unsupported puzzle gear configuration for ${ringCount} rings.`);
    }

    const ratios = ringCount === 0 ? [] : [1];
    for (let index = 1; index < ringCount; index += 1) {
      ratios.push(
        -ratios[index - 1] *
          (gearToothCounts[index - 1] / gearToothCounts[index])
      );
    }
    return ratios;
  }

  function getTargetRingPositions(ringCount, driverRotation, gearToothCounts) {
    return getRingRatios(ringCount, gearToothCounts).map((ratio) => ratio * driverRotation);
  }

  function generateLevel(levelIndex, difficulty = 'normal') {
    const profile = DIFFICULTY_PROFILES[difficulty];
    if (!profile) {
      throw new RangeError(`Unsupported game difficulty: ${difficulty}`);
    }

    const levelNumber = levelIndex + 1;
    const bladeIndex = Math.min(
      profile.maxBladeIndex,
      Math.floor((levelNumber - 1) / profile.bladeLevelsPerStep)
    );
    const bladeCount = SHUTTER_BLADE_COUNTS[bladeIndex];
    const rotationEnabled = levelNumber >= profile.rotationLevel;
    const shapeEnabled = levelNumber >= profile.shapeLevel;
    const ringsEnabled = levelNumber >= profile.ringsLevel;
    const ringCount = ringsEnabled
      ? Math.min(
          profile.maxRingCount,
          1 + Math.floor((levelNumber - profile.ringsLevel) / profile.gearLevelsPerStep)
        )
      : 0;
    const previousRingCount =
      ringsEnabled && levelNumber > profile.ringsLevel
        ? Math.min(
            profile.maxRingCount,
            1 +
              Math.floor(
                (levelNumber - 1 - profile.ringsLevel) / profile.gearLevelsPerStep
              )
          )
        : 0;
    const newGearConnection = ringCount > previousRingCount && ringCount > 1;
    const gearToothCounts = Array.from({ length: ringCount }, (_, index) => {
      const gearIndex =
        (levelIndex * 5 + index * 2 + Math.floor(levelIndex / 3)) %
        RING_GEAR_TOOTH_COUNTS.length;
      return RING_GEAR_TOOTH_COUNTS[gearIndex];
    });
    const openingSteps = Math.min(
      7,
      1 + Math.floor((levelNumber - 1) / profile.openingLevelsPerStep)
    );
    const openingDirection = levelNumber % 2 === 0 ? 1 : -1;
    const openingIndex = clamp(
      8 + openingDirection * openingSteps,
      0,
      APERTURE_OPENINGS.length - 1
    );
    const shapeSteps = Math.min(
      2,
      1 + Math.floor((levelNumber - profile.shapeLevel) / profile.shapeLevelsPerStep)
    );
    const shapeDirection = levelNumber % 2 === 0 ? 1 : -1;
    const shapeIndex = shapeEnabled
      ? clamp(2 + shapeDirection * shapeSteps, 0, APERTURE_SHAPES.length - 1)
      : 2;
    const rotationProgress = Math.min(
      1,
      (levelNumber - profile.rotationLevel + 1) / profile.rotationRampLevels
    );
    const rotationPhase = Math.sin((levelIndex + 1) * GOLDEN_ANGLE * 0.618033988749895);
    const rotation = rotationEnabled
      ? rotationPhase * ((Math.PI * 2) / bladeCount) * 0.42 * rotationProgress
      : 0;
    const gearProgress = Math.max(0, levelNumber - profile.ringsLevel + 1);
    const driverRotation = ringsEnabled
      ? Math.sin((levelIndex + 1) * GOLDEN_ANGLE) *
        Math.min(Math.PI, 0.2 + gearProgress * 0.12)
      : 0;
    const mechanicIntroduction =
      levelNumber === profile.rotationLevel
        ? 'New: shutter rotation'
        : levelNumber === profile.shapeLevel
          ? 'New: shutter shape'
          : levelNumber === profile.ringsLevel
            ? 'New: puzzle rings'
            : newGearConnection
              ? 'New: connected ring gears'
              : '';
    const timeLimitSeconds =
      profile.baseTimeLimitSeconds +
      bladeIndex * 15 +
      Math.max(0, ringCount - 1) * 25;

    return {
      targetSilhouette: `${SILHOUETTE_NAMES[levelIndex % SILHOUETTE_NAMES.length]} ${levelNumber}`,
      apertureConfiguration: {
        opening: APERTURE_OPENINGS[openingIndex],
        rotation,
        shapeDepth: APERTURE_SHAPES[shapeIndex],
      },
      bladeCount,
      ringCount,
      gearToothCounts,
      ringDriverRotation: driverRotation,
      timeLimitSeconds,
      difficulty,
      mechanicIntroduction,
      mechanics: {
        rotation: rotationEnabled,
        shape: shapeEnabled,
        rings: ringsEnabled,
        gears: ringCount > 1,
      },
      ringPositions: getTargetRingPositions(ringCount, driverRotation, gearToothCounts),
    };
  }

  class GameAudio {
    constructor() {
      this.enabled = true;
      this.musicEnabled = true;
      this.volume = 1;
      this.workshopActive = false;
      this.reportedUnavailable = new Set();
      this.expectedAbortPlayers = new WeakSet();
      this.players = new Map();

      if (typeof window.Audio !== 'function') {
        console.warn('Audio playback is unavailable; continuing without sound.');
        return;
      }

      for (const [name, asset] of Object.entries(AUDIO_ASSETS)) {
        const voices = [];
        const voiceCount = asset.voices || 1;
        for (let index = 0; index < voiceCount; index += 1) {
          try {
            const player = new window.Audio(asset.src);
            player.preload = 'none';
            player.volume = asset.volume;
            player.loop = asset.loop === true;
            player.addEventListener(
              'error',
              () => {
                if (this.expectedAbortPlayers.has(player)) {
                  this.expectedAbortPlayers.delete(player);
                  return;
                }
                this.reportUnavailable(name);
              }
            );
            voices.push(player);
          } catch (error) {
            this.reportUnavailable(name);
          }
        }
        this.players.set(name, {
          voices,
          nextVoice: 0,
          lastPlayedAt: -Infinity,
          cooldownMs: asset.cooldownMs || 0,
          loop: asset.loop === true,
          baseVolume: asset.volume,
        });
      }
    }

    reportUnavailable(name) {
      if (this.reportedUnavailable.has(name)) {
        return;
      }
      this.reportedUnavailable.add(name);
      console.warn(`Audio asset "${name}" is unavailable; gameplay will continue without it.`);
    }

    playAudio(name, player) {
      this.expectedAbortPlayers.delete(player);
      try {
        const playback = player.play();
        if (playback && typeof playback.catch === 'function') {
          playback.catch((error) => {
            if (
              error &&
              (error.name === 'AbortError' || error.name === 'NotAllowedError')
            ) {
              return;
            }
            this.reportUnavailable(name);
          });
        }
      } catch (error) {
        if (
          !error ||
          (error.name !== 'AbortError' && error.name !== 'NotAllowedError')
        ) {
          this.reportUnavailable(name);
        }
      }
    }

    playWorkshopLoops() {
      for (const name of ['fire', ...(this.musicEnabled ? ['ambience'] : [])]) {
        const entry = this.players.get(name);
        const player = entry && entry.voices[0];
        if (player) {
          this.playAudio(name, player);
        }
      }
    }

    pausePlayer(player) {
      if (player.paused) {
        return;
      }
      if (player.readyState === 0 && player.networkState === 2) {
        this.expectedAbortPlayers.add(player);
      }
      player.pause();
    }

    pauseWorkshopLoops() {
      for (const name of ['ambience', 'fire']) {
        const entry = this.players.get(name);
        if (entry) {
          entry.voices.forEach((player) => {
            this.pausePlayer(player);
          });
        }
      }
    }

    startWorkshop() {
      this.workshopActive = true;
      if (this.enabled) {
        this.playWorkshopLoops();
      }
    }

    pauseWorkshop() {
      this.workshopActive = false;
      this.pauseWorkshopLoops();
    }

    stopWorkshop() {
      this.workshopActive = false;
      this.pauseWorkshopLoops();
    }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
      if (!this.enabled) {
        this.pauseWorkshopLoops();
        this.players.forEach((entry) => {
          if (!entry.loop) {
            entry.voices.forEach((player) => {
              this.pausePlayer(player);
            });
          }
        });
      } else if (this.workshopActive) {
        this.playWorkshopLoops();
      }
    }

    setMusicEnabled(enabled) {
      this.musicEnabled = Boolean(enabled);
      const entry = this.players.get('ambience');
      if (!entry) {
        return;
      }
      if (!this.musicEnabled || !this.enabled || !this.workshopActive) {
        entry.voices.forEach((player) => {
          this.pausePlayer(player);
        });
      } else {
        const player = entry.voices[0];
        if (player) {
          this.playAudio('ambience', player);
        }
      }
    }

    setVolume(volume) {
      this.volume = clamp(volume, 0, 1);
      this.players.forEach((entry) => {
        entry.voices.forEach((player) => {
          player.volume = entry.baseVolume * this.volume;
        });
      });
    }

    playEffect(name) {
      if (!this.enabled) {
        return;
      }
      const entry = this.players.get(name);
      if (!entry || entry.loop || entry.voices.length === 0) {
        return;
      }
      const now = performance.now();
      if (now - entry.lastPlayedAt < entry.cooldownMs) {
        return;
      }

      entry.lastPlayedAt = now;
      const player = entry.voices[entry.nextVoice];
      entry.nextVoice = (entry.nextVoice + 1) % entry.voices.length;
      if (player.readyState > 0) {
        try {
          player.currentTime = 0;
        } catch (error) {
          this.reportUnavailable(name);
        }
      }
      this.playAudio(name, player);
    }
  }

  const Collision2D = Object.freeze({
    pointInCircle(x, y, circle) {
      const dx = x - circle.x;
      const dy = y - circle.y;
      return dx * dx + dy * dy <= circle.radius * circle.radius;
    },
    pointInRect(x, y, rect) {
      return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
    },
    circlesOverlap(a, b) {
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const radius = a.radius + b.radius;
      return dx * dx + dy * dy < radius * radius;
    },
    externalGearContact(a, b, tolerance) {
      return Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - a.radius - b.radius) <= tolerance;
    },
    internalGearContact(ring, gear, tolerance) {
      return Math.abs(
        Math.hypot(ring.x - gear.x, ring.y - gear.y) - (ring.radius - gear.radius)
      ) <= tolerance;
    },
  });

  /**
   * Deterministic integer hash in [0, 1) for static stone and brick variation.
   */
  function tileHash(row, col, salt = 0) {
    let n = row * 374761393 + col * 668265263 + salt * 1442695041;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) >>> 0) / 4294967295;
  }

  /**
   * Traces a rounded rectangle path on the given 2D canvas context.
   */
  function roundedRectPath(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width * 0.5, height * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function traceSilhouettePath(ctx, centerX, centerY, radius, blades, rotation, shapeDepth) {
    const steps = blades * 12;
    ctx.beginPath();
    for (let step = 0; step <= steps; step += 1) {
      const angle = (step / steps) * Math.PI * 2;
      const lobe = 0.5 + 0.5 * Math.cos(blades * (angle - rotation));
      const pointRadius = radius * (1 - shapeDepth * 0.22 * lobe);
      const x = centerX + Math.cos(angle) * pointRadius;
      const y = centerY + Math.sin(angle) * pointRadius;
      if (step === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.closePath();
  }

  /**
   * Draws a small copper/iron rivet head with a top-warm highlight.
   */
  function drawRivet(ctx, x, y, radius, color = PALETTE.copperLight) {
    ctx.fillStyle = PALETTE.charcoalDeep;
    ctx.beginPath();
    ctx.arc(x, y + 0.8, radius + 0.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.copperBright;
    ctx.beginPath();
    ctx.arc(x - radius * 0.28, y - radius * 0.28, radius * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * Creates a pre-rendered soft radial sprite canvas for fast particle blitting.
   */
  function createSoftSprite(size, stops) {
    const sprite = document.createElement('canvas');
    sprite.width = size;
    sprite.height = size;
    const sCtx = sprite.getContext('2d');
    const half = size * 0.5;
    const grad = sCtx.createRadialGradient(half, half, 0, half, half, half);
    for (const [offset, color] of stops) {
      grad.addColorStop(offset, color);
    }
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, size, size);
    return sprite;
  }

  /**
   * Subtle drifting smoke wisps rising from the furnace hood and hearth.
   * Uses a cached offscreen puff sprite for minimal per-frame allocation.
   */
  class SmokeParticleSystem {
    constructor(count = 20) {
      this.sprite = createSoftSprite(64, [
        [0, 'rgba(54, 45, 42, 0.55)'],
        [0.45, 'rgba(38, 31, 30, 0.28)'],
        [1, 'rgba(20, 16, 16, 0)'],
      ]);

      this.particles = Array.from({ length: count }, (_, index) =>
        this.createParticle(true, index / count)
      );
    }

    createParticle(initial = false, seed = Math.random()) {
      return {
        offsetX: (Math.random() - 0.5) * 0.75,
        progress: initial ? seed : 0,
        speed: 0.085 + Math.random() * 0.075,
        driftFreq: 0.7 + Math.random() * 0.9,
        driftAmp: 10 + Math.random() * 18,
        phase: Math.random() * Math.PI * 2,
        baseSize: 24 + Math.random() * 26,
        maxAlpha: 0.22 + Math.random() * 0.16,
      };
    }

    update(deltaSeconds) {
      for (let i = 0; i < this.particles.length; i += 1) {
        const p = this.particles[i];
        p.progress += p.speed * deltaSeconds;
        if (p.progress >= 1) {
          this.particles[i] = this.createParticle(false);
        }
      }
    }

    render(ctx, furnace, time, draftRatio) {
      const smokeBuild = 0.2 + 0.8 * (1 - draftRatio);
      const smokeFade = 0.18 + 0.82 * Math.min(1, draftRatio / 0.12);
      ctx.save();
      for (const p of this.particles) {
        const fadeIn = Math.min(1, p.progress * 4);
        const fadeOut = 1 - p.progress;
        const alpha = fadeIn * fadeOut * fadeOut * p.maxAlpha * smokeBuild * smokeFade;
        if (alpha <= 0.008) {
          continue;
        }

        const startX = furnace.mouthCenterX + p.offsetX * furnace.mouthWidth * 0.55;
        const startY = furnace.mouthBottomY - furnace.mouthHeight * 0.72;
        const riseHeight = furnace.height * 1.15;

        const sway =
          Math.sin(time * p.driftFreq + p.phase + p.progress * 2.5) * p.driftAmp * p.progress;
        const x = startX + sway;
        const y = startY - p.progress * riseHeight;
        const size = p.baseSize * (0.7 + p.progress * 1.45) * (1 + (1 - draftRatio) * 0.3);

        ctx.globalAlpha = alpha;
        ctx.drawImage(this.sprite, x - size * 0.5, y - size * 0.5, size, size);
      }
      ctx.restore();
    }
  }

  /**
   * Fine ash motes drifting through the warm, low-lit workshop air.
   */
  class DustParticleSystem {
    constructor(count = 34) {
      this.sprite = createSoftSprite(24, [
        [0, 'rgba(255, 208, 150, 0.38)'],
        [0.4, 'rgba(199, 144, 105, 0.16)'],
        [1, 'rgba(110, 75, 58, 0)'],
      ]);
      this.particles = Array.from({ length: count }, () => this.createParticle());
    }

    createParticle() {
      return {
        x: Math.random(),
        y: Math.random(),
        driftX: (Math.random() - 0.5) * 0.004,
        rise: 0.002 + Math.random() * 0.006,
        phase: Math.random() * Math.PI * 2,
        size: 3 + Math.random() * 5,
        alpha: 0.16 + Math.random() * 0.22,
      };
    }

    update(deltaSeconds) {
      for (const particle of this.particles) {
        particle.x += particle.driftX * deltaSeconds;
        particle.y -= particle.rise * deltaSeconds;
        if (particle.x < -0.02) {
          particle.x = 1.02;
        }
        if (particle.x > 1.02) {
          particle.x = -0.02;
        }
        if (particle.y < -0.02) {
          particle.y = 1.02;
          particle.x = Math.random();
        }
      }
    }

    render(ctx, width, height, time) {
      ctx.save();
      for (const particle of this.particles) {
        const shimmer = 0.72 + Math.sin(time * 0.8 + particle.phase) * 0.28;
        const size = particle.size * (0.9 + shimmer * 0.2);
        ctx.globalAlpha = particle.alpha * shimmer;
        ctx.drawImage(
          this.sprite,
          particle.x * width - size * 0.5,
          particle.y * height - size * 0.5,
          size,
          size
        );
      }
      ctx.restore();
    }
  }

  /**
   * Small glowing embers rising from the furnace and drifting gently across
   * the upper workshop atmosphere.
   */
  class EmberParticleSystem {
    constructor(count = 42) {
      this.glowSprite = createSoftSprite(24, [
        [0, 'rgba(255, 224, 150, 0.95)'],
        [0.35, 'rgba(255, 130, 38, 0.65)'],
        [1, 'rgba(255, 80, 12, 0)'],
      ]);

      this.particles = Array.from({ length: count }, (_, index) =>
        this.createParticle(true, index / count)
      );
    }

    createParticle(initial = false, seed = Math.random()) {
      const ambient = Math.random() > 0.7;
      return {
        ambient,
        offsetX: (Math.random() - 0.5) * (ambient ? 2.4 : 0.95),
        progress: initial ? seed : 0,
        speed: ambient ? 0.08 + Math.random() * 0.1 : 0.16 + Math.random() * 0.24,
        driftFreq: 1.4 + Math.random() * 2.6,
        driftAmp: 6 + Math.random() * 16,
        phase: Math.random() * Math.PI * 2,
        size: 4 + Math.random() * 6,
      };
    }

    update(deltaSeconds) {
      for (let i = 0; i < this.particles.length; i += 1) {
        const p = this.particles[i];
        p.progress += p.speed * deltaSeconds;
        if (p.progress >= 1) {
          this.particles[i] = this.createParticle(false);
        }
      }
    }

    render(ctx, furnace, layout, time, draftRatio, warningLevel) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (const p of this.particles) {
        const lifeAlpha = Math.sin(p.progress * Math.PI) * (p.ambient ? 0.55 : 0.92);
        const fade = 0.08 + 0.92 * draftRatio;
        const warningFlicker =
          1 + warningLevel * (0.25 + 0.2 * Math.sin(time * 20 + p.phase));
        const alpha = lifeAlpha * fade * warningFlicker;
        if (alpha <= 0.02) {
          continue;
        }

        const startX = p.ambient
          ? layout.width * 0.5 + p.offsetX * layout.width * 0.28
          : furnace.mouthCenterX + p.offsetX * furnace.mouthWidth * 0.72;
        const startY = p.ambient
          ? layout.floorY - layout.height * 0.08
          : furnace.mouthBottomY - furnace.mouthHeight * 0.16;
        const riseHeight = p.ambient ? layout.height * 0.72 : furnace.height * 1.45;

        const sway =
          Math.sin(time * p.driftFreq + p.phase + p.progress * 4.2) * p.driftAmp * p.progress;
        const x = startX + sway;
        const y = startY - p.progress * riseHeight;
        const size = p.size * (1 - p.progress * 0.42) * (0.65 + draftRatio * 0.35);

        ctx.globalAlpha = alpha;
        ctx.drawImage(this.glowSprite, x - size * 0.5, y - size * 0.5, size, size);
      }

      ctx.restore();
    }
  }

  /**
   * Short-lived gear sparks and a warm radial burst for puzzle completions.
   * Cached sprites and a hard particle cap keep the effect inexpensive.
   */
  class ForgeBurstParticleSystem {
    constructor(maxParticles = 96) {
      this.maxParticles = maxParticles;
      this.lastSparkTime = -Infinity;
      this.particles = [];
      this.sparkSprite = createSoftSprite(24, [
        [0, 'rgba(255, 244, 194, 0.95)'],
        [0.3, 'rgba(255, 170, 72, 0.72)'],
        [1, 'rgba(255, 92, 24, 0)'],
      ]);
      this.solvedSprite = createSoftSprite(40, [
        [0, 'rgba(255, 248, 211, 0.92)'],
        [0.28, 'rgba(255, 192, 93, 0.62)'],
        [1, 'rgba(255, 117, 36, 0)'],
      ]);
    }

    emitSparks(x, y, time) {
      if (time - this.lastSparkTime < 0.055) {
        return;
      }
      this.lastSparkTime = time;
      const count = 6 + Math.floor(Math.random() * 3);
      for (let index = 0; index < count; index += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 42 + Math.random() * 105;
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          age: 0,
          life: 0.3 + Math.random() * 0.3,
          size: 5 + Math.random() * 5,
          kind: 'spark',
        });
      }
    }

    emitSolved(x, y, radius) {
      const count = 34;
      for (let index = 0; index < count; index += 1) {
        const angle = (index / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.18;
        const speed = radius * (0.32 + Math.random() * 0.72);
        this.addParticle({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          age: 0,
          life: 0.72 + Math.random() * 0.5,
          size: 9 + Math.random() * 11,
          kind: 'solved',
        });
      }
    }

    addParticle(particle) {
      if (this.particles.length >= this.maxParticles) {
        this.particles.shift();
      }
      this.particles.push(particle);
    }

    clear() {
      this.particles.length = 0;
    }

    update(deltaSeconds) {
      for (let index = this.particles.length - 1; index >= 0; index -= 1) {
        const particle = this.particles[index];
        particle.age += deltaSeconds;
        if (particle.age >= particle.life) {
          this.particles[index] = this.particles[this.particles.length - 1];
          this.particles.pop();
          continue;
        }
        particle.x += particle.vx * deltaSeconds;
        particle.y += particle.vy * deltaSeconds;
        particle.vy += (particle.kind === 'spark' ? 100 : 8) * deltaSeconds;
        particle.vx *= 1 - deltaSeconds * 0.7;
      }
    }

    render(ctx) {
      if (this.particles.length === 0) {
        return;
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const particle of this.particles) {
        const life = particle.age / particle.life;
        const alpha = Math.sin(Math.PI * life) * (1 - life * 0.25);
        if (alpha <= 0.015) {
          continue;
        }
        const sprite = particle.kind === 'spark' ? this.sparkSprite : this.solvedSprite;
        const size = particle.size * (particle.kind === 'solved' ? 0.7 + life * 0.7 : 1 - life * 0.45);
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite, particle.x - size * 0.5, particle.y - size * 0.5, size, size);
        if (particle.kind === 'spark') {
          ctx.strokeStyle = 'rgba(255, 213, 132, 0.9)';
          ctx.lineWidth = Math.max(0.8, size * 0.18);
          ctx.beginPath();
          ctx.moveTo(particle.x - particle.vx * 0.035, particle.y - particle.vy * 0.035);
          ctx.lineTo(particle.x, particle.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  /**
   * Renders a layered 2D fantasy blacksmith bellows room background, decorative
   * hanging tools & metal objects, glowing furnace, and central puzzle area.
   * Static masonry, brick floor, and architectural layers are cached offscreen
   * per viewport size for smooth 60fps HTML5 Canvas performance.
   */
  class WorkshopRenderer {
    constructor() {
      this.embers = new EmberParticleSystem(44);
      this.smoke = new SmokeParticleSystem(20);
      this.dust = new DustParticleSystem(34);
      this.bursts = new ForgeBurstParticleSystem();
      this.particlesEnabled = true;
      this.reducedMotion = false;
      this.staticCache = {
        canvas: document.createElement('canvas'),
        key: '',
      };
    }

    update(deltaSeconds) {
      if (this.particlesEnabled) {
        this.embers.update(deltaSeconds);
        this.smoke.update(deltaSeconds);
        this.dust.update(deltaSeconds);
        this.bursts.update(deltaSeconds);
      }
    }

    updateBursts(deltaSeconds) {
      if (this.particlesEnabled) {
        this.bursts.update(deltaSeconds);
      }
    }

    setParticlesEnabled(enabled) {
      this.particlesEnabled = enabled;
      if (!enabled) {
        this.bursts.clear();
      }
    }

    emitGearSparks(x, y, time) {
      if (this.particlesEnabled && !this.reducedMotion) {
        this.bursts.emitSparks(x, y, time);
      }
    }

    emitSolvedGlow(x, y, radius) {
      if (this.particlesEnabled && !this.reducedMotion) {
        this.bursts.emitSolved(x, y, radius);
      }
    }

    /**
     * Computes responsive geometry for every workshop zone based on viewport size.
     */
    computeLayout(width, height) {
      const compact = width < 760;
      const topBeamH = clamp(height * 0.068, 34, 56);
      const pillarW = clamp(width * 0.042, 18, 52);
      const floorY = height - clamp(height * 0.14, 60, 128);

      // Large central puzzle area sized to anchor the screen cleanly.
      const maxPuzzleW = compact ? width * 0.8 : width * 0.54;
      const maxPuzzleH = compact ? height * 0.43 : height * 0.55;
      const puzzleW = clamp(Math.min(maxPuzzleW, maxPuzzleH * 1.14), 220, 620);
      const puzzleH = clamp(puzzleW * 0.86, 190, maxPuzzleH);
      const puzzleX = (width - puzzleW) * 0.5;
      const puzzleY = clamp(
        height * (compact ? 0.56 : 0.58) - puzzleH * 0.5,
        topBeamH + height * 0.19,
        floorY - puzzleH - 12
      );

      // Background furnace centered above the puzzle area.
      const furnaceAvailableH = Math.max(112, puzzleY - topBeamH + 14);
      const furnaceW = clamp(puzzleW * 0.56, 150, 320);
      const furnaceH = clamp(furnaceAvailableH * 1.05, 130, 240);
      const furnaceX = (width - furnaceW) * 0.5;
      const furnaceY = Math.max(topBeamH - 6, puzzleY - furnaceH * 0.88);
      const mouthWidth = furnaceW * 0.52;
      const mouthHeight = furnaceH * 0.44;
      const mouthCenterX = width * 0.5;
      const mouthBottomY = furnaceY + furnaceH * 0.86;

      // Bellows positioned immediately left of the furnace, feeding its firebox.
      const bellowsW = clamp(furnaceW * 0.48, 76, 146);
      const bellowsH = clamp(furnaceH * 0.44, 54, 102);
      const bellowsX = Math.max(pillarW + 16, furnaceX - bellowsW - clamp(width * 0.018, 12, 28));
      const bellowsY = furnaceY + furnaceH * 0.34;

      return {
        width,
        height,
        compact,
        topBeamH,
        pillarW,
        floorY,
        puzzle: {
          x: puzzleX,
          y: puzzleY,
          width: puzzleW,
          height: puzzleH,
          centerX: puzzleX + puzzleW * 0.5,
          centerY: puzzleY + puzzleH * 0.5,
        },
        furnace: {
          x: furnaceX,
          y: furnaceY,
          width: furnaceW,
          height: furnaceH,
          mouthCenterX,
          mouthBottomY,
          mouthWidth,
          mouthHeight,
        },
        bellows: {
          x: bellowsX,
          y: bellowsY,
          width: bellowsW,
          height: bellowsH,
        },
      };
    }

    /**
     * Rebuilds the offscreen static background canvas only when dimensions or DPR change.
     */
    ensureStaticBackground(layout, dpr) {
      const key = `${layout.width}x${layout.height}@${dpr}`;
      if (this.staticCache.key === key) {
        return;
      }

      const offCanvas = this.staticCache.canvas;
      offCanvas.width = Math.floor(layout.width * dpr);
      offCanvas.height = Math.floor(layout.height * dpr);
      const offCtx = offCanvas.getContext('2d');
      offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Layer 1: Far stone walls, recessed fantasy arches, and brick floor.
      this.renderStaticStoneWalls(offCtx, layout);
      this.renderStaticBrickFloor(offCtx, layout);

      // Layer 2: Mid-ground beams, pillars, hanging wall tools, metal objects, and furnace shell.
      this.renderStaticArchitecture(offCtx, layout);
      this.renderStaticHangingProps(offCtx, layout);
      this.renderStaticFurnaceBody(offCtx, layout);

      this.staticCache.key = key;
    }

    render(ctx, width, height, dpr, elapsedSeconds, draftRatio = 1) {
      const layout = this.computeLayout(width, height);
      this.ensureStaticBackground(layout, dpr);
      const charcoalDraft = clamp(draftRatio, 0, 1);
      const warningLevel = clamp((0.18 - charcoalDraft) / 0.18, 0, 1);

      const bellowsCycle = this.reducedMotion ? 0.5 : Math.sin(elapsedSeconds * 1.15);
      const bellowsCompression = (bellowsCycle + 1) * 0.5;
      const flicker = this.reducedMotion
        ? 0.94
        : 0.91 +
          Math.sin(elapsedSeconds * 5.2) * 0.045 +
          Math.sin(elapsedSeconds * 11.7) * 0.03 +
          bellowsCompression * 0.04;
      const dyingFlicker =
        warningLevel > 0 && !this.reducedMotion
          ? 0.72 + warningLevel * (0.14 + Math.sin(elapsedSeconds * 18) * 0.14)
          : 1;
      const fireFlicker = flicker * (0.62 + charcoalDraft * 0.38) * dyingFlicker;
      const lightOutput =
        (0.12 + 0.88 * Math.pow(charcoalDraft, 1.25)) * dyingFlicker;

      // Blit cached static stone walls, brick floor, beams, wall props, and furnace shell.
      ctx.drawImage(this.staticCache.canvas, 0, 0, width, height);

      // Dynamic Layer 2b: Warm flickering forge light wash & animated bellows + firebox.
      ctx.save();
      ctx.globalAlpha = lightOutput;
      this.renderDynamicForgeLight(ctx, layout, fireFlicker);
      this.renderFurnaceFire(ctx, layout, elapsedSeconds, fireFlicker, charcoalDraft);
      ctx.restore();
      this.renderAnimatedBellows(ctx, layout, bellowsCompression, elapsedSeconds);

      // Dynamic Layer 3: Subtle rising smoke wisps and small glowing embers.
      if (this.particlesEnabled) {
        this.smoke.render(ctx, layout.furnace, elapsedSeconds, charcoalDraft);
        this.embers.render(ctx, layout.furnace, layout, elapsedSeconds, charcoalDraft, warningLevel);
        this.dust.render(ctx, width, height, elapsedSeconds);
      }

      // Dynamic Layer 4: Foreground workshop equipment, central puzzle area, and vignette.
      ctx.save();
      ctx.globalAlpha = 0.3 + lightOutput * 0.7;
      this.renderForegroundEquipment(ctx, layout, elapsedSeconds, fireFlicker);
      this.renderPuzzleArea(ctx, layout, fireFlicker);
      ctx.restore();
      this.renderHeaderPlaque(ctx, layout);
      this.renderVignette(ctx, layout);
    }

    /**
     * Layer 1A: Detailed fantasy stone walls with varied masonry blocks, beveled
     * highlights, recessed stone arch niches, and soot shading toward the rafters.
     */
    renderStaticStoneWalls(ctx, layout) {
      const { width, floorY, topBeamH, pillarW, compact } = layout;

      // Base charcoal mortar backdrop.
      const wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
      wallGrad.addColorStop(0, '#090708');
      wallGrad.addColorStop(0.55, '#120e10');
      wallGrad.addColorStop(1, '#1a110d');
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, width, floorY);

      // Staggered chiseled stone masonry blocks.
      const stoneW = clamp(width * 0.068, 52, 92);
      const stoneH = clamp(floorY * 0.068, 26, 42);
      const rows = Math.ceil(floorY / stoneH);
      const cols = Math.ceil(width / stoneW) + 1;

      const stoneShades = ['#171315', '#1b1618', '#141113', '#201a1c', '#181415'];

      for (let row = 0; row < rows; row += 1) {
        const y = row * stoneH;
        const offset = (row % 2) * (stoneW * 0.48);

        for (let col = -1; col < cols; col += 1) {
          const h = tileHash(row, col, 1);
          const wJitter = (h - 0.5) * 6;
          const x = col * stoneW + offset + wJitter;
          const shadeIndex = Math.floor(tileHash(row, col, 2) * stoneShades.length);

          ctx.fillStyle = stoneShades[shadeIndex];
          roundedRectPath(ctx, x + 2, y + 2, stoneW - 4, stoneH - 4, 4);
          ctx.fill();

          // Subtle chiseled top-edge highlight and bottom shadow.
          ctx.fillStyle = 'rgba(255, 224, 198, 0.03)';
          ctx.fillRect(x + 4, y + 2.5, stoneW - 8, 1.5);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
          ctx.fillRect(x + 3, y + stoneH - 3.5, stoneW - 6, 1.8);

          // Occasional stone crack detail.
          if (tileHash(row, col, 3) > 0.84) {
            ctx.strokeStyle = 'rgba(8, 6, 7, 0.55)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x + stoneW * 0.35, y + 4);
            ctx.lineTo(x + stoneW * 0.44, y + stoneH * 0.52);
            ctx.lineTo(x + stoneW * 0.38, y + stoneH - 5);
            ctx.stroke();
          }
        }
      }

      // Recessed fantasy stone arch alcoves flanking the room on desktop/tablet widths.
      if (!compact) {
        const alcoveW = clamp(width * 0.16, 120, 210);
        const alcoveH = clamp(floorY * 0.54, 210, 340);
        const alcoveTopY = topBeamH + floorY * 0.08;
        const leftAlcoveX = pillarW + (layout.puzzle.x - pillarW - alcoveW) * 0.42;
        const rightAlcoveX =
          layout.puzzle.x +
          layout.puzzle.width +
          (width - pillarW - (layout.puzzle.x + layout.puzzle.width) - alcoveW) * 0.58;

        this.drawRecessedStoneArch(ctx, leftAlcoveX, alcoveTopY, alcoveW, alcoveH);
        this.drawRecessedStoneArch(ctx, rightAlcoveX, alcoveTopY, alcoveW, alcoveH);
      }

      // Stone baseboard plinth separating walls from the brick floor.
      const plinthH = 14;
      ctx.fillStyle = PALETTE.charcoalMid;
      ctx.fillRect(0, floorY - plinthH, width, plinthH);
      ctx.fillStyle = 'rgba(255, 200, 150, 0.06)';
      ctx.fillRect(0, floorY - plinthH, width, 2);
      ctx.fillStyle = PALETTE.charcoalDeep;
      ctx.fillRect(0, floorY - 3, width, 3);

      // Upper ceiling soot shadow gradient.
      const sootGrad = ctx.createLinearGradient(0, topBeamH, 0, topBeamH + 110);
      sootGrad.addColorStop(0, 'rgba(6, 5, 6, 0.72)');
      sootGrad.addColorStop(1, 'rgba(6, 5, 6, 0)');
      ctx.fillStyle = sootGrad;
      ctx.fillRect(0, topBeamH, width, 110);
    }

    drawRecessedStoneArch(ctx, x, y, width, height) {
      const archR = width * 0.5;
      const springY = y + archR;

      ctx.save();
      // Deep inner alcove shadow.
      ctx.beginPath();
      ctx.arc(x + archR, springY, archR, Math.PI, 0);
      ctx.lineTo(x + width, y + height);
      ctx.lineTo(x, y + height);
      ctx.closePath();

      const alcoveGrad = ctx.createLinearGradient(0, y, 0, y + height);
      alcoveGrad.addColorStop(0, 'rgba(8, 6, 7, 0.72)');
      alcoveGrad.addColorStop(1, 'rgba(14, 10, 11, 0.42)');
      ctx.fillStyle = alcoveGrad;
      ctx.fill();

      // Stone arch border ring.
      ctx.strokeStyle = PALETTE.charcoalLight;
      ctx.lineWidth = 6;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 190, 130, 0.06)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x + archR, springY, archR + 3, Math.PI, 0);
      ctx.stroke();
      ctx.restore();
    }

    /**
     * Layer 1B: Weathered staggered brick floor with charcoal/dark-brown clay tones,
     * recessed mortar lines, and subtle foreground perspective depth.
     */
    renderStaticBrickFloor(ctx, layout) {
      const { width, height, floorY } = layout;
      const floorH = height - floorY;

      // Dark mortar bed.
      const mortarGrad = ctx.createLinearGradient(0, floorY, 0, height);
      mortarGrad.addColorStop(0, '#0e0908');
      mortarGrad.addColorStop(1, '#070505');
      ctx.fillStyle = mortarGrad;
      ctx.fillRect(0, floorY, width, floorH);

      const brickShades = [
        PALETTE.brickDark,
        PALETTE.brickMid,
        PALETTE.brickWarm,
        '#231511',
        PALETTE.brickHighlight,
      ];

      let cursorY = floorY + 2;
      let rowIndex = 0;

      while (cursorY < height) {
        const depthT = (cursorY - floorY) / Math.max(1, floorH);
        const rowH = Math.round(13 + depthT * 11);
        const brickW = Math.round(44 + depthT * 26);
        const stagger = (rowIndex % 2) * (brickW * 0.5);
        const cols = Math.ceil(width / brickW) + 2;

        for (let col = -1; col < cols; col += 1) {
          const h1 = tileHash(rowIndex, col, 11);
          const h2 = tileHash(rowIndex, col, 17);
          const bx = col * brickW + stagger + (h1 - 0.5) * 4;
          const shade = brickShades[Math.floor(h2 * brickShades.length)];

          ctx.fillStyle = shade;
          roundedRectPath(ctx, bx + 1.5, cursorY + 1, brickW - 3, rowH - 2.5, 2.5);
          ctx.fill();

          // Warm top bevel & dark bottom edge for crisp 2D brick relief.
          ctx.fillStyle = 'rgba(223, 139, 83, 0.06)';
          ctx.fillRect(bx + 3, cursorY + 1.5, brickW - 6, 1.4);

          ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
          ctx.fillRect(bx + 2, cursorY + rowH - 2.5, brickW - 4, 1.5);
        }

        cursorY += rowH;
        rowIndex += 1;
      }
    }

    /**
     * Layer 2A: Dark timber pillars, overhead beams, rafters, and copper gussets.
     */
    renderStaticArchitecture(ctx, layout) {
      const { width, height, topBeamH, pillarW } = layout;

      // Left and right dark-brown support pillars.
      this.drawTimberPillar(ctx, 0, 0, pillarW, height);
      this.drawTimberPillar(ctx, width - pillarW, 0, pillarW, height);

      // Overhead dark-brown timber ceiling beam.
      const beamGrad = ctx.createLinearGradient(0, 0, 0, topBeamH);
      beamGrad.addColorStop(0, PALETTE.brownDeep);
      beamGrad.addColorStop(0.7, PALETTE.brownMid);
      beamGrad.addColorStop(1, PALETTE.brownDark);
      ctx.fillStyle = beamGrad;
      ctx.fillRect(0, 0, width, topBeamH);

      // Horizontal copper edge strip & rivets along the overhead beam.
      ctx.fillStyle = 'rgba(223, 139, 83, 0.18)';
      ctx.fillRect(0, topBeamH - 2, width, 2);

      // Corner copper gusset brackets.
      this.drawCornerBracket(ctx, pillarW, topBeamH, 1, 1);
      this.drawCornerBracket(ctx, width - pillarW, topBeamH, -1, 1);
    }

    drawTimberPillar(ctx, x, y, width, height) {
      const grad = ctx.createLinearGradient(x, 0, x + width, 0);
      grad.addColorStop(0, PALETTE.brownDeep);
      grad.addColorStop(0.45, PALETTE.brownMid);
      grad.addColorStop(1, PALETTE.brownDeep);
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, width, height);

      ctx.strokeStyle = 'rgba(12, 10, 11, 0.45)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 2; i += 1) {
        const gx = x + (width * i) / 3;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx, y + height);
        ctx.stroke();
      }

      // Iron/copper strap bands binding the timber pillars.
      for (const bandY of [height * 0.28, height * 0.68]) {
        ctx.fillStyle = PALETTE.charcoalMid;
        ctx.fillRect(x, bandY, width, 8);
        ctx.fillStyle = PALETTE.copperDark;
        ctx.fillRect(x + 2, bandY + 1.5, width - 4, 2);
        drawRivet(ctx, x + width * 0.5, bandY + 4, 1.8);
      }
    }

    drawCornerBracket(ctx, originX, originY, dirX, dirY) {
      const size = 28;
      ctx.save();
      ctx.fillStyle = PALETTE.copperDark;
      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.lineTo(originX + size * dirX, originY);
      ctx.lineTo(originX, originY + size * dirY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = PALETTE.copperLight;
      ctx.lineWidth = 1;
      ctx.stroke();

      drawRivet(ctx, originX + 8 * dirX, originY + 8 * dirY, 2);
      ctx.restore();
    }

    /**
     * Layer 2B: Hanging blacksmith tools and forged metal objects mounted on
     * walls and suspended from the overhead beams.
     */
    renderStaticHangingProps(ctx, layout) {
      const { width, height, compact, pillarW, topBeamH, puzzle } = layout;
      const leftSpace = puzzle.x - pillarW;
      const rightSpace = width - pillarW - (puzzle.x + puzzle.width);
      const scale = compact ? clamp(width / 620, 0.58, 0.82) : clamp(width / 1280, 0.78, 1.15);

      // Left wall tool rack (hammer, tongs, rasp, hanging horseshoe).
      if (!compact || leftSpace > 44) {
        const rackX = pillarW + Math.max(16, leftSpace * 0.12);
        const rackY = topBeamH + height * 0.16;
        this.drawLeftToolRack(ctx, rackX, rackY, scale * 0.92);
      }

      // Right wall hanging tools & metal objects (shears, forged ring, ladle, metal bar).
      if (!compact && rightSpace > 120) {
        const rightRackX = puzzle.x + puzzle.width + rightSpace * 0.48;
        const rightRackY = topBeamH + height * 0.13;
        this.drawRightHangingMetalRack(ctx, rightRackX, rightRackY, scale * 0.92);
      }

      // Hanging iron chains and forged metal objects from the ceiling beam.
      if (!compact) {
        const leftChainX = pillarW + leftSpace * 0.72;
        this.drawHangingMetalCluster(ctx, leftChainX, topBeamH, scale, 'ring');

        const rightChainX = puzzle.x + puzzle.width + rightSpace * 0.18;
        this.drawHangingMetalCluster(ctx, rightChainX, topBeamH, scale, 'ladle');
      }
    }

    drawLeftToolRack(ctx, x, y, scale) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);

      const rackW = 128;
      const rackH = 14;

      // Drop shadow on stone wall.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      roundedRectPath(ctx, 2, 4, rackW, rackH, 3);
      ctx.fill();

      // Dark brown wooden mounting bar.
      ctx.fillStyle = PALETTE.brownDark;
      roundedRectPath(ctx, 0, 0, rackW, rackH, 3);
      ctx.fill();
      ctx.strokeStyle = PALETTE.brownHighlight;
      ctx.lineWidth = 1;
      ctx.stroke();

      drawRivet(ctx, 9, 7, 2.2);
      drawRivet(ctx, rackW - 9, 7, 2.2);

      // 1. Cross-peen blacksmith hammer.
      ctx.fillStyle = PALETTE.brownLight;
      ctx.fillRect(21, 6, 6, 66);
      ctx.fillStyle = PALETTE.charcoalLight;
      roundedRectPath(ctx, 10, 2, 28, 12, 3);
      ctx.fill();
      ctx.fillStyle = PALETTE.copperLight;
      ctx.fillRect(11, 3, 26, 2);

      // 2. Long forging tongs.
      ctx.strokeStyle = PALETTE.charcoalRim;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(51, 8);
      ctx.lineTo(56, 32);
      ctx.lineTo(51, 74);
      ctx.moveTo(61, 8);
      ctx.lineTo(56, 32);
      ctx.lineTo(61, 74);
      ctx.stroke();
      drawRivet(ctx, 56, 32, 2.4, PALETTE.copperMid);

      // 3. Metal rasp / file.
      ctx.fillStyle = PALETTE.copperDark;
      roundedRectPath(ctx, 79, 6, 7, 18, 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.charcoalLight;
      ctx.fillRect(80, 24, 5, 42);
      ctx.strokeStyle = PALETTE.charcoalRim;
      ctx.lineWidth = 1;
      for (let fy = 28; fy < 62; fy += 5) {
        ctx.beginPath();
        ctx.moveTo(80, fy);
        ctx.lineTo(85, fy + 2);
        ctx.stroke();
      }

      // 4. Forged iron horseshoe hanging on copper peg.
      drawRivet(ctx, 108, 7, 2.4, PALETTE.copperMid);
      ctx.strokeStyle = PALETTE.charcoalRim;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(108, 22, 11, Math.PI * 0.2, Math.PI * 0.8, true);
      ctx.stroke();

      ctx.restore();
    }

    drawRightHangingMetalRack(ctx, centerX, y, scale) {
      ctx.save();
      ctx.translate(centerX, y);
      ctx.scale(scale, scale);

      const rackW = 122;
      const rackH = 13;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      roundedRectPath(ctx, -rackW * 0.5 + 2, 4, rackW, rackH, 3);
      ctx.fill();

      ctx.fillStyle = PALETTE.brownDark;
      roundedRectPath(ctx, -rackW * 0.5, 0, rackW, rackH, 3);
      ctx.fill();
      ctx.strokeStyle = PALETTE.brownHighlight;
      ctx.lineWidth = 1;
      ctx.stroke();

      drawRivet(ctx, -rackW * 0.5 + 9, 6.5, 2.1);
      drawRivet(ctx, rackW * 0.5 - 9, 6.5, 2.1);

      // Hanging heavy metal pincers.
      ctx.strokeStyle = PALETTE.charcoalRim;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-36, 9);
      ctx.quadraticCurveTo(-44, 18, -32, 27);
      ctx.lineTo(-37, 66);
      ctx.moveTo(-26, 9);
      ctx.quadraticCurveTo(-18, 18, -32, 27);
      ctx.lineTo(-27, 66);
      ctx.stroke();
      drawRivet(ctx, -32, 27, 2.3, PALETTE.copperMid);

      // Hanging forged copper medallion / gear plate.
      drawRivet(ctx, 2, 7, 2.2);
      ctx.strokeStyle = PALETTE.copperMid;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(2, 7);
      ctx.lineTo(2, 22);
      ctx.stroke();

      ctx.fillStyle = PALETTE.copperDark;
      ctx.beginPath();
      ctx.arc(2, 34, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.copperLight;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = PALETTE.charcoalDark;
      ctx.beginPath();
      ctx.arc(2, 34, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Hanging iron pry-bar / chisel.
      drawRivet(ctx, 36, 7, 2.2);
      ctx.fillStyle = PALETTE.charcoalLight;
      roundedRectPath(ctx, 33, 9, 6, 52, 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.copperMid;
      ctx.fillRect(32, 20, 8, 5);

      ctx.restore();
    }

    drawHangingMetalCluster(ctx, x, ceilingY, scale, kind) {
      ctx.save();
      ctx.translate(x, ceilingY);
      ctx.scale(scale, scale);

      const chainLinks = kind === 'ring' ? 5 : 7;
      const linkH = 7;

      // Suspended iron chain links.
      ctx.strokeStyle = PALETTE.charcoalRim;
      ctx.lineWidth = 2;
      for (let i = 0; i < chainLinks; i += 1) {
        const ly = i * (linkH - 1.5);
        ctx.beginPath();
        ctx.ellipse(0, ly + linkH * 0.5, 3, linkH * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const endY = chainLinks * (linkH - 1.5);

      if (kind === 'ring') {
        // Forged iron hook & heavy metal ring.
        ctx.strokeStyle = PALETTE.copperMid;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, endY + 12, 11, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Hanging iron/copper casting ladle.
        ctx.fillStyle = PALETTE.charcoalRim;
        ctx.fillRect(-1.5, endY, 3, 28);
        ctx.fillStyle = PALETTE.copperDark;
        ctx.beginPath();
        ctx.arc(0, endY + 32, 9, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = PALETTE.copperLight;
        ctx.fillRect(-9, endY + 30.5, 18, 2);
      }

      ctx.restore();
    }

    /**
     * Layer 2C: Static masonry chimney, copper straps, and furnace stone shell.
     */
    renderStaticFurnaceBody(ctx, layout) {
      const { x, y, width, height, mouthCenterX, mouthBottomY, mouthWidth, mouthHeight } =
        layout.furnace;

      ctx.save();

      // Tapered chimney hood extending up into the rafters.
      const chimneyTopW = width * 0.54;
      const chimneyBaseW = width * 0.88;
      const chimneyJoinY = y + height * 0.34;
      const hoodGrad = ctx.createLinearGradient(x, y, x + width, y);
      hoodGrad.addColorStop(0, PALETTE.charcoalDeep);
      hoodGrad.addColorStop(0.5, PALETTE.charcoalMid);
      hoodGrad.addColorStop(1, PALETTE.charcoalDeep);
      ctx.fillStyle = hoodGrad;
      ctx.beginPath();
      ctx.moveTo(mouthCenterX - chimneyTopW * 0.5, 0);
      ctx.lineTo(mouthCenterX + chimneyTopW * 0.5, 0);
      ctx.lineTo(mouthCenterX + chimneyBaseW * 0.5, chimneyJoinY);
      ctx.lineTo(mouthCenterX - chimneyBaseW * 0.5, chimneyJoinY);
      ctx.closePath();
      ctx.fill();

      // Copper reinforcement strap across the chimney hood.
      const strapY = Math.max(layout.topBeamH + 6, y + height * 0.12);
      const strapW = chimneyTopW * 1.14;
      ctx.fillStyle = PALETTE.copperDark;
      ctx.fillRect(mouthCenterX - strapW * 0.5, strapY, strapW, 8);
      ctx.fillStyle = PALETTE.copperLight;
      ctx.fillRect(mouthCenterX - strapW * 0.5, strapY + 1, strapW, 2);
      drawRivet(ctx, mouthCenterX - strapW * 0.42, strapY + 4, 2);
      drawRivet(ctx, mouthCenterX + strapW * 0.42, strapY + 4, 2);

      // Main charcoal masonry furnace body.
      const bodyGrad = ctx.createLinearGradient(x, chimneyJoinY, x, y + height);
      bodyGrad.addColorStop(0, PALETTE.charcoalMid);
      bodyGrad.addColorStop(0.7, PALETTE.charcoalDark);
      bodyGrad.addColorStop(1, PALETTE.charcoalDeep);
      ctx.fillStyle = bodyGrad;
      roundedRectPath(ctx, x, chimneyJoinY - 6, width, height - (chimneyJoinY - y) + 6, 12);
      ctx.fill();

      ctx.strokeStyle = PALETTE.charcoalRim;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Decorative masonry lines on furnace body.
      ctx.strokeStyle = 'rgba(10, 8, 9, 0.55)';
      ctx.lineWidth = 1.2;
      for (const rowFrac of [0.5, 0.68]) {
        const ry = y + height * rowFrac;
        ctx.beginPath();
        ctx.moveTo(x + 8, ry);
        ctx.lineTo(x + width - 8, ry);
        ctx.stroke();
      }

      // Copper cornice trim across furnace shoulder.
      ctx.fillStyle = PALETTE.copperMid;
      roundedRectPath(ctx, x - 6, chimneyJoinY - 8, width + 12, 9, 4);
      ctx.fill();
      ctx.fillStyle = PALETTE.copperBright;
      ctx.fillRect(x, chimneyJoinY - 7, width, 1.5);

      // Stone arch voussoir ring around firebox opening.
      const archRadius = mouthWidth * 0.5;
      const archTopY = mouthBottomY - mouthHeight;
      const springY = archTopY + archRadius * 0.85;

      ctx.fillStyle = PALETTE.charcoalLight;
      ctx.beginPath();
      ctx.arc(mouthCenterX, springY, archRadius + 11, Math.PI, 0);
      ctx.lineTo(mouthCenterX + archRadius + 11, mouthBottomY + 2);
      ctx.lineTo(mouthCenterX - archRadius - 11, mouthBottomY + 2);
      ctx.closePath();
      ctx.fill();

      // Hearth sill ledge.
      ctx.fillStyle = PALETTE.charcoalLight;
      roundedRectPath(
        ctx,
        mouthCenterX - archRadius - 16,
        mouthBottomY - 2,
        mouthWidth + 32,
        10,
        3
      );
      ctx.fill();

      ctx.restore();
    }

    /**
     * Dynamic warm light cast from the glowing furnace across stone walls and brick floor.
     */
    renderDynamicForgeLight(ctx, layout, flicker) {
      const { width, height, floorY, furnace } = layout;

      ctx.save();
      const glowRadius = Math.max(width, height) * 0.58;
      const forgeWash = ctx.createRadialGradient(
        furnace.mouthCenterX,
        furnace.mouthBottomY - furnace.mouthHeight * 0.3,
        14,
        furnace.mouthCenterX,
        furnace.mouthBottomY,
        glowRadius
      );
      forgeWash.addColorStop(0, `rgba(255, 130, 38, ${(0.26 * flicker).toFixed(3)})`);
      forgeWash.addColorStop(0.36, `rgba(191, 104, 54, ${(0.12 * flicker).toFixed(3)})`);
      forgeWash.addColorStop(1, 'rgba(12, 10, 11, 0)');
      ctx.fillStyle = forgeWash;
      ctx.fillRect(0, 0, width, floorY);

      // Warm floor reflection bouncing across the foreground brick floor.
      const floorGlow = ctx.createRadialGradient(
        width * 0.5,
        floorY + 14,
        10,
        width * 0.5,
        floorY + 14,
        width * 0.45
      );
      floorGlow.addColorStop(0, `rgba(255, 118, 36, ${(0.2 * flicker).toFixed(3)})`);
      floorGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = floorGlow;
      ctx.fillRect(0, floorY, width, height - floorY);
      ctx.restore();
    }

    /**
     * Animated fantasy blacksmith bellows feeding air via a copper tuyere pipe
     * into the left side of the furnace.
     */
    renderAnimatedBellows(ctx, layout, compression, _time) {
      const { bellows, furnace } = layout;
      const { x, y, width, height } = bellows;

      ctx.save();

      // Copper tuyere nozzle & angled air pipe connecting bellows to the furnace.
      const nozzleX = x + width * 0.88;
      const nozzleY = y + height * 0.52;
      const targetX = furnace.x + 10;
      const targetY = furnace.mouthBottomY - furnace.mouthHeight * 0.24;

      ctx.strokeStyle = PALETTE.copperDark;
      ctx.lineWidth = clamp(height * 0.14, 7, 13);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(nozzleX, nozzleY);
      ctx.lineTo(targetX, targetY);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.copperLight;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(nozzleX, nozzleY - 2);
      ctx.lineTo(targetX, targetY - 2);
      ctx.stroke();

      // Timber mounting post behind bellows.
      ctx.fillStyle = PALETTE.brownDeep;
      ctx.fillRect(x + width * 0.14, y - height * 0.18, 10, height * 1.38);

      // Breathing offset for top paddle and pleated leather folds.
      const breatheOffset = (0.5 - compression) * (height * 0.14);
      const topLeftY = y + breatheOffset;
      const bottomLeftY = y + height - breatheOffset * 0.35;
      const tipX = x + width * 0.92;
      const tipY = nozzleY;

      // Pleated leather accordion chamber.
      const leatherGrad = ctx.createLinearGradient(x, topLeftY, x, bottomLeftY);
      leatherGrad.addColorStop(0, '#2a1b17');
      leatherGrad.addColorStop(0.5, '#1d1210');
      leatherGrad.addColorStop(1, '#140c0b');
      ctx.fillStyle = leatherGrad;

      ctx.beginPath();
      ctx.moveTo(x + width * 0.1, topLeftY + 5);
      ctx.lineTo(tipX, tipY - 5);
      ctx.lineTo(tipX, tipY + 5);
      ctx.lineTo(x + width * 0.1, bottomLeftY - 5);
      ctx.closePath();
      ctx.fill();

      // Pleat rib creases across leather body.
      ctx.strokeStyle = 'rgba(223, 139, 83, 0.18)';
      ctx.lineWidth = 1.2;
      const ribs = 4;
      for (let i = 1; i <= ribs; i += 1) {
        const t = i / (ribs + 1);
        const rx = x + width * (0.1 + t * 0.76);
        const topRibY = topLeftY + 5 + t * (tipY - 5 - (topLeftY + 5));
        const botRibY = bottomLeftY - 5 + t * (tipY + 5 - (bottomLeftY - 5));
        ctx.beginPath();
        ctx.moveTo(rx, topRibY);
        ctx.lineTo(rx - 4, (topRibY + botRibY) * 0.5);
        ctx.lineTo(rx, botRibY);
        ctx.stroke();
      }

      // Top and bottom dark-brown oak paddles with copper tips.
      ctx.strokeStyle = PALETTE.brownMid;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, topLeftY);
      ctx.lineTo(tipX, tipY - 5);
      ctx.moveTo(x, bottomLeftY);
      ctx.lineTo(tipX, tipY + 5);
      ctx.stroke();

      // Copper nozzle collar at tip.
      ctx.fillStyle = PALETTE.copperMid;
      roundedRectPath(ctx, tipX - 8, tipY - 8, 15, 16, 4);
      ctx.fill();
      drawRivet(ctx, tipX - 1, tipY, 1.8, PALETTE.copperBright);

      // Hanging pull-chain & wooden handle on left end of top paddle.
      const handleX = x + 4;
      ctx.strokeStyle = PALETTE.charcoalRim;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(handleX, topLeftY);
      ctx.lineTo(handleX, topLeftY + height * 0.58);
      ctx.stroke();

      ctx.fillStyle = PALETTE.brownLight;
      roundedRectPath(ctx, handleX - 4, topLeftY + height * 0.56, 8, 14, 3);
      ctx.fill();

      ctx.restore();
    }

    /**
     * Animated furnace fire, glowing coals, arch rim glow, and bloom.
     */
    renderFurnaceFire(ctx, layout, time, flicker, draftRatio) {
      const { mouthCenterX, mouthBottomY, mouthWidth, mouthHeight } = layout.furnace;
      const archRadius = mouthWidth * 0.5;
      const archTopY = mouthBottomY - mouthHeight;
      const springY = archTopY + archRadius * 0.85;

      ctx.save();

      // Clip to firebox arch opening.
      ctx.save();
      ctx.beginPath();
      ctx.arc(mouthCenterX, springY, archRadius, Math.PI, 0);
      ctx.lineTo(mouthCenterX + archRadius, mouthBottomY);
      ctx.lineTo(mouthCenterX - archRadius, mouthBottomY);
      ctx.closePath();
      ctx.clip();

      const fireBg = ctx.createRadialGradient(
        mouthCenterX,
        mouthBottomY - 4,
        4,
        mouthCenterX,
        mouthBottomY - mouthHeight * 0.35,
        mouthHeight * 1.15
      );
      fireBg.addColorStop(0, PALETTE.cinderCore);
      fireBg.addColorStop(0.32, PALETTE.amberGlow);
      fireBg.addColorStop(0.62, PALETTE.orangeMid);
      fireBg.addColorStop(0.88, PALETTE.orangeDeep);
      fireBg.addColorStop(1, '#260a04');
      ctx.fillStyle = fireBg;
      ctx.fillRect(
        mouthCenterX - archRadius - 2,
        archTopY - 6,
        mouthWidth + 4,
        mouthHeight + 10
      );

      // Animated layered flame tongues.
      const flameCount = 5;
      for (let i = 0; i < flameCount; i += 1) {
        const ratio = i / (flameCount - 1) - 0.5;
        const baseX = mouthCenterX + ratio * mouthWidth * 0.58;
        const sway = Math.sin(time * (4.2 + i * 0.7) + i * 1.4) * 5;
        const tongueH =
          mouthHeight *
          (0.6 - Math.abs(ratio) * 0.24) *
          (0.9 + Math.sin(time * 7 + i) * 0.1) *
          flicker *
          (0.2 + draftRatio * 0.8);
        const tongueW = mouthWidth * 0.19;

        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 150, 0.85)' : 'rgba(255, 145, 52, 0.85)';
        ctx.beginPath();
        ctx.moveTo(baseX - tongueW, mouthBottomY);
        ctx.quadraticCurveTo(
          baseX - tongueW * 0.35,
          mouthBottomY - tongueH * 0.55,
          baseX + sway,
          mouthBottomY - tongueH
        );
        ctx.quadraticCurveTo(
          baseX + tongueW * 0.45,
          mouthBottomY - tongueH * 0.45,
          baseX + tongueW,
          mouthBottomY
        );
        ctx.closePath();
        ctx.fill();
      }

      // Glowing coal bed along hearth floor.
      for (let c = -4; c <= 4; c += 1) {
        const cx = mouthCenterX + c * (mouthWidth * 0.1);
        const cy = mouthBottomY - 3 - (Math.abs(c) % 2) * 3;
        ctx.fillStyle = c % 2 === 0 ? PALETTE.charcoalDeep : PALETTE.orangeDeep;
        ctx.beginPath();
        ctx.ellipse(cx, cy, mouthWidth * 0.08, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i += 1) {
        const progress = (time * (0.24 + i * 0.025) + i * 0.17) % 1;
        const sway = Math.sin(time * 2.4 + i * 1.7) * mouthWidth * 0.12;
        const x = mouthCenterX + (i - 3) * mouthWidth * 0.1 + sway;
        const y = mouthBottomY - 7 - progress * mouthHeight * 0.58;
        const alpha = (1 - progress) * (0.14 + draftRatio * 0.42);
        ctx.fillStyle = `rgba(255, ${Math.round(92 + progress * 96)}, 38, ${alpha.toFixed(3)})`;
        ctx.shadowColor = PALETTE.orangeBright;
        ctx.shadowBlur = 3 + draftRatio * 5;
        ctx.beginPath();
        ctx.arc(x, y, 1 + draftRatio * 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.restore();

      // Arch rim glow & hearth sill highlight.
      ctx.strokeStyle = `rgba(255, 148, 56, ${(0.68 * flicker).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(mouthCenterX, springY, archRadius, Math.PI, 0);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 165, 80, ${(0.45 * flicker).toFixed(3)})`;
      ctx.fillRect(mouthCenterX - archRadius - 8, mouthBottomY - 2, mouthWidth + 16, 2);

      // Soft radial bloom around the firebox mouth.
      ctx.globalCompositeOperation = 'lighter';
      const mouthBloom = ctx.createRadialGradient(
        mouthCenterX,
        mouthBottomY - mouthHeight * 0.35,
        4,
        mouthCenterX,
        mouthBottomY - mouthHeight * 0.35,
        mouthWidth * 1.15
      );
      mouthBloom.addColorStop(0, `rgba(255, 145, 56, ${(0.28 * flicker).toFixed(3)})`);
      mouthBloom.addColorStop(1, 'rgba(255, 90, 20, 0)');
      ctx.fillStyle = mouthBloom;
      ctx.beginPath();
      ctx.arc(
        mouthCenterX,
        mouthBottomY - mouthHeight * 0.35,
        mouthWidth * 1.15,
        0,
        Math.PI * 2
      );
      ctx.fill();

      ctx.restore();
    }

    /**
     * Layer 4A: Foreground workshop equipment framing the central puzzle area.
     */
    renderForegroundEquipment(ctx, layout, time, flicker) {
      const { width, height, compact, pillarW, topBeamH, floorY, puzzle } = layout;

      const leftSpace = puzzle.x - pillarW;
      const rightSpace = width - pillarW - (puzzle.x + puzzle.width);
      const scale = compact ? clamp(width / 620, 0.58, 0.82) : clamp(width / 1280, 0.78, 1.15);

      // Anvil on oak stump + coal bucket (left foreground).
      const anvilX = compact
        ? pillarW + Math.max(46, width * 0.14)
        : pillarW + leftSpace * 0.48;
      const anvilGroundY = compact ? floorY + 28 : floorY + 24;
      const smithX = Math.max(pillarW + 12 * scale, anvilX - 72 * scale);
      this.drawBlacksmith(ctx, smithX, anvilGroundY, scale, time, flicker);
      this.drawAnvilAndStump(ctx, anvilX, anvilGroundY, scale, flicker);

      if (!compact && leftSpace > 140) {
        this.drawCoalBucket(ctx, anvilX + 94 * scale, floorY + 16, scale * 0.9, flicker);
      }

      // Quench barrel (right foreground).
      const barrelX = compact
        ? width - pillarW - Math.max(44, width * 0.14)
        : puzzle.x + puzzle.width + rightSpace * 0.56;
      const barrelGroundY = compact ? floorY + 28 : floorY + 24;
      this.drawQuenchBarrel(ctx, barrelX, barrelGroundY, scale, time, flicker);

      // Ingot & copper gear shelf (mid-right wall).
      if (!compact && rightSpace > 110) {
        const shelfX = puzzle.x + puzzle.width + rightSpace * 0.48;
        const shelfY = topBeamH + height * 0.38;
        this.drawIngotShelf(ctx, shelfX, shelfY, scale * 0.95);
      }

      // Swaying hanging copper lantern (upper-right).
      const lanternX = compact
        ? width - pillarW - 42
        : puzzle.x + puzzle.width + rightSpace * 0.78;
      this.drawHangingLantern(ctx, lanternX, topBeamH, scale, time, flicker);
    }

    drawBlacksmith(ctx, centerX, groundY, scale, time, flicker) {
      const bob = this.reducedMotion ? 0 : Math.sin(time * 2.2) * 1.4;
      const hammerSwing = this.reducedMotion ? -0.3 : -0.3 + Math.sin(time * 2.2) * 0.12;

      ctx.save();
      ctx.translate(centerX, groundY + bob);
      ctx.scale(scale, scale);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.beginPath();
      ctx.ellipse(0, 1, 24, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#211716';
      roundedRectPath(ctx, -13, -31, 10, 28, 4);
      ctx.fill();
      roundedRectPath(ctx, 3, -31, 10, 28, 4);
      ctx.fill();
      ctx.fillStyle = PALETTE.copperDark;
      roundedRectPath(ctx, -14, -5, 12, 4, 2);
      ctx.fill();
      roundedRectPath(ctx, 2, -5, 12, 4, 2);
      ctx.fill();

      const coat = ctx.createLinearGradient(-18, -55, 17, -25);
      coat.addColorStop(0, '#75402a');
      coat.addColorStop(0.48, '#49271f');
      coat.addColorStop(1, '#28191a');
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.moveTo(-14, -50);
      ctx.quadraticCurveTo(-20, -44, -17, -26);
      ctx.lineTo(17, -26);
      ctx.quadraticCurveTo(20, -44, 13, -50);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 175, 91, ${(0.3 * flicker).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#a86a3e';
      ctx.beginPath();
      ctx.moveTo(-9, -49);
      ctx.lineTo(9, -49);
      ctx.lineTo(12, -25);
      ctx.lineTo(-12, -25);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#d19558';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.strokeStyle = '#38211c';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-12, -46);
      ctx.lineTo(-22, -34);
      ctx.stroke();
      ctx.fillStyle = '#c07a42';
      ctx.beginPath();
      ctx.arc(-22, -34, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(11, -45);
      ctx.rotate(hammerSwing);
      ctx.strokeStyle = '#6f402a';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(4, -15);
      ctx.stroke();
      ctx.fillStyle = '#c48a52';
      roundedRectPath(ctx, -3, -20, 15, 7, 2);
      ctx.fill();
      ctx.strokeStyle = '#e2b875';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#c9854c';
      ctx.beginPath();
      ctx.arc(0, -57, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38211d';
      ctx.beginPath();
      ctx.arc(1, -60, 11, Math.PI, Math.PI * 2);
      ctx.lineTo(12, -56);
      ctx.quadraticCurveTo(1, -51, -10, -56);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2c1a18';
      ctx.beginPath();
      ctx.moveTo(-13, -62);
      ctx.quadraticCurveTo(0, -68, 13, -61);
      ctx.lineTo(11, -58);
      ctx.quadraticCurveTo(0, -62, -12, -57);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 205, 132, 0.76)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(5, -57);
      ctx.lineTo(7, -56);
      ctx.stroke();

      ctx.restore();
    }

    drawAnvilAndStump(ctx, centerX, groundY, scale, flicker) {
      ctx.save();
      ctx.translate(centerX, groundY);
      ctx.scale(scale, scale);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 54, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      const stumpGrad = ctx.createLinearGradient(-34, 0, 34, 0);
      stumpGrad.addColorStop(0, PALETTE.brownDeep);
      stumpGrad.addColorStop(0.45, PALETTE.brownMid);
      stumpGrad.addColorStop(1, PALETTE.brownDeep);
      ctx.fillStyle = stumpGrad;
      ctx.beginPath();
      ctx.moveTo(-30, -56);
      ctx.lineTo(30, -56);
      ctx.lineTo(36, 0);
      ctx.lineTo(-36, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(12, 10, 11, 0.45)';
      ctx.lineWidth = 1.2;
      for (let gx = -20; gx <= 20; gx += 10) {
        ctx.beginPath();
        ctx.moveTo(gx, -54);
        ctx.lineTo(gx * 1.15, -2);
        ctx.stroke();
      }

      ctx.fillStyle = PALETTE.copperDark;
      ctx.fillRect(-33, -44, 66, 7);
      ctx.fillStyle = PALETTE.copperLight;
      ctx.fillRect(-33, -43, 66, 1.8);
      drawRivet(ctx, -20, -40.5, 1.8);
      drawRivet(ctx, 20, -40.5, 1.8);

      const anvilGrad = ctx.createLinearGradient(0, -104, 0, -54);
      anvilGrad.addColorStop(0, PALETTE.charcoalRim);
      anvilGrad.addColorStop(0.4, PALETTE.charcoalMid);
      anvilGrad.addColorStop(1, PALETTE.charcoalDeep);
      ctx.fillStyle = anvilGrad;

      ctx.beginPath();
      ctx.moveTo(-30, -54);
      ctx.lineTo(30, -54);
      ctx.lineTo(24, -66);
      ctx.lineTo(15, -68);
      ctx.quadraticCurveTo(14, -84, 34, -88);
      ctx.lineTo(34, -99);
      ctx.lineTo(-28, -99);
      ctx.quadraticCurveTo(-50, -98, -56, -90);
      ctx.quadraticCurveTo(-40, -84, -18, -82);
      ctx.quadraticCurveTo(-15, -70, -24, -66);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = `rgba(242, 178, 124, ${(0.65 * flicker).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-53, -91);
      ctx.quadraticCurveTo(-40, -98, -26, -98.5);
      ctx.lineTo(34, -98.5);
      ctx.stroke();

      ctx.restore();
    }

    drawCoalBucket(ctx, centerX, groundY, scale, flicker) {
      ctx.save();
      ctx.translate(centerX, groundY);
      ctx.scale(scale, scale);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.beginPath();
      ctx.ellipse(0, 1, 22, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.charcoalDeep;
      ctx.beginPath();
      ctx.arc(-5, -34, 8, 0, Math.PI * 2);
      ctx.arc(6, -33, 7, 0, Math.PI * 2);
      ctx.arc(0, -37, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 106, 26, ${(0.75 * flicker).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(-1, -34, 3.2, 0, Math.PI * 2);
      ctx.arc(6, -32, 2.2, 0, Math.PI * 2);
      ctx.fill();

      const bucketGrad = ctx.createLinearGradient(-18, 0, 18, 0);
      bucketGrad.addColorStop(0, PALETTE.charcoalDeep);
      bucketGrad.addColorStop(0.5, PALETTE.charcoalLight);
      bucketGrad.addColorStop(1, PALETTE.charcoalDeep);
      ctx.fillStyle = bucketGrad;
      ctx.beginPath();
      ctx.moveTo(-18, -32);
      ctx.lineTo(18, -32);
      ctx.lineTo(14, 0);
      ctx.lineTo(-14, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = PALETTE.copperMid;
      ctx.fillRect(-19, -34, 38, 4);

      ctx.restore();
    }

    drawQuenchBarrel(ctx, centerX, groundY, scale, time, flicker) {
      ctx.save();
      ctx.translate(centerX, groundY);
      ctx.scale(scale, scale);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 42, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      const barrelGrad = ctx.createLinearGradient(-34, 0, 34, 0);
      barrelGrad.addColorStop(0, PALETTE.brownDeep);
      barrelGrad.addColorStop(0.38, PALETTE.brownLight);
      barrelGrad.addColorStop(0.75, PALETTE.brownMid);
      barrelGrad.addColorStop(1, PALETTE.brownDeep);
      ctx.fillStyle = barrelGrad;

      ctx.beginPath();
      ctx.moveTo(-28, -74);
      ctx.lineTo(28, -74);
      ctx.quadraticCurveTo(37, -37, 29, 0);
      ctx.lineTo(-29, 0);
      ctx.quadraticCurveTo(-37, -37, -28, -74);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(12, 10, 11, 0.55)';
      ctx.lineWidth = 1.1;
      for (const sx of [-16, -5, 6, 17]) {
        ctx.beginPath();
        ctx.moveTo(sx, -72);
        ctx.quadraticCurveTo(sx * 1.22, -37, sx * 1.04, -1);
        ctx.stroke();
      }

      for (const bandY of [-60, -18]) {
        ctx.fillStyle = PALETTE.copperDark;
        ctx.fillRect(-33, bandY, 66, 7);
        ctx.fillStyle = PALETTE.copperLight;
        ctx.fillRect(-32, bandY + 1, 64, 2);
        drawRivet(ctx, -18, bandY + 3.5, 1.7);
        drawRivet(ctx, 18, bandY + 3.5, 1.7);
      }

      ctx.fillStyle = PALETTE.brownLight;
      ctx.beginPath();
      ctx.ellipse(0, -74, 29, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#14191c';
      ctx.beginPath();
      ctx.ellipse(0, -74, 24, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();

      const shimmer = 0.25 + Math.sin(time * 2.6) * 0.08;
      ctx.strokeStyle = `rgba(255, 148, 64, ${(shimmer * flicker).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(-4, -74, 13, 3, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

    drawIngotShelf(ctx, centerX, y, scale) {
      ctx.save();
      ctx.translate(centerX, y);
      ctx.scale(scale, scale);

      const shelfW = 112;
      const shelfH = 11;

      ctx.fillStyle = PALETTE.brownDeep;
      ctx.fillRect(-shelfW * 0.38, shelfH, 10, 18);
      ctx.fillRect(shelfW * 0.38 - 10, shelfH, 10, 18);

      const ingots = [
        { x: -38, y: 0 },
        { x: -8, y: 0 },
        { x: -23, y: -12 },
      ];
      for (const ingot of ingots) {
        ctx.fillStyle = PALETTE.copperDark;
        ctx.beginPath();
        ctx.moveTo(ingot.x - 13, ingot.y);
        ctx.lineTo(ingot.x + 13, ingot.y);
        ctx.lineTo(ingot.x + 10, ingot.y - 11);
        ctx.lineTo(ingot.x - 10, ingot.y - 11);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = PALETTE.copperLight;
        ctx.fillRect(ingot.x - 9, ingot.y - 11, 18, 2.5);
      }

      const cogX = 30;
      const cogY = -14;
      ctx.fillStyle = PALETTE.copperMid;
      for (let i = 0; i < 8; i += 1) {
        const angle = (i / 8) * Math.PI * 2;
        const rx = cogX + Math.cos(angle) * 14;
        const ry = cogY + Math.sin(angle) * 14;
        ctx.fillRect(rx - 2.5, ry - 2.5, 5, 5);
      }
      ctx.beginPath();
      ctx.arc(cogX, cogY, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.charcoalDark;
      ctx.beginPath();
      ctx.arc(cogX, cogY, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = PALETTE.brownMid;
      roundedRectPath(ctx, -shelfW * 0.5, 0, shelfW, shelfH, 3);
      ctx.fill();
      ctx.fillStyle = PALETTE.brownHighlight;
      ctx.fillRect(-shelfW * 0.5 + 2, 1, shelfW - 4, 2);

      ctx.restore();
    }

    drawHangingLantern(ctx, x, ceilingY, scale, time, flicker) {
      ctx.save();
      ctx.translate(x, ceilingY);
      ctx.scale(scale, scale);

      const swayAngle = Math.sin(time * 1.4) * 0.03;
      ctx.rotate(swayAngle);

      ctx.strokeStyle = PALETTE.charcoalRim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 42);
      ctx.stroke();

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(0, 64, 3, 0, 64, 62);
      glow.addColorStop(0, `rgba(255, 184, 92, ${(0.34 * flicker).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(255, 106, 26, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 64, 62, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = PALETTE.copperMid;
      ctx.beginPath();
      ctx.moveTo(-14, 48);
      ctx.lineTo(14, 48);
      ctx.lineTo(6, 40);
      ctx.lineTo(-6, 40);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = PALETTE.amberGlow;
      ctx.fillRect(-8, 48, 16, 24);
      ctx.fillStyle = PALETTE.cinderCore;
      ctx.beginPath();
      ctx.arc(0, 61, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = PALETTE.copperDeep;
      ctx.lineWidth = 2;
      ctx.strokeRect(-9, 48, 18, 24);
      ctx.beginPath();
      ctx.moveTo(0, 48);
      ctx.lineTo(0, 72);
      ctx.stroke();

      ctx.fillStyle = PALETTE.copperDark;
      roundedRectPath(ctx, -11, 72, 22, 6, 2);
      ctx.fill();

      ctx.restore();
    }

    /**
     * Layer 4B: Large central puzzle area frame (purely visual—no gameplay mechanics).
     */
    renderPuzzleArea(ctx, layout, flicker) {
      const { x, y, width, height, centerX, centerY } = layout.puzzle;

      ctx.save();

      // Deep drop shadow anchoring the puzzle table.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      roundedRectPath(ctx, x - 10, y + 12, width + 20, height + 14, 22);
      ctx.fill();

      // Outer dark-brown wood & charcoal cast casing.
      const frameGrad = ctx.createLinearGradient(x, y, x, y + height);
      frameGrad.addColorStop(0, PALETTE.brownLight);
      frameGrad.addColorStop(0.18, PALETTE.brownMid);
      frameGrad.addColorStop(0.85, PALETTE.brownDark);
      frameGrad.addColorStop(1, PALETTE.brownDeep);
      ctx.fillStyle = frameGrad;
      roundedRectPath(ctx, x, y, width, height, 18);
      ctx.fill();

      // Warm furnace rim highlight along frame edge.
      ctx.strokeStyle = `rgba(255, 162, 86, ${(0.55 * flicker).toFixed(3)})`;
      ctx.lineWidth = 2;
      roundedRectPath(ctx, x + 1, y + 1, width - 2, height - 2, 17);
      ctx.stroke();

      // Inner copper bezel ring.
      const bezelPad = clamp(width * 0.032, 10, 18);
      const bezelGrad = ctx.createLinearGradient(
        x + bezelPad,
        y + bezelPad,
        x + width - bezelPad,
        y + height - bezelPad
      );
      bezelGrad.addColorStop(0, PALETTE.copperLight);
      bezelGrad.addColorStop(0.5, PALETTE.copperDark);
      bezelGrad.addColorStop(1, PALETTE.copperDeep);
      ctx.fillStyle = bezelGrad;
      roundedRectPath(
        ctx,
        x + bezelPad,
        y + bezelPad,
        width - bezelPad * 2,
        height - bezelPad * 2,
        13
      );
      ctx.fill();

      // Recessed charcoal slate puzzle board surface.
      const innerPad = bezelPad + clamp(width * 0.018, 5, 9);
      const boardX = x + innerPad;
      const boardY = y + innerPad;
      const boardW = width - innerPad * 2;
      const boardH = height - innerPad * 2;

      const boardGrad = ctx.createRadialGradient(
        centerX,
        centerY,
        10,
        centerX,
        centerY,
        Math.max(boardW, boardH) * 0.72
      );
      boardGrad.addColorStop(0, '#1e191b');
      boardGrad.addColorStop(0.7, '#151214');
      boardGrad.addColorStop(1, '#0e0c0d');
      ctx.fillStyle = boardGrad;
      roundedRectPath(ctx, boardX, boardY, boardW, boardH, 9);
      ctx.fill();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.lineWidth = 3;
      roundedRectPath(ctx, boardX + 1.5, boardY + 1.5, boardW - 3, boardH - 3, 8);
      ctx.stroke();

      // Faint engraved grid and concentric aperture motif.
      ctx.save();
      roundedRectPath(ctx, boardX, boardY, boardW, boardH, 9);
      ctx.clip();

      const gridCols = 6;
      const gridRows = 5;
      ctx.strokeStyle = 'rgba(223, 139, 83, 0.08)';
      ctx.lineWidth = 1;

      for (let c = 1; c < gridCols; c += 1) {
        const gx = boardX + (boardW * c) / gridCols;
        ctx.beginPath();
        ctx.moveTo(gx, boardY);
        ctx.lineTo(gx, boardY + boardH);
        ctx.stroke();
      }
      for (let r = 1; r < gridRows; r += 1) {
        const gy = boardY + (boardH * r) / gridRows;
        ctx.beginPath();
        ctx.moveTo(boardX, gy);
        ctx.lineTo(boardX + boardW, gy);
        ctx.stroke();
      }

      const motifRadius = Math.min(boardW, boardH) * 0.28;
      ctx.strokeStyle = 'rgba(223, 139, 83, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(centerX, centerY, motifRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 132, 48, 0.1)';
      ctx.beginPath();
      ctx.arc(centerX, centerY, motifRadius * 0.62, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();

      // Riveted copper corner plates.
      const cornerSize = clamp(width * 0.06, 20, 34);
      const corners = [
        { cx: x + 4, cy: y + 4, sx: 1, sy: 1 },
        { cx: x + width - 4, cy: y + 4, sx: -1, sy: 1 },
        { cx: x + 4, cy: y + height - 4, sx: 1, sy: -1 },
        { cx: x + width - 4, cy: y + height - 4, sx: -1, sy: -1 },
      ];

      for (const corner of corners) {
        ctx.fillStyle = PALETTE.copperMid;
        ctx.beginPath();
        ctx.moveTo(corner.cx, corner.cy);
        ctx.lineTo(corner.cx + cornerSize * corner.sx, corner.cy);
        ctx.lineTo(
          corner.cx + cornerSize * 0.42 * corner.sx,
          corner.cy + cornerSize * 0.42 * corner.sy
        );
        ctx.lineTo(corner.cx, corner.cy + cornerSize * corner.sy);
        ctx.closePath();
        ctx.fill();

        drawRivet(
          ctx,
          corner.cx + 9 * corner.sx,
          corner.cy + 9 * corner.sy,
          2.3,
          PALETTE.copperBright
        );
      }

      ctx.restore();
    }

    renderHeaderPlaque(ctx, layout) {
      const { width, topBeamH } = layout;
      const plaqueW = clamp(width * 0.24, 176, 260);
      const plaqueH = clamp(topBeamH * 0.66, 24, 34);
      const plaqueX = (width - plaqueW) * 0.5;
      const plaqueY = (topBeamH - plaqueH) * 0.5;

      ctx.save();
      ctx.fillStyle = PALETTE.charcoalDeep;
      roundedRectPath(ctx, plaqueX, plaqueY, plaqueW, plaqueH, 6);
      ctx.fill();

      ctx.strokeStyle = PALETTE.copperMid;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      drawRivet(ctx, plaqueX + 10, plaqueY + plaqueH * 0.5, 2);
      drawRivet(ctx, plaqueX + plaqueW - 10, plaqueY + plaqueH * 0.5, 2);

      ctx.fillStyle = PALETTE.textWarm;
      ctx.font = `600 ${Math.round(plaqueH * 0.46)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(GAME_TITLE.toUpperCase(), width * 0.5, plaqueY + plaqueH * 0.52);
      ctx.restore();
    }

    renderVignette(ctx, layout) {
      const { width, height } = layout;
      const vignette = ctx.createRadialGradient(
        width * 0.5,
        height * 0.52,
        Math.min(width, height) * 0.28,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.78
      );
      vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vignette.addColorStop(1, 'rgba(6, 4, 5, 0.54)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);
    }
  }

  /**
   * Handles selection and activation of the mechanical objects inside the
   * central puzzle board. Only one object can be selected at a time.
   */
  class PuzzleInteraction {
    constructor() {
      this.objects = [];
      this.selectedIndex = -1;
      this.hoverIndex = -1;
      this.isPointerInside = false;
      this.collidingIndices = new Set();
      this.collisionPair = null;
      this.collisionAttemptPair = null;
      this.collisionTime = 0;
    }

    reset() {
      this.selectedIndex = -1;
      this.hoverIndex = -1;
      this.collisionPair = null;
      this.collisionAttemptPair = null;
      this.collisionTime = 0;
      this.collidingIndices.clear();
      this.objects.forEach((object) => {
        object.activated = false;
        object.highlight = 0;
      });
    }

    syncObjects(layout) {
      const puzzle = layout.puzzle;
      const compact = layout.compact;
      const objectSize = clamp(Math.min(puzzle.width, puzzle.height) * (compact ? 0.16 : 0.14), 42, 72);
      const boardInset = clamp(puzzle.width * 0.12, 34, 72);
      const boardLeft = puzzle.x + boardInset;
      const boardRight = puzzle.x + puzzle.width - boardInset;
      const boardTop = puzzle.y + boardInset;
      const boardBottom = puzzle.y + puzzle.height - boardInset;
      const points = [
        { x: boardLeft, y: boardTop, label: 'VALVE', type: 'valve' },
        { x: boardRight, y: boardTop, label: 'GEAR', type: 'gear' },
        { x: boardLeft, y: boardBottom, label: 'LATCH', type: 'latch' },
        { x: boardRight, y: boardBottom, label: 'CORE', type: 'core' },
      ];

      if (this.objects.length !== points.length) {
        this.reset();
      }

      this.objects = points.map((point, index) => {
        const existing = this.objects[index];
        return {
          ...point,
          size: objectSize,
          activated: existing ? existing.activated : false,
          highlight: existing ? existing.highlight : 0,
        };
      });
      this.updateCollisions();
    }

    updateCollisions() {
      this.collidingIndices.clear();
      this.collisionPair = null;
      const collisionRadius = (object) => object.size * 0.58;
      for (let first = 0; first < this.objects.length; first += 1) {
        const a = this.objects[first];
        for (let second = first + 1; second < this.objects.length; second += 1) {
          const b = this.objects[second];
          if (
            Collision2D.circlesOverlap(
              { x: a.x, y: a.y, radius: collisionRadius(a) },
              { x: b.x, y: b.y, radius: collisionRadius(b) }
            )
          ) {
            this.collidingIndices.add(first);
            this.collidingIndices.add(second);
            this.collisionPair = [first, second];
            this.collisionTime = 0.7;
          }
        }
      }
    }

    update(deltaSeconds) {
      this.collisionTime = Math.max(0, this.collisionTime - deltaSeconds);
      for (let i = 0; i < this.objects.length; i += 1) {
        const object = this.objects[i];
        const target =
          i === this.selectedIndex ? 1 : i === this.hoverIndex ? 0.58 : 0;
        object.highlight += (target - object.highlight) * Math.min(1, deltaSeconds * 10);
        if (Math.abs(target - object.highlight) < 0.01) {
          object.highlight = target;
        }
      }
    }

    hitTest(x, y) {
      this.isPointerInside = true;

      let hitIndex = -1;
      for (let i = this.objects.length - 1; i >= 0; i -= 1) {
        const object = this.objects[i];
        if (Collision2D.pointInCircle(x, y, {
          x: object.x,
          y: object.y,
          radius: object.size * 0.58,
        })) {
          if (hitIndex >= 0) {
            this.collisionAttemptPair = [hitIndex, i];
            this.collisionTime = 0.7;
            this.hoverIndex = -1;
            return -1;
          }
          hitIndex = i;
        }
      }

      if (hitIndex >= 0 && this.collidingIndices.has(hitIndex)) {
        this.collisionAttemptPair = this.collisionPair || [hitIndex];
        this.collisionTime = 0.7;
        this.hoverIndex = -1;
        return -1;
      }

      this.hoverIndex = hitIndex;
      return hitIndex;
    }

    select(index) {
      if (index < 0 || index >= this.objects.length) {
        this.selectedIndex = -1;
        return;
      }
      this.selectedIndex = index;
    }

    activateSelected() {
      if (this.selectedIndex < 0) {
        return false;
      }
      if (this.collidingIndices.has(this.selectedIndex)) {
        this.collisionTime = 0.7;
        this.collisionAttemptPair = this.collisionPair || [this.selectedIndex];
        return false;
      }
      const object = this.objects[this.selectedIndex];
      object.activated = !object.activated;
      return true;
    }

    navigate(directionX, directionY) {
      if (this.objects.length === 0) {
        return;
      }

      if (this.selectedIndex < 0) {
        this.selectedIndex = 0;
        return;
      }

      const row = Math.floor(this.selectedIndex / 2);
      const column = this.selectedIndex % 2;
      const nextRow = clamp(row + directionY, 0, 1);
      const nextColumn = clamp(column + directionX, 0, 1);
      this.selectedIndex = nextRow * 2 + nextColumn;
    }

    render(ctx, time) {
      ctx.save();
      for (let i = 0; i < this.objects.length; i += 1) {
        const object = this.objects[i];
        const selected = i === this.selectedIndex;
        const hovered = i === this.hoverIndex;
        const pulse = 1 + Math.sin(time * 3.2 + i * 1.7) * 0.025;
        const radius = object.size * 0.5 * pulse;
        const highlight = object.highlight;
        const collisionFlash =
          this.collisionTime > 0 &&
          this.collisionAttemptPair &&
          this.collisionAttemptPair.indexOf(i) >= 0;
        const colliding = this.collidingIndices.has(i) || collisionFlash;

        ctx.save();
        ctx.translate(object.x, object.y);

        ctx.globalAlpha = 0.75 + highlight * 0.25;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
        ctx.beginPath();
        ctx.ellipse(5, object.size * 0.48, radius * 0.9, radius * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = colliding
          ? `rgba(255, 91, 52, ${0.72 + Math.sin(time * 16) * 0.18})`
          : selected || hovered
            ? `rgba(255, 150, 54, ${0.72 + highlight * 0.28})`
            : 'rgba(223, 139, 83, 0.42)';
        ctx.lineWidth = selected ? 3 : hovered ? 2 : 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fillStyle = object.activated ? PALETTE.copperDark : PALETTE.charcoalMid;
        ctx.fill();
        ctx.stroke();

        ctx.shadowColor = selected || hovered ? PALETTE.orangeBright : 'transparent';
        ctx.shadowBlur = (selected ? 18 : hovered ? 10 : 0) * highlight;

        if (object.type === 'gear') {
          ctx.strokeStyle = object.activated ? PALETTE.amberGlow : PALETTE.copperLight;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, radius * 0.58, 0, Math.PI * 2);
          ctx.stroke();
          for (let tooth = 0; tooth < 8; tooth += 1) {
            const angle = (tooth / 8) * Math.PI * 2 + (object.activated ? time * 0.15 : 0);
            ctx.fillStyle = PALETTE.copperMid;
            ctx.save();
            ctx.rotate(angle);
            ctx.fillRect(radius * 0.48, -4, radius * 0.28, 8);
            ctx.restore();
          }
        } else if (object.type === 'valve') {
          ctx.strokeStyle = object.activated ? PALETTE.amberGlow : PALETTE.copperLight;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(-radius * 0.62, 0);
          ctx.lineTo(radius * 0.62, 0);
          ctx.moveTo(0, -radius * 0.62);
          ctx.lineTo(0, radius * 0.62);
          ctx.stroke();
          ctx.fillStyle = PALETTE.copperMid;
          ctx.beginPath();
          ctx.arc(0, 0, radius * 0.16, 0, Math.PI * 2);
          ctx.fill();
        } else if (object.type === 'latch') {
          ctx.strokeStyle = object.activated ? PALETTE.amberGlow : PALETTE.copperLight;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(-radius * 0.42, radius * 0.38);
          ctx.quadraticCurveTo(-radius * 0.5, -radius * 0.1, radius * 0.18, -radius * 0.42);
          ctx.lineTo(radius * 0.5, -radius * 0.18);
          ctx.stroke();
        } else {
          ctx.fillStyle = object.activated ? PALETTE.cinderCore : PALETTE.copperMid;
          ctx.beginPath();
          ctx.arc(0, 0, radius * 0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = PALETTE.copperBright;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, radius * 0.58, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.restore();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = selected ? PALETTE.amberGlow : PALETTE.textMuted;
        ctx.font = `700 ${clamp(object.size * 0.15, 8, 12)}px system-ui, sans-serif`;
        ctx.fillText(object.label, object.x, object.y + object.size * 0.68);
      }
      ctx.restore();
    }
  }

  /**
   * Animated multi-blade iris. Clicking nudges its rotation and dragging turns
   * the blade assembly; the on-screen controls adjust its opening and shape.
   */
  class IrisShutter {
    constructor(bladeCount = 8) {
      this.bladeCount = bladeCount;
      this.centerX = 0;
      this.centerY = 0;
      this.radius = 0;
      this.opening = 0.72;
      this.targetOpening = 0.72;
      this.shapeDepth = 0.5;
      this.targetShapeDepth = 0.5;
      this.rotation = 0;
      this.targetRotation = 0;
      this.isHovered = false;
      this.isSelected = false;
      this.invalidTime = 0;
      this.drag = null;
    }

    configureBladeCount(bladeCount) {
      if (![6, 8, 10, 12].includes(bladeCount)) {
        throw new RangeError(`Unsupported shutter blade count: ${bladeCount}`);
      }
      this.bladeCount = bladeCount;
      this.reset();
    }

    syncLayout(layout) {
      this.centerX = layout.puzzle.centerX;
      this.centerY = layout.puzzle.centerY;
      this.radius = Math.min(layout.puzzle.width, layout.puzzle.height) * 0.235;
    }

    reset() {
      this.opening = 0.72;
      this.targetOpening = 0.72;
      this.shapeDepth = 0.5;
      this.targetShapeDepth = 0.5;
      this.rotation = 0;
      this.targetRotation = 0;
      this.isSelected = false;
      this.invalidTime = 0;
      this.drag = null;
    }

    contains(x, y) {
      const dx = x - this.centerX;
      const dy = y - this.centerY;
      return this.radius > 0 && dx * dx + dy * dy <= this.radius * this.radius * 1.08;
    }

    beginPointer(x, y, pointerId) {
      if (this.drag || !this.contains(x, y)) {
        return false;
      }
      this.drag = {
        pointerId,
        startX: x,
        startY: y,
        startPointerAngle: Math.atan2(y - this.centerY, x - this.centerX),
        startRotation: this.targetRotation,
        moved: false,
      };
      this.isSelected = true;
      return true;
    }

    movePointer(x, y, pointerId) {
      if (!this.drag) {
        this.isHovered = this.contains(x, y);
        return false;
      }
      if (this.drag.pointerId !== pointerId) {
        return true;
      }

      const dx = x - this.drag.startX;
      const dy = y - this.drag.startY;
      if (Math.hypot(dx, dy) > 4) {
        this.drag.moved = true;
        const pointerAngle = Math.atan2(y - this.centerY, x - this.centerX);
        this.targetRotation =
          this.drag.startRotation + this.shortestAngleDelta(pointerAngle - this.drag.startPointerAngle);
      }
      return true;
    }

    rejectInteraction() {
      this.invalidTime = 0.65;
    }

    endPointer(pointerId, allowClick = true) {
      if (!this.drag || this.drag.pointerId !== pointerId) {
        return false;
      }
      const wasClick = !this.drag.moved;
      this.drag = null;
      if (wasClick) {
        if (allowClick) {
          this.rotateBy(Math.PI / 12);
        } else {
          this.rejectInteraction();
        }
      } else if (!allowClick) {
        this.rejectInteraction();
      }
      return true;
    }

    cancelPointer() {
      this.drag = null;
    }

    toggle() {
      this.targetOpening = this.targetOpening > 0.5 ? 0.08 : 0.82;
    }

    adjustOpening(amount) {
      this.targetOpening = clamp(this.targetOpening + amount, 0.08, 0.82);
      this.isSelected = true;
    }

    adjustShape(amount) {
      this.targetShapeDepth = clamp(this.targetShapeDepth + amount, 0, 1);
      this.isSelected = true;
    }

    rotateBy(radians) {
      this.targetRotation += radians;
      this.isSelected = true;
    }

    shortestAngleDelta(angle) {
      return ((angle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    }

    update(deltaSeconds) {
      const easing = 1 - Math.exp(-deltaSeconds * 4.5);
      this.opening += (this.targetOpening - this.opening) * easing;
      this.shapeDepth += (this.targetShapeDepth - this.shapeDepth) * easing;
      this.rotation += this.shortestAngleDelta(this.targetRotation - this.rotation) * easing;
      this.invalidTime = Math.max(0, this.invalidTime - deltaSeconds);
    }

    getApertureRadius() {
      return this.radius * (0.1 + this.opening * 0.42);
    }

    draw(ctx, time) {
      if (this.radius <= 0) {
        return;
      }

      const { centerX: cx, centerY: cy, radius } = this;
      const outerRadius = radius * 0.91;
      const innerRadius = this.getApertureRadius();
      const sector = (Math.PI * 2) / this.bladeCount;

      ctx.save();

      ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
      ctx.beginPath();
      ctx.arc(cx + 2, cy + 5, radius * 1.04, 0, Math.PI * 2);
      ctx.fill();

      const housing = ctx.createRadialGradient(cx - radius * 0.22, cy - radius * 0.28, 2, cx, cy, radius);
      housing.addColorStop(0, '#55413a');
      housing.addColorStop(0.52, PALETTE.charcoalLight);
      housing.addColorStop(0.82, PALETTE.charcoalDark);
      housing.addColorStop(1, PALETTE.charcoalDeep);
      ctx.fillStyle = housing;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = this.invalidTime > 0
        ? '#ff7950'
        : this.isHovered || this.isSelected || this.drag
          ? 'rgba(255, 150, 54, 0.95)'
          : 'rgba(223, 139, 83, 0.78)';
      ctx.lineWidth = this.isSelected || this.drag
        ? Math.max(3, radius * 0.06)
        : Math.max(2, radius * 0.045);
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.94, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(7, 6, 7, 0.92)';
      ctx.lineWidth = Math.max(2, radius * 0.08);
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.85, 0, Math.PI * 2);
      ctx.stroke();

      for (let tick = 0; tick < 32; tick += 1) {
        const angle = (tick / 32) * Math.PI * 2 + this.rotation;
        const major = tick % 4 === 0;
        const start = radius * (major ? 0.88 : 0.9);
        const end = radius * 0.96;
        ctx.strokeStyle = major ? PALETTE.copperBright : 'rgba(223, 139, 83, 0.52)';
        ctx.lineWidth = major ? 1.8 : 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * start, cy + Math.sin(angle) * start);
        ctx.lineTo(cx + Math.cos(angle) * end, cy + Math.sin(angle) * end);
        ctx.stroke();
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
      ctx.clip();

      const bladeGradient = ctx.createRadialGradient(
        cx,
        cy,
        innerRadius,
        cx,
        cy,
        outerRadius
      );
      bladeGradient.addColorStop(0, '#342a29');
      bladeGradient.addColorStop(0.38, '#67544d');
      bladeGradient.addColorStop(0.68, '#392e2d');
      bladeGradient.addColorStop(1, '#1b1719');

      for (let blade = 0; blade < this.bladeCount; blade += 1) {
        const angle = this.rotation + blade * sector;
        const shoulderRadius = innerRadius + (outerRadius - innerRadius) * 0.46;
        const point = (r, a) => ({
          x: cx + Math.cos(a) * r,
          y: cy + Math.sin(a) * r,
        });
        const outerLeft = point(outerRadius, angle - sector * 0.53);
        const outerRight = point(outerRadius, angle + sector * 0.4);
        const shoulderRight = point(shoulderRadius, angle + sector * 0.24);
        const tipRight = point(innerRadius, angle + sector * 0.08);
        const tipLeft = point(innerRadius, angle - sector * 0.12);
        const shoulderLeft = point(shoulderRadius, angle - sector * 0.3);

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
        ctx.shadowBlur = radius * 0.06;
        ctx.fillStyle = bladeGradient;
        ctx.strokeStyle = 'rgba(223, 139, 83, 0.56)';
        ctx.lineWidth = Math.max(1, radius * 0.018);
        ctx.beginPath();
        ctx.moveTo(outerLeft.x, outerLeft.y);
        ctx.lineTo(outerRight.x, outerRight.y);
        ctx.quadraticCurveTo(
          shoulderRight.x + Math.cos(angle + Math.PI / 2) * radius * 0.06,
          shoulderRight.y + Math.sin(angle + Math.PI / 2) * radius * 0.06,
          tipRight.x,
          tipRight.y
        );
        ctx.quadraticCurveTo(
          cx + Math.cos(angle - sector * 0.02) * innerRadius * 0.92,
          cy + Math.sin(angle - sector * 0.02) * innerRadius * 0.92,
          tipLeft.x,
          tipLeft.y
        );
        ctx.quadraticCurveTo(shoulderLeft.x, shoulderLeft.y, outerLeft.x, outerLeft.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.strokeStyle = 'rgba(255, 218, 179, 0.34)';
        ctx.lineWidth = Math.max(1, radius * 0.012);
        ctx.beginPath();
        ctx.moveTo(outerLeft.x, outerLeft.y);
        ctx.quadraticCurveTo(shoulderLeft.x, shoulderLeft.y, tipLeft.x, tipLeft.y);
        ctx.stroke();

        const pivot = point(radius * 0.77, angle - sector * 0.08);
        drawRivet(ctx, pivot.x, pivot.y, Math.max(2, radius * 0.035), PALETTE.copperBright);
      }

      ctx.restore();

      const aperture = ctx.createRadialGradient(
        cx - innerRadius * 0.18,
        cy - innerRadius * 0.24,
        0,
        cx,
        cy,
        Math.max(2, innerRadius)
      );
      aperture.addColorStop(0, 'rgba(255, 236, 178, 0.08)');
      aperture.addColorStop(0.72, 'rgba(255, 166, 65, 0.12)');
      aperture.addColorStop(1, 'rgba(255, 106, 26, 0.38)');
      ctx.fillStyle = aperture;
      traceSilhouettePath(
        ctx,
        cx,
        cy,
        innerRadius,
        this.bladeCount,
        this.rotation,
        this.shapeDepth
      );
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 145, 56, ${(0.2 + Math.sin(time * 2.4) * 0.035).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, radius * 0.025);
      traceSilhouettePath(
        ctx,
        cx,
        cy,
        innerRadius * 0.96,
        this.bladeCount,
        this.rotation,
        this.shapeDepth
      );
      ctx.stroke();

      const hubRadius = radius * 0.105;
      const hubGradient = ctx.createRadialGradient(
        cx - hubRadius * 0.35,
        cy - hubRadius * 0.42,
        1,
        cx,
        cy,
        hubRadius
      );
      hubGradient.addColorStop(0, PALETTE.copperBright);
      hubGradient.addColorStop(0.45, PALETTE.copperMid);
      hubGradient.addColorStop(1, PALETTE.charcoalDeep);
      ctx.fillStyle = hubGradient;
      ctx.beginPath();
      ctx.arc(cx, cy, hubRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.copperBright;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawRivet(ctx, cx, cy, Math.max(2, radius * 0.028), PALETTE.cinderCore);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${clamp(radius * 0.09, 7, 9)}px system-ui, sans-serif`;
      ctx.fillStyle = PALETTE.textMuted;
      ctx.fillText('CLICK OR DRAG TO TURN', cx, cy + radius * 1.16);

      ctx.restore();
    }
  }

  /**
   * A three-wheel pinion train meshed to the shutter's rotating rim.
   * The rim and wheel tooth counts determine each wheel's direction and speed.
   */
  class ShutterGearTrain {
    constructor() {
      this.wheels = [
        { radiusRatio: 0.15, toothCount: 12, rotation: 0 },
        { radiusRatio: 0.10, toothCount: 8, rotation: 0 },
        { radiusRatio: 0.075, toothCount: 6, rotation: 0 },
      ];
      this.rimToothCount = 72;
      this.contactStates = [];
    }

    reset() {
      this.wheels.forEach((wheel) => {
        wheel.rotation = 0;
      });
      this.contactStates = [];
    }

    update(shutter) {
      if (shutter.radius <= 0) {
        return;
      }

      const shutterRotation = shutter.rotation;
      this.wheels[0].rotation =
        -shutterRotation * (this.rimToothCount / this.wheels[0].toothCount);
      for (let index = 1; index < this.wheels.length; index += 1) {
        const previous = this.wheels[index - 1];
        const wheel = this.wheels[index];
        wheel.rotation = -previous.rotation * (previous.toothCount / wheel.toothCount);
      }
    }

    render(ctx, shutter, gearActivated) {
      if (shutter.radius <= 0) {
        return;
      }

      const { centerX, centerY, radius } = shutter;
      const rimPitchRadius = radius * 0.9;
      const rimAngle = -0.38;
      const directionX = Math.cos(rimAngle);
      const directionY = Math.sin(rimAngle);
      const centers = [];
      let pitchDistance = rimPitchRadius;

      for (const wheel of this.wheels) {
        const wheelRadius = radius * wheel.radiusRatio;
        pitchDistance += wheelRadius;
        centers.push({
          x: centerX + directionX * pitchDistance,
          y: centerY + directionY * pitchDistance,
          radius: wheelRadius,
        });
        pitchDistance += wheelRadius;
      }

      const contactTolerance = Math.max(1, radius * 0.02);
      const contacts = [
        {
          valid: Collision2D.externalGearContact(
            { x: centerX, y: centerY, radius: rimPitchRadius },
            centers[0],
            contactTolerance
          ),
          x: centerX + directionX * rimPitchRadius,
          y: centerY + directionY * rimPitchRadius,
        },
      ];
      for (let index = 1; index < centers.length; index += 1) {
        const previous = centers[index - 1];
        const current = centers[index];
        const contactX =
          (previous.x + directionX * previous.radius + current.x - directionX * current.radius) * 0.5;
        const contactY =
          (previous.y + directionY * previous.radius + current.y - directionY * current.radius) * 0.5;
        contacts.push({
          valid: Collision2D.externalGearContact(previous, current, contactTolerance),
          x: contactX,
          y: contactY,
        });
      }
      this.contactStates = contacts.map((contact) => contact.valid);

      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(shutter.rotation);
      for (let tooth = 0; tooth < this.rimToothCount; tooth += 1) {
        ctx.save();
        ctx.rotate((tooth / this.rimToothCount) * Math.PI * 2);
        ctx.fillStyle = gearActivated ? PALETTE.copperBright : PALETTE.copperMid;
        ctx.fillRect(
          rimPitchRadius - radius * 0.012,
          -radius * 0.024,
          radius * 0.048,
          radius * 0.048
        );
        ctx.restore();
      }
      ctx.restore();

      for (let index = 0; index < this.wheels.length; index += 1) {
        const wheel = this.wheels[index];
        const point = centers[index];
        const wheelRadius = point.radius;
        const toothWidth = (Math.PI * 2 * wheelRadius / wheel.toothCount) * 0.62;

        ctx.save();
        ctx.translate(point.x, point.y);
        ctx.rotate(wheel.rotation);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.beginPath();
        ctx.arc(2, 3, wheelRadius * 1.08, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = gearActivated ? PALETTE.copperMid : PALETTE.charcoalRim;
        for (let tooth = 0; tooth < wheel.toothCount; tooth += 1) {
          ctx.save();
          ctx.rotate((tooth / wheel.toothCount) * Math.PI * 2);
          ctx.fillRect(
            wheelRadius * 0.78,
            -toothWidth * 0.5,
            wheelRadius * 0.3,
            toothWidth
          );
          ctx.restore();
        }

        const face = ctx.createRadialGradient(
          -wheelRadius * 0.3,
          -wheelRadius * 0.35,
          1,
          0,
          0,
          wheelRadius
        );
        face.addColorStop(0, PALETTE.copperBright);
        face.addColorStop(0.42, PALETTE.copperMid);
        face.addColorStop(1, PALETTE.charcoalDark);
        ctx.fillStyle = face;
        ctx.beginPath();
        ctx.arc(0, 0, wheelRadius * 0.79, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = gearActivated ? PALETTE.amberGlow : PALETTE.copperLight;
        ctx.lineWidth = Math.max(1, radius * 0.012);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(30, 20, 17, 0.8)';
        ctx.lineWidth = Math.max(1, wheelRadius * 0.1);
        for (let spoke = 0; spoke < 4; spoke += 1) {
          ctx.save();
          ctx.rotate((spoke / 4) * Math.PI * 2);
          ctx.beginPath();
          ctx.moveTo(wheelRadius * 0.2, 0);
          ctx.lineTo(wheelRadius * 0.68, 0);
          ctx.stroke();
          ctx.restore();
        }
        drawRivet(ctx, 0, 0, Math.max(1.5, wheelRadius * 0.16), PALETTE.copperBright);
        ctx.restore();
      }

      for (const contact of contacts) {
        ctx.save();
        ctx.fillStyle = contact.valid ? PALETTE.cinderCore : '#ff7950';
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = contact.valid ? radius * 0.035 : radius * 0.06;
        ctx.beginPath();
        ctx.arc(contact.x, contact.y, Math.max(1.5, radius * 0.018), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  class PuzzleRingSystem {
    constructor() {
      this.rings = [];
      this.driverRotation = 0;
      this.targetDriverRotation = 0;
      this.selectedIndex = -1;
      this.hoveredIndex = -1;
      this.drag = null;
      this.contactStates = [];
      this.invalidIndex = -1;
      this.invalidTime = 0;
      this.successTime = 0;
      this.configure(3);
    }

    configure(ringCount, gearToothCounts = RING_GEAR_TOOTH_COUNTS) {
      const ratios = getRingRatios(ringCount, gearToothCounts);
      this.rings = ratios.map((ratio, index) => ({
        radiusRatio: RING_RADIUS_LAYOUTS[ringCount][index],
        toothCount: gearToothCounts[index],
        ratio,
        rotation: 0,
      }));
      this.reset();
    }

    reset() {
      this.driverRotation = 0;
      this.targetDriverRotation = 0;
      this.selectedIndex = -1;
      this.hoveredIndex = -1;
      this.drag = null;
      this.contactStates = [];
      this.invalidIndex = -1;
      this.invalidTime = 0;
      this.successTime = 0;
      this.syncRingRotations();
    }

    shortestAngleDelta(angle) {
      return ((angle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    }

    syncRingRotations() {
      this.rings.forEach((ring) => {
        ring.rotation = this.driverRotation * ring.ratio;
      });
    }

    update(deltaSeconds) {
      const easing = 1 - Math.exp(-deltaSeconds * 7);
      this.driverRotation +=
        this.shortestAngleDelta(this.targetDriverRotation - this.driverRotation) * easing;
      this.syncRingRotations();
      this.invalidTime = Math.max(0, this.invalidTime - deltaSeconds);
      this.successTime = Math.max(0, this.successTime - deltaSeconds);
    }

    hitTest(x, y, shutter) {
      if (shutter.radius <= 0) {
        return -1;
      }

      const distance = Math.hypot(x - shutter.centerX, y - shutter.centerY);
      const tolerance = shutter.radius * 0.035;
      for (let index = this.rings.length - 1; index >= 0; index -= 1) {
        const ringRadius = shutter.radius * this.rings[index].radiusRatio;
        if (Math.abs(distance - ringRadius) <= tolerance) {
          return index;
        }
      }
      return -1;
    }

    beginPointer(x, y, pointerId, shutter) {
      const ringIndex = this.hitTest(x, y, shutter);
      if (this.drag || ringIndex < 0) {
        return false;
      }

      this.selectedIndex = ringIndex;
      this.hoveredIndex = ringIndex;
      this.drag = {
        pointerId,
        ringIndex,
        ringRadius: shutter.radius * this.rings[ringIndex].radiusRatio,
        lastPointerAngle: Math.atan2(y - shutter.centerY, x - shutter.centerX),
        startDriverRotation: this.targetDriverRotation,
        totalPointerDelta: 0,
        moved: false,
      };
      return true;
    }

    movePointer(x, y, pointerId, shutter) {
      if (!this.drag) {
        return false;
      }
      if (this.drag.pointerId !== pointerId) {
        return true;
      }

      const pointerAngle = Math.atan2(y - shutter.centerY, x - shutter.centerX);
      const pointerDelta = this.shortestAngleDelta(pointerAngle - this.drag.lastPointerAngle);
      this.drag.lastPointerAngle = pointerAngle;
      const pointerRadius = Math.hypot(x - shutter.centerX, y - shutter.centerY);
      if (Math.abs(pointerRadius - this.drag.ringRadius) > shutter.radius * 0.075) {
        this.drag.invalid = true;
        this.markInvalid(this.drag.ringIndex);
        return true;
      }
      this.drag.totalPointerDelta += pointerDelta;
      if (Math.abs(this.drag.totalPointerDelta) > 0.02) {
        this.drag.moved = true;
      }
      if (Math.abs(pointerDelta) > 0.001) {
        const ring = this.rings[this.drag.ringIndex];
        this.targetDriverRotation += pointerDelta / ring.ratio;
      }
      return true;
    }

    markInvalid(ringIndex) {
      this.invalidIndex = ringIndex;
      this.invalidTime = 0.65;
    }

    rejectMove() {
      if (this.drag) {
        this.drag.invalid = true;
        this.markInvalid(this.drag.ringIndex);
      }
    }

    stepSelected(direction) {
      if (this.selectedIndex < 0 || direction === 0) {
        return false;
      }
      const ring = this.rings[this.selectedIndex];
      this.targetDriverRotation +=
        (direction * Math.PI * 2) / (ring.toothCount * ring.ratio);
      return true;
    }

    endPointer(pointerId, allowStep = true) {
      if (!this.drag || this.drag.pointerId !== pointerId) {
        return false;
      }
      if (!allowStep || this.drag.invalid) {
        this.targetDriverRotation = this.drag.startDriverRotation;
        this.markInvalid(this.drag.ringIndex);
      } else if (!this.drag.moved) {
        this.targetDriverRotation = this.drag.startDriverRotation;
        this.stepSelected(1);
        this.successTime = 0.45;
      } else {
        this.successTime = 0.45;
      }
      this.drag = null;
      return true;
    }

    cancelPointer() {
      this.drag = null;
    }

    matches(targetRingPositions) {
      if (!Array.isArray(targetRingPositions) || targetRingPositions.length !== this.rings.length) {
        return false;
      }

      return this.rings.every((ring, index) => {
        const targetError = this.shortestAngleDelta(
          this.targetDriverRotation * ring.ratio - targetRingPositions[index]
        );
        const currentError = this.shortestAngleDelta(
          this.driverRotation * ring.ratio - targetRingPositions[index]
        );
        return Math.abs(targetError) <= 0.005 && Math.abs(currentError) <= 0.07;
      });
    }

    drawMarker(ctx, centerX, centerY, radius, angle, size, color, diamond) {
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(angle);
      ctx.fillStyle = color;
      ctx.beginPath();
      if (diamond) {
        ctx.moveTo(0, -radius - size);
        ctx.lineTo(size * 0.68, -radius);
        ctx.lineTo(0, -radius + size);
        ctx.lineTo(-size * 0.68, -radius);
      } else {
        ctx.arc(0, -radius, size * 0.62, 0, Math.PI * 2);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawLinkGear(ctx, centerX, centerY, radius, rotation, active) {
      const toothCount = 8;
      const toothWidth = (Math.PI * 2 * radius / toothCount) * 0.55;

      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(rotation);
      ctx.fillStyle = active ? PALETTE.copperBright : PALETTE.copperMid;
      for (let tooth = 0; tooth < toothCount; tooth += 1) {
        ctx.save();
        ctx.rotate((tooth / toothCount) * Math.PI * 2);
        ctx.fillRect(radius * 0.68, -toothWidth * 0.5, radius * 0.42, toothWidth);
        ctx.restore();
      }
      ctx.fillStyle = PALETTE.charcoalDark;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.67, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = active ? PALETTE.amberGlow : PALETTE.copperLight;
      ctx.lineWidth = Math.max(1, radius * 0.12);
      ctx.stroke();
      ctx.restore();
    }

    drawContactIndicator(ctx, x, y, radius, valid) {
      ctx.save();
      ctx.fillStyle = valid ? PALETTE.cinderCore : '#ff7950';
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = valid ? radius * 0.6 : radius;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1.2, radius * 0.3), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    render(ctx, shutter, targetRingPositions) {
      if (shutter.radius <= 0) {
        return;
      }

      const { centerX, centerY, radius } = shutter;
      const targetAngles = targetRingPositions;
      const linkAngle = 0;
      const linkPositions = [];

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 ${clamp(radius * 0.075, 6, 8)}px system-ui, sans-serif`;
      ctx.fillStyle = PALETTE.textMuted;
      ctx.fillText(
        'CLICK OR DRAG RINGS  •  GOLD = TARGET  •  WHITE = POSITION',
        centerX,
        centerY + radius * 1.36
      );
      ctx.restore();

      for (let index = 0; index < this.rings.length - 1; index += 1) {
        const inner = this.rings[index];
        const outer = this.rings[index + 1];
        const innerRadius = radius * inner.radiusRatio;
        const outerRadius = radius * outer.radiusRatio;
        const midpoint = (innerRadius + outerRadius) * 0.5;
        const linkRadius = (outerRadius - innerRadius) * 0.43;
        const gear = {
          x: centerX + Math.cos(linkAngle) * midpoint,
          y: centerY + Math.sin(linkAngle) * midpoint,
          radius: linkRadius,
        };
        const contactTolerance = Math.max(1, radius * 0.02);
        linkPositions.push({
          ...gear,
          rotation: -inner.rotation * (inner.toothCount / 8),
          contacts: [
            {
              valid: Collision2D.externalGearContact(
                { x: centerX, y: centerY, radius: innerRadius },
                gear,
                contactTolerance
              ),
              x: centerX + innerRadius,
              y: centerY,
            },
            {
              valid: Collision2D.internalGearContact(
                { x: centerX, y: centerY, radius: outerRadius },
                gear,
                contactTolerance
              ),
              x: centerX + outerRadius,
              y: centerY,
            },
          ],
        });
      }
      this.contactStates = [];
      for (const link of linkPositions) {
        for (const contact of link.contacts) {
          this.contactStates.push(contact.valid);
        }
      }

      for (let index = 0; index < this.rings.length; index += 1) {
        const ring = this.rings[index];
        const ringRadius = radius * ring.radiusRatio;
        const selected = index === this.selectedIndex;
        const hovered = index === this.hoveredIndex;
        const invalid = index === this.invalidIndex && this.invalidTime > 0;
        const active = selected || hovered || this.successTime > 0;
        const trackWidth = Math.max(
          1.4,
          radius * (selected ? 0.025 : hovered ? 0.022 : 0.018)
        );
        const targetAngle = targetAngles[index] - Math.PI * 0.5;
        const positionAngle = ring.rotation - Math.PI * 0.5;

        ctx.save();
        ctx.strokeStyle = invalid
          ? '#ff7950'
          : active
            ? selected
              ? 'rgba(255, 194, 102, 0.95)'
              : 'rgba(255, 150, 54, 0.9)'
            : 'rgba(223, 139, 83, 0.72)';
        ctx.lineWidth = trackWidth;
        ctx.beginPath();
        ctx.arc(centerX, centerY, ringRadius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = invalid
          ? '#ff7950'
          : active
            ? selected
              ? PALETTE.copperBright
              : PALETTE.amberGlow
            : 'rgba(191, 104, 54, 0.76)';
        ctx.lineWidth = Math.max(1, radius * 0.009);
        for (let tooth = 0; tooth < ring.toothCount; tooth += 1) {
          const angle = ring.rotation + (tooth / ring.toothCount) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(
            centerX + Math.cos(angle) * (ringRadius - radius * 0.022),
            centerY + Math.sin(angle) * (ringRadius - radius * 0.022)
          );
          ctx.lineTo(
            centerX + Math.cos(angle) * (ringRadius + radius * 0.022),
            centerY + Math.sin(angle) * (ringRadius + radius * 0.022)
          );
          ctx.stroke();
        }

        this.drawMarker(
          ctx,
          centerX,
          centerY,
          ringRadius,
          targetAngle,
          radius * 0.045,
          PALETTE.amberGlow,
          true
        );
        this.drawMarker(
          ctx,
          centerX,
          centerY,
          ringRadius,
          positionAngle,
          radius * 0.038,
          PALETTE.cinderCore,
          false
        );
        ctx.restore();
      }

      linkPositions.forEach((link) => {
        this.drawLinkGear(
          ctx,
          link.x,
          link.y,
          link.radius,
          link.rotation,
          this.selectedIndex >= 0 || this.hoveredIndex >= 0 || this.successTime > 0
        );
        link.contacts.forEach((contact) => {
          this.drawContactIndicator(ctx, contact.x, contact.y, link.radius, contact.valid);
        });
      });
    }
  }

  /**
   * Projects cached furnace glow through the iris and onto the puzzle board.
   * The clipped beam is drawn with a small number of GPU-backed canvas ops.
   */
  class ApertureLightSystem {
    constructor() {
      this.strength = 0;
      this.beamGradient = null;
      this.gradientKey = '';
      this.glowSprite = createSoftSprite(96, [
        [0, 'rgba(255, 242, 174, 0.9)'],
        [0.28, 'rgba(255, 191, 74, 0.55)'],
        [0.66, 'rgba(255, 112, 25, 0.16)'],
        [1, 'rgba(255, 86, 16, 0)'],
      ]);
      this.spillSprite = createSoftSprite(96, [
        [0, 'rgba(255, 175, 61, 0.56)'],
        [0.38, 'rgba(255, 112, 27, 0.24)'],
        [1, 'rgba(255, 82, 12, 0)'],
      ]);
    }

    update(deltaSeconds, opening, shapeDepth) {
      const progress = clamp((opening - 0.04) / 0.68, 0, 1);
      const targetStrength = progress * progress * (3 - 2 * progress) * (1 - shapeDepth * 0.08);
      const easing = 1 - Math.exp(-deltaSeconds * 5.5);
      this.strength += (targetStrength - this.strength) * easing;
    }

    reset() {
      this.strength = 0;
    }

    ensureBeamGradient(ctx, layout, dpr, sourceY, endY) {
      const key = `${layout.width}x${layout.height}@${dpr}:${sourceY.toFixed(1)}:${endY.toFixed(1)}`;
      if (this.gradientKey === key && this.beamGradient) {
        return;
      }

      const gradient = ctx.createLinearGradient(0, sourceY, 0, Math.max(sourceY + 1, endY));
      gradient.addColorStop(0, 'rgba(255, 239, 177, 0.12)');
      gradient.addColorStop(0.3, 'rgba(255, 177, 65, 0.2)');
      gradient.addColorStop(0.58, 'rgba(255, 119, 27, 0.34)');
      gradient.addColorStop(0.72, 'rgba(255, 211, 105, 0.26)');
      gradient.addColorStop(1, 'rgba(255, 99, 17, 0)');
      this.beamGradient = gradient;
      this.gradientKey = key;
    }

    render(ctx, layout, iris, time, dpr, reducedMotion) {
      if (this.strength <= 0.005 || iris.radius <= 0) {
        return;
      }

      const { furnace, width, floorY } = layout;
      const apertureRadius = iris.getApertureRadius();
      const sourceY = furnace.mouthBottomY - furnace.mouthHeight * 0.38;
      const endY = Math.min(floorY - 8, iris.centerY + iris.radius * 2.15);
      const sourceHalfWidth = furnace.mouthWidth * 0.22;
      const beamHalfWidth = Math.max(4, apertureRadius * 0.9);
      const outputHalfWidth = Math.max(12, apertureRadius * 2.05);
      const flicker = reducedMotion ? 1 : 0.94 + Math.sin(time * 4.8) * 0.045;

      this.ensureBeamGradient(ctx, layout, dpr, sourceY, endY);

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = this.strength * flicker;

      ctx.beginPath();
      ctx.moveTo(furnace.mouthCenterX - sourceHalfWidth, sourceY);
      ctx.lineTo(furnace.mouthCenterX + sourceHalfWidth, sourceY);
      ctx.lineTo(iris.centerX + beamHalfWidth, iris.centerY);
      ctx.lineTo(iris.centerX + outputHalfWidth, endY);
      ctx.lineTo(iris.centerX - outputHalfWidth, endY);
      ctx.lineTo(iris.centerX - beamHalfWidth, iris.centerY);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = this.beamGradient;
      ctx.fillRect(0, sourceY, width, Math.max(1, endY - sourceY));
      ctx.restore();

      const sourceGlow = furnace.mouthWidth * 0.38;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = this.strength * flicker * 0.24;
      ctx.drawImage(
        this.glowSprite,
        furnace.mouthCenterX - sourceGlow,
        sourceY - sourceGlow,
        sourceGlow * 2,
        sourceGlow * 2
      );

      const apertureGlow = Math.max(12, apertureRadius * 2.7);
      ctx.globalAlpha = this.strength * flicker * 0.58;
      ctx.drawImage(
        this.glowSprite,
        iris.centerX - apertureGlow,
        iris.centerY - apertureGlow,
        apertureGlow * 2,
        apertureGlow * 2
      );

      const spillRadius = Math.max(20, outputHalfWidth * 1.65);
      ctx.globalAlpha = this.strength * flicker * 0.42;
      ctx.drawImage(
        this.spillSprite,
        iris.centerX - spillRadius,
        endY - spillRadius,
        spillRadius * 2,
        spillRadius * 2
      );
      ctx.restore();
    }
  }

  class ShadowPuzzle {
    constructor() {
      this.reset();
    }

    reset(levelIndex = 0, difficulty = this.difficulty || 'normal') {
      if (!DIFFICULTY_PROFILES[difficulty]) {
        throw new RangeError(`Unsupported game difficulty: ${difficulty}`);
      }

      this.difficulty = difficulty;
      this.levelIndex = Math.max(0, Math.trunc(levelIndex));
      this.level = generateLevel(this.levelIndex, this.difficulty);
      this.status = 'ready';
      this.feedbackTime = 0;
      this.successTime = 0;
      this.lastEvaluation = null;
      this.feedbackMessage = 'Match the target aperture.';
    }

    get target() {
      return this.level;
    }

    angleError(angle, targetAngle, period) {
      return Math.abs(
        ((angle - targetAngle + period * 0.5) % period + period) % period - period * 0.5
      );
    }

    evaluate(iris, puzzleRings) {
      const target = this.target;
      const aperture = target.apertureConfiguration;
      const mechanics = target.mechanics;
      const period = (Math.PI * 2) / iris.bladeCount;
      const rotationTolerance = 0.07;
      const conditions = {
        openingSetting: Math.abs(iris.targetOpening - aperture.opening) <= 0.005,
        openingSettled: Math.abs(iris.opening - aperture.opening) <= 0.06,
        shapeSetting:
          !mechanics.shape ||
          Math.abs(iris.targetShapeDepth - aperture.shapeDepth) <= 0.005,
        shapeSettled:
          !mechanics.shape || Math.abs(iris.shapeDepth - aperture.shapeDepth) <= 0.1,
        rotationSetting:
          !mechanics.rotation ||
          this.angleError(iris.targetRotation, aperture.rotation, period) <= 0.005,
        rotationSettled:
          !mechanics.rotation ||
          this.angleError(iris.rotation, aperture.rotation, period) <= rotationTolerance,
        ringPositions: !mechanics.rings || puzzleRings.matches(target.ringPositions),
      };

      return {
        conditions,
        complete: Object.values(conditions).every(Boolean),
      };
    }

    matches(iris, puzzleRings) {
      return this.evaluate(iris, puzzleRings).complete;
    }

    alignmentProgress(iris, puzzleRings) {
      const target = this.target;
      const aperture = target.apertureConfiguration;
      const mechanics = target.mechanics;
      const period = (Math.PI * 2) / iris.bladeCount;
      const closeness = (error, range) => 1 - clamp(error / range, 0, 1);
      const openingError = Math.max(
        Math.abs(iris.targetOpening - aperture.opening),
        Math.abs(iris.opening - aperture.opening)
      );
      const shapeError = Math.max(
        Math.abs(iris.targetShapeDepth - aperture.shapeDepth),
        Math.abs(iris.shapeDepth - aperture.shapeDepth)
      );
      const rotationError = Math.max(
        this.angleError(iris.targetRotation, aperture.rotation, period),
        this.angleError(iris.rotation, aperture.rotation, period)
      );
      let ringProgress = 0;
      if (puzzleRings.rings.length === target.ringPositions.length) {
        if (puzzleRings.rings.length === 0) {
          ringProgress = 1;
        } else {
          ringProgress = puzzleRings.rings.reduce((total, ring, index) => {
            const targetError = puzzleRings.shortestAngleDelta(
              puzzleRings.targetDriverRotation * ring.ratio - target.ringPositions[index]
            );
            const currentError = puzzleRings.shortestAngleDelta(
              puzzleRings.driverRotation * ring.ratio - target.ringPositions[index]
            );
            return total + closeness(Math.max(Math.abs(targetError), Math.abs(currentError)), 0.45);
          }, 0) / puzzleRings.rings.length;
        }
      }
      const progress = [closeness(openingError, 0.3)];
      if (mechanics.shape) {
        progress.push(closeness(shapeError, 0.5));
      }
      if (mechanics.rotation) {
        progress.push(closeness(rotationError, period * 0.35));
      }
      if (mechanics.rings) {
        progress.push(ringProgress);
      }
      return progress.reduce((total, value) => total + value, 0) / progress.length;
    }

    submit(iris, puzzleRings) {
      if (this.status === 'success' || this.status === 'complete') {
        return false;
      }

      this.lastEvaluation = this.evaluate(iris, puzzleRings);
      if (this.lastEvaluation.complete) {
        this.status = 'success';
        this.successTime = 0;
        this.feedbackTime = 0;
        this.feedbackMessage = 'Objective complete! The forge seal is opening.';
        return true;
      }

      this.status = 'incorrect';
      this.feedbackTime = 1.1;
      const conditions = this.lastEvaluation.conditions;
      const mechanics = this.target.mechanics;
      const apertureMatched =
        conditions.openingSetting &&
        conditions.openingSettled &&
        (!mechanics.shape || (conditions.shapeSetting && conditions.shapeSettled)) &&
        (!mechanics.rotation ||
          (conditions.rotationSetting && conditions.rotationSettled));
      if (apertureMatched && mechanics.rings) {
        this.feedbackMessage = 'Aperture aligned. Align every puzzle ring.';
      } else if (mechanics.rings && conditions.ringPositions && !apertureMatched) {
        this.feedbackMessage = 'Rings aligned. Match the target aperture.';
      } else if (apertureMatched) {
        this.feedbackMessage = 'Match the target aperture.';
      } else {
        this.feedbackMessage = mechanics.rings
          ? 'Align the aperture and every puzzle ring.'
          : 'Match the target aperture.';
      }
      return false;
    }

    update(deltaSeconds) {
      if (this.status === 'incorrect') {
        this.feedbackTime -= deltaSeconds;
        if (this.feedbackTime <= 0) {
          this.status = 'ready';
          this.feedbackMessage = 'Match the target aperture.';
        }
      } else if (this.status === 'success') {
        this.successTime += deltaSeconds;
        if (this.successTime >= 1.8) {
          this.status = 'complete';
          return 'complete';
        }
      }
      return null;
    }
  }

  class ShadowPuzzleRenderer {
    getCheckButton(iris) {
      const width = iris.radius * 1.42;
      const height = Math.max(19, iris.radius * 0.34);
      return {
        x: iris.centerX - width * 0.5,
        y: iris.centerY + iris.radius * 1.57,
        width,
        height,
      };
    }

    containsCheckButton(x, y, iris) {
      const button = this.getCheckButton(iris);
      return (
        x >= button.x &&
        x <= button.x + button.width &&
        y >= button.y &&
        y <= button.y + button.height
      );
    }

    render(ctx, iris, time, puzzle, puzzleRings, hint) {
      if (iris.radius <= 0) {
        return;
      }

      const target = puzzle.target;
      const silhouette = target.apertureConfiguration;
      const targetRadius = Math.max(12, iris.radius * 0.29);
      const targetY = iris.centerY - iris.radius * 1.58;
      const targetShapeRadius = targetRadius * (0.28 + silhouette.opening * 0.58);
      const alignment = puzzle.alignmentProgress(iris, puzzleRings);

      ctx.save();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${clamp(iris.radius * 0.105, 7, 10)}px system-ui, sans-serif`;
      ctx.fillStyle = puzzle.status === 'incorrect' ? '#ff7950' : PALETTE.amberGlow;
      ctx.fillText(
        `LEVEL ${puzzle.levelIndex + 1}  •  ${target.targetSilhouette.toUpperCase()}`,
        iris.centerX,
        targetY - targetRadius - 8
      );

      const plate = ctx.createRadialGradient(
        iris.centerX - targetRadius * 0.25,
        targetY - targetRadius * 0.32,
        1,
        iris.centerX,
        targetY,
        targetRadius * 1.25
      );
      plate.addColorStop(0, '#9a572d');
      plate.addColorStop(0.7, '#4c3025');
      plate.addColorStop(1, '#1a1415');
      ctx.fillStyle = plate;
      ctx.beginPath();
      ctx.arc(iris.centerX, targetY, targetRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255, 190, 105, 0.18)';
      ctx.lineWidth = Math.max(1, targetRadius * 0.08);
      ctx.beginPath();
      ctx.arc(iris.centerX, targetY, targetRadius * 1.13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 204, 119, ${(0.3 + alignment * 0.7).toFixed(3)})`;
      ctx.shadowColor = PALETTE.amberGlow;
      ctx.shadowBlur = 3 + alignment * 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(
        iris.centerX,
        targetY,
        targetRadius * 1.13,
        -Math.PI * 0.5,
        -Math.PI * 0.5 + alignment * Math.PI * 2
      );
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.shadowColor = puzzle.status === 'incorrect' ? '#ff6138' : PALETTE.amberGlow;
      ctx.shadowBlur = 3 + (1 - alignment) * 13;
      traceSilhouettePath(
        ctx,
        iris.centerX,
        targetY,
        targetShapeRadius,
        iris.bladeCount,
        silhouette.rotation,
        silhouette.shapeDepth
      );
      ctx.fillStyle = '#090809';
      ctx.fill();
      ctx.strokeStyle = puzzle.status === 'incorrect' ? '#ff7950' : PALETTE.amberGlow;
      ctx.globalAlpha = 0.3 + alignment * 0.7;
      ctx.lineWidth = 1 + alignment * 1.1;
      ctx.stroke();
      ctx.restore();

      if (puzzle.status === 'success') {
        const progress = clamp(puzzle.successTime / 1.8, 0, 1);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 1 - progress;
        ctx.strokeStyle = PALETTE.cinderCore;
        ctx.lineWidth = 2;
        for (let ring = 0; ring < 3; ring += 1) {
          const ringRadius = iris.radius * (1.05 + progress * 1.25 + ring * 0.12);
          ctx.beginPath();
          ctx.arc(iris.centerX, iris.centerY, ringRadius, 0, Math.PI * 2);
          ctx.stroke();
        }
        for (let spark = 0; spark < 10; spark += 1) {
          const angle = (spark / 10) * Math.PI * 2 + time * 0.7;
          const distance = iris.radius * (1.1 + progress * 0.9);
          const x = iris.centerX + Math.cos(angle) * distance;
          const y = iris.centerY + Math.sin(angle) * distance;
          ctx.fillStyle = PALETTE.amberGlow;
          ctx.beginPath();
          ctx.arc(x, y, Math.max(1.5, iris.radius * 0.025), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (puzzle.status === 'incorrect') {
        ctx.strokeStyle = `rgba(255, 91, 52, ${(puzzle.feedbackTime / 1.1).toFixed(3)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(iris.centerX, iris.centerY, iris.radius * 1.04, 0, Math.PI * 2);
        ctx.stroke();
      }

      const button = this.getCheckButton(iris);
      const buttonGradient = ctx.createLinearGradient(button.x, button.y, button.x, button.y + button.height);
      if (puzzle.status === 'success') {
        buttonGradient.addColorStop(0, '#b4772f');
        buttonGradient.addColorStop(1, '#5e361b');
      } else if (puzzle.status === 'incorrect') {
        buttonGradient.addColorStop(0, '#8e3924');
        buttonGradient.addColorStop(1, '#421a17');
      } else {
        buttonGradient.addColorStop(0, '#684329');
        buttonGradient.addColorStop(1, '#2b1d18');
      }
      ctx.fillStyle = buttonGradient;
      roundedRectPath(ctx, button.x, button.y, button.width, button.height, button.height * 0.35);
      ctx.fill();
      ctx.strokeStyle =
        puzzle.status === 'success'
          ? PALETTE.cinderCore
          : puzzle.status === 'incorrect'
            ? '#ff7950'
            : 'rgba(223, 139, 83, 0.82)';
      ctx.lineWidth = puzzle.status === 'success' ? 2 : 1;
      ctx.stroke();

      ctx.font = `700 ${clamp(iris.radius * 0.12, 8, 11)}px system-ui, sans-serif`;
      ctx.fillStyle = PALETTE.textWarm;
      const buttonLabel =
        puzzle.status === 'success'
          ? 'MATCHED!'
          : puzzle.status === 'incorrect'
            ? 'MISALIGNED'
            : 'CHECK SHADOW';
      ctx.fillText(buttonLabel, iris.centerX, button.y + button.height * 0.52);
      ctx.restore();
      this.renderHintIndicator(ctx, iris, puzzleRings, hint, time);
    }

    renderHintIndicator(ctx, iris, puzzleRings, hint, time) {
      if (!hint || (hint.type !== 'rotation' && hint.type !== 'ring')) {
        return;
      }

      const ring = hint.type === 'ring' ? puzzleRings.rings[hint.ringIndex] : null;
      if (hint.type === 'ring' && !ring) {
        return;
      }
      const radius = ring ? iris.radius * ring.radiusRatio : iris.radius * 0.98;
      const baseAngle = ring ? ring.rotation : iris.rotation;
      const startAngle = baseAngle - Math.PI * 0.5;
      const endAngle = startAngle + hint.direction * 0.78;
      const tipX = iris.centerX + Math.cos(endAngle) * radius;
      const tipY = iris.centerY + Math.sin(endAngle) * radius;
      const tangentAngle = endAngle + hint.direction * Math.PI * 0.5;
      const headLength = Math.max(8, iris.radius * 0.11);

      ctx.save();
      ctx.globalAlpha = 0.78 + Math.sin(time * 4) * 0.18;
      ctx.strokeStyle = PALETTE.cinderCore;
      ctx.fillStyle = PALETTE.cinderCore;
      ctx.lineWidth = Math.max(3, iris.radius * 0.035);
      ctx.lineCap = 'round';
      ctx.shadowColor = PALETTE.amberGlow;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(
        iris.centerX,
        iris.centerY,
        radius,
        startAngle,
        endAngle,
        hint.direction < 0
      );
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(
        tipX - Math.cos(tangentAngle - 0.65) * headLength,
        tipY - Math.sin(tangentAngle - 0.65) * headLength
      );
      ctx.lineTo(
        tipX - Math.cos(tangentAngle + 0.65) * headLength,
        tipY - Math.sin(tangentAngle + 0.65) * headLength
      );
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  /**
   * Coordinates initialization, responsive canvas sizing, loading screen
   * transitions, and the core animation loop for Cinder Aperture.
   */
  class CinderApertureApp {
    constructor() {
      this.container = document.getElementById('game-container');
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
      this.loadingScreen = document.getElementById('loading-screen');
      this.loadingBarFill = document.getElementById('loading-bar-fill');
      this.loadingStatus = document.getElementById('loading-status');
      this.mainMenu = document.getElementById('main-menu');
      this.howPanel = document.getElementById('how-panel');
      this.settingsPanel = document.getElementById('settings-panel');
      this.pausePanel = document.getElementById('pause-panel');
      this.outcomePanel = document.getElementById('outcome-panel');
      this.gameHud = document.getElementById('game-hud');
      this.puzzleControls = document.getElementById('puzzle-controls');
      this.hintMessage = document.getElementById('hint-message');
      this.hintButton = document.getElementById('hint-button');
      this.apertureDecreaseButton = document.getElementById('aperture-decrease-button');
      this.apertureIncreaseButton = document.getElementById('aperture-increase-button');
      this.shapeControlGroup = document.getElementById('shape-control-group');
      this.shapeDecreaseButton = document.getElementById('shape-decrease-button');
      this.shapeIncreaseButton = document.getElementById('shape-increase-button');
      this.pauseButton = document.getElementById('pause-button');
      this.restartButton = document.getElementById('restart-button');
      this.countdownTimer = document.getElementById('countdown-timer');
      this.countdownValue = document.getElementById('countdown-value');
      this.hudLevelValue = document.getElementById('hud-level-value');
      this.hudDifficultyValue = document.getElementById('hud-difficulty-value');
      this.hudObjectiveValue = document.getElementById('hud-objective-value');
      this.hudInstructions = document.getElementById('hud-instructions');
      this.hudScoreValue = document.getElementById('hud-score-value');
      this.hudStreakValue = document.getElementById('hud-streak-value');
      this.hudProgressValue = document.getElementById('hud-progress-value');
      this.hudProgressBar = document.getElementById('hud-progress-bar');
      this.hudProgressFill = document.getElementById('hud-progress-fill');
      this.playButton = document.getElementById('play-button');
      this.howButton = document.getElementById('how-button');
      this.settingsButton = document.getElementById('settings-button');
      this.resumeButton = document.getElementById('resume-button');
      this.restartLevelButton = document.getElementById('restart-level-button');
      this.pauseSettingsButton = document.getElementById('pause-settings-button');
      this.pauseMenuButton = document.getElementById('pause-menu-button');
      this.retryButton = document.getElementById('retry-button');
      this.nextLevelButton = document.getElementById('next-level-button');
      this.outcomeMenuButton = document.getElementById('outcome-menu-button');
      this.completionContent = document.getElementById('completion-content');
      this.completionMessage = document.getElementById('completion-message');
      this.completionSilhouette = document.getElementById('completion-silhouette');
      this.completionPuzzleScore = document.getElementById('completion-puzzle-score');
      this.completionTimeBonus = document.getElementById('completion-time-bonus');
      this.completionTimeRemaining = document.getElementById('completion-time-remaining');
      this.completionRewardBonus = document.getElementById('completion-reward-bonus');
      this.completionRewardDetail = document.getElementById('completion-reward-detail');
      this.completionEarned = document.getElementById('completion-earned');
      this.gameOverContent = document.getElementById('game-over-content');
      this.gameOverScore = document.getElementById('game-over-score');
      this.bestScoreValue = document.getElementById('best-score-value');
      this.completedLevelsValue = document.getElementById('completed-levels-value');
      this.resetProgressButton = document.getElementById('reset-progress-button');
      this.difficultySelect = document.getElementById('difficulty-select');
      this.difficultyDescription = document.getElementById('difficulty-description');
      this.particlesToggle = document.getElementById('particles-toggle');
      this.motionToggle = document.getElementById('motion-toggle');
      this.soundToggle = document.getElementById('sound-toggle');
      this.pauseSoundToggle = document.getElementById('pause-sound-toggle');
      this.musicToggle = document.getElementById('music-toggle');
      this.volumeSliders = [
        document.getElementById('volume-slider'),
      ];
      this.volumeValues = [
        document.getElementById('volume-value'),
      ];
      this.fullscreenButton = document.getElementById('fullscreen-button');
      this.hudCheckButton = document.getElementById('hud-check-button');

      this.audio = new GameAudio();
      this.settingsReturnToPause = false;
      this.state = GameState.LOADING;
      this.viewport = { width: 0, height: 0, dpr: 1 };
      this.lastTimestamp = 0;
      this.elapsedSeconds = 0;
      this.score = 0;
      this.currentStreak = 0;
      this.lastPuzzleScore = 0;
      this.lastTimeBonus = 0;
      this.lastStreakBonus = 0;
      this.lastMilestoneBonus = 0;
      this.timerRemainingSeconds = DIFFICULTY_PROFILES.normal.baseTimeLimitSeconds;
      this.timerDeadline = null;
      this.completionTimeoutId = null;
      this.animationFrameId = null;
      this.currentHint = null;

      this.workshopRenderer = new WorkshopRenderer();
      this.puzzleInteraction = new PuzzleInteraction();
      this.irisShutter = new IrisShutter();
      this.shutterGearTrain = new ShutterGearTrain();
      this.puzzleRings = new PuzzleRingSystem();
      this.apertureLight = new ApertureLightSystem();
      this.shadowPuzzle = new ShadowPuzzle();
      this.shadowPuzzleRenderer = new ShadowPuzzleRenderer();
      this.levelTransition = document.getElementById('level-transition');
      this.levelTransitionValue = document.getElementById('level-transition-value');
      const savedProgress = this.loadProgress();
      this.unlockedLevel = savedProgress.unlockedLevel;
      this.highestCompletedLevel = savedProgress.highestCompletedLevel;
      this.bestScore = savedProgress.bestScore;
      this.difficulty = savedProgress.difficulty;
      this.startLevelIndex = this.highestCompletedLevel;
      this.shadowPuzzle.reset(this.startLevelIndex, this.difficulty);
      this.configureCurrentLevel();
      this.timerRemainingSeconds = this.shadowPuzzle.target.timeLimitSeconds;
      this.updatePlayButtonLabel();
      this.updateProgressSummary();
      this.updateDifficultyControls();
      this.updateAudioControls();

      this.handleResize = this.resizeCanvas.bind(this);
      this.loop = this.loop.bind(this);
    }

    /**
     * Boots the application: sets up responsive sizing, runs initial loading,
     * and starts the render loop.
     */
    async init() {
      if (!this.container || !this.canvas || !this.ctx) {
        throw new Error('Required game DOM elements are missing.');
      }

      this.resizeCanvas();
      this.bindEvents();
      this.startLoop();

      await this.loadInitialResources();
      this.finishLoading();
    }

    bindEvents() {
      window.addEventListener('resize', this.handleResize);
      document.addEventListener('visibilitychange', () => {
        this.updateCountdown(Date.now());
      });
      window.addEventListener('keydown', (event) => {
        if (this.state === GameState.PLAYING && this.shadowPuzzle.status !== 'success') {
          if (event.key.toLowerCase() === 'a' && this.puzzleRings.stepSelected(-1)) {
            event.preventDefault();
            this.audio.playEffect('gear');
            this.emitGearSparks();
          } else if (event.key.toLowerCase() === 'd' && this.puzzleRings.stepSelected(1)) {
            event.preventDefault();
            this.audio.playEffect('gear');
            this.emitGearSparks();
          } else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            this.irisShutter.isSelected = false;
            this.puzzleInteraction.navigate(-1, 0);
          } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            this.irisShutter.isSelected = false;
            this.puzzleInteraction.navigate(1, 0);
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            this.irisShutter.isSelected = false;
            this.puzzleInteraction.navigate(0, -1);
          } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            this.irisShutter.isSelected = false;
            this.puzzleInteraction.navigate(0, 1);
          } else if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
            event.preventDefault();
            if (!this.activateSelectedPuzzleObject()) {
              this.submitShadowPuzzle();
            }
          } else if (
            event.key.toLowerCase() === 'q' &&
            this.shadowPuzzle.target.mechanics.rotation
          ) {
            this.puzzleInteraction.select(-1);
            this.irisShutter.isSelected = true;
            this.irisShutter.rotateBy(-Math.PI / 12);
            this.audio.playEffect('shutter');
          } else if (
            event.key.toLowerCase() === 'e' &&
            this.shadowPuzzle.target.mechanics.rotation
          ) {
            this.puzzleInteraction.select(-1);
            this.irisShutter.isSelected = true;
            this.irisShutter.rotateBy(Math.PI / 12);
            this.audio.playEffect('shutter');
          } else if (event.key.toLowerCase() === 'o' && !event.repeat) {
            this.puzzleInteraction.select(-1);
            this.irisShutter.isSelected = true;
            this.irisShutter.toggle();
            this.audio.playEffect('shutter');
          } else if (event.key === '[') {
            this.puzzleInteraction.select(-1);
            this.irisShutter.adjustOpening(-0.08);
            this.audio.playEffect('shutter');
          } else if (event.key === ']') {
            this.puzzleInteraction.select(-1);
            this.irisShutter.adjustOpening(0.08);
            this.audio.playEffect('shutter');
          } else if (
            event.key.toLowerCase() === 'w' &&
            this.shadowPuzzle.target.mechanics.shape
          ) {
            this.puzzleInteraction.select(-1);
            this.irisShutter.adjustShape(0.25);
            this.audio.playEffect('shutter');
          } else if (
            event.key.toLowerCase() === 's' &&
            this.shadowPuzzle.target.mechanics.shape
          ) {
            this.puzzleInteraction.select(-1);
            this.irisShutter.adjustShape(-0.25);
            this.audio.playEffect('shutter');
          } else if (event.key.toLowerCase() === 'f' && !event.repeat) {
            this.submitShadowPuzzle();
          }
        }

        if (event.key === 'Escape') {
          if (this.closeOpenPanel()) {
            return;
          }
          if (this.state === GameState.PLAYING) {
            this.pauseGame();
          } else if (this.state === GameState.PAUSED) {
            this.resumeGame();
          }
        }
        if (event.key.toLowerCase() === 'p') {
          if (this.state === GameState.PLAYING) {
            this.pauseGame();
          } else if (this.state === GameState.PAUSED) {
            this.resumeGame();
          }
        }
      });

      document.addEventListener('click', (event) => {
        const target = event.target;
        const button = target instanceof Element ? target.closest('button') : null;
        if (button) {
          this.audio.playEffect('button');
        }
      });

      if (this.playButton) {
        this.playButton.addEventListener('click', () => this.startGame());
      }
      if (this.resumeButton) {
        this.resumeButton.addEventListener('click', () => this.resumeGame());
      }
      if (this.restartLevelButton) {
        this.restartLevelButton.addEventListener('click', () => this.restartLevel());
      }
      if (this.pauseSettingsButton) {
        this.pauseSettingsButton.addEventListener('click', () => this.openPausedSettings());
      }
      if (this.restartButton) {
        this.restartButton.addEventListener('click', () => this.restartLevel());
      }
      if (this.hudCheckButton) {
        this.hudCheckButton.addEventListener('click', () => {
          this.clearHint();
          this.submitShadowPuzzle();
        });
      }
      if (this.hintButton) {
        this.hintButton.addEventListener('click', () => this.showHint());
      }
      [
        [this.apertureDecreaseButton, 'opening', -0.08],
        [this.apertureIncreaseButton, 'opening', 0.08],
        [this.shapeDecreaseButton, 'shape', -0.25],
        [this.shapeIncreaseButton, 'shape', 0.25],
      ].forEach(([button, control, amount]) => {
        if (button) {
          button.addEventListener('click', () => this.adjustPuzzleControl(control, amount));
        }
      });
      if (this.pauseButton) {
        this.pauseButton.addEventListener('click', () => this.pauseGame());
      }
      if (this.pauseMenuButton) {
        this.pauseMenuButton.addEventListener('click', () => this.returnToMenu());
      }
      if (this.retryButton) {
        this.retryButton.addEventListener('click', () => {
          if (this.state === GameState.LEVEL_COMPLETE) {
            this.replayCompletedLevel();
          } else if (this.state === GameState.GAME_OVER) {
            this.retryFailedLevel();
          }
        });
      }
      if (this.nextLevelButton) {
        this.nextLevelButton.addEventListener('click', () => this.startNextLevel());
      }
      if (this.outcomeMenuButton) {
        this.outcomeMenuButton.addEventListener('click', () => this.returnToMenu());
      }
      if (this.howButton) {
        this.howButton.addEventListener('click', () => this.openPanel(this.howPanel));
      }
      if (this.settingsButton) {
        this.settingsButton.addEventListener('click', () => this.openPanel(this.settingsPanel));
      }
      if (this.resetProgressButton) {
        this.resetProgressButton.addEventListener('click', () => this.resetProgress());
      }
      if (this.difficultySelect) {
        this.difficultySelect.addEventListener('change', () => {
          this.setDifficulty(this.difficultySelect.value);
        });
      }

      document.querySelectorAll('[data-close-panel]').forEach((button) => {
        button.addEventListener('click', () => this.closeOpenPanel());
      });
      if (this.levelTransition) {
        this.levelTransition.addEventListener('animationend', () => {
          this.levelTransition.hidden = true;
        });
      }

      if (this.particlesToggle) {
        this.particlesToggle.addEventListener('change', () => {
          this.workshopRenderer.setParticlesEnabled(this.particlesToggle.checked);
        });
      }
      if (this.motionToggle) {
        this.motionToggle.addEventListener('change', () => {
          this.workshopRenderer.reducedMotion = this.motionToggle.checked;
          document.body.classList.toggle('reduced-motion', this.motionToggle.checked);
        });
      }
      [this.soundToggle, this.pauseSoundToggle].forEach((toggle) => {
        if (toggle) {
          toggle.addEventListener('change', () => this.setSoundEnabled(toggle.checked));
        }
      });
      if (this.musicToggle) {
        this.musicToggle.addEventListener('change', () => {
          this.setMusicEnabled(this.musicToggle.checked);
        });
      }
      this.volumeSliders.forEach((slider) => {
        if (slider) {
          slider.addEventListener('input', () => this.setAudioVolume(Number(slider.value)));
        }
      });
      if (this.fullscreenButton) {
        this.fullscreenButton.addEventListener('click', () => this.toggleFullscreen());
      }
      document.addEventListener('fullscreenchange', () => this.updateFullscreenLabel());

      this.canvas.addEventListener('pointermove', (event) => {
        if (this.state !== GameState.PLAYING) {
          this.puzzleInteraction.hoverIndex = -1;
          this.puzzleRings.hoveredIndex = -1;
          this.canvas.style.cursor = 'default';
          return;
        }
        const point = this.canvasPoint(event);
        if (!this.isCanvasPoint(point)) {
          this.puzzleRings.rejectMove();
          if (this.irisShutter.drag) {
            this.irisShutter.rejectInteraction();
          }
          return;
        }
        const previousRingRotation = this.puzzleRings.targetDriverRotation;
        if (this.puzzleRings.movePointer(point.x, point.y, event.pointerId, this.irisShutter)) {
          if (this.puzzleRings.targetDriverRotation !== previousRingRotation) {
            this.audio.playEffect('gear');
            this.emitGearSparks();
          }
          this.canvas.style.cursor = 'grabbing';
          return;
        }
        const hoveredRing = this.puzzleRings.hitTest(
          point.x,
          point.y,
          this.irisShutter
        );
        if (hoveredRing >= 0) {
          this.puzzleRings.hoveredIndex = hoveredRing;
          this.irisShutter.isHovered = false;
          this.canvas.style.cursor = 'grab';
          return;
        }
        this.puzzleRings.hoveredIndex = -1;
        if (this.shadowPuzzle.target.mechanics.rotation) {
          const previousShutterRotation = this.irisShutter.targetRotation;
          if (this.irisShutter.movePointer(point.x, point.y, event.pointerId)) {
            if (this.irisShutter.targetRotation !== previousShutterRotation) {
              this.audio.playEffect('shutter');
            }
            this.canvas.style.cursor = 'grabbing';
            return;
          }
        } else {
          this.irisShutter.isHovered = false;
        }
        if (
          this.shadowPuzzleRenderer.containsCheckButton(point.x, point.y, this.irisShutter)
        ) {
          this.canvas.style.cursor = this.shadowPuzzle.status === 'success' ? 'default' : 'pointer';
          return;
        }
        if (this.shadowPuzzle.target.mechanics.rotation && this.irisShutter.isHovered) {
          this.canvas.style.cursor = 'grab';
          return;
        }
        const index = this.puzzleInteraction.hitTest(point.x, point.y);
        this.canvas.style.cursor = index >= 0 ? 'pointer' : 'default';
      });

      this.canvas.addEventListener('pointerleave', () => {
        if (this.irisShutter.drag || this.puzzleRings.drag) {
          return;
        }
        this.irisShutter.isHovered = false;
        this.puzzleRings.hoveredIndex = -1;
        this.puzzleInteraction.hoverIndex = -1;
        this.puzzleInteraction.isPointerInside = false;
        this.canvas.style.cursor = 'default';
      });

      this.canvas.addEventListener('pointerdown', (event) => {
        if (this.state !== GameState.PLAYING) {
          return;
        }
        if (event.button !== 0 || this.irisShutter.drag || this.puzzleRings.drag) {
          return;
        }
        const point = this.canvasPoint(event);
        if (!this.isCanvasPoint(point)) {
          return;
        }
        if (this.shadowPuzzle.status === 'success') {
          return;
        }
        this.clearHint();
        if (
          this.shadowPuzzleRenderer.containsCheckButton(point.x, point.y, this.irisShutter)
        ) {
          event.preventDefault();
          this.submitShadowPuzzle();
          return;
        }
        if (this.puzzleRings.beginPointer(point.x, point.y, event.pointerId, this.irisShutter)) {
          this.irisShutter.isSelected = false;
          event.preventDefault();
          this.canvas.setPointerCapture(event.pointerId);
          this.canvas.style.cursor = 'grabbing';
          return;
        }
        if (
          this.shadowPuzzle.target.mechanics.rotation &&
          this.irisShutter.beginPointer(point.x, point.y, event.pointerId)
        ) {
          this.puzzleInteraction.select(-1);
          this.irisShutter.isSelected = true;
          event.preventDefault();
          this.canvas.setPointerCapture(event.pointerId);
          this.canvas.style.cursor = 'grabbing';
          return;
        }
        const index = this.puzzleInteraction.hitTest(point.x, point.y);
        if (index >= 0) {
          this.irisShutter.isSelected = false;
          event.preventDefault();
          this.puzzleInteraction.select(index);
          this.activateSelectedPuzzleObject();
        } else {
          this.irisShutter.isSelected = false;
          this.puzzleInteraction.select(-1);
        }
      });

      this.canvas.addEventListener(
        'wheel',
        (event) => {
          if (this.state !== GameState.PLAYING || this.shadowPuzzle.status === 'success') {
            return;
          }
          const point = this.canvasPoint(event);
          if (!this.irisShutter.contains(point.x, point.y)) {
            return;
          }
          this.clearHint();
          event.preventDefault();
          this.puzzleInteraction.select(-1);
          const previousOpening = this.irisShutter.targetOpening;
          this.irisShutter.adjustOpening(event.deltaY < 0 ? 0.08 : -0.08);
          if (this.irisShutter.targetOpening !== previousOpening) {
            this.audio.playEffect('shutter');
          }
        },
        { passive: false }
      );

      this.canvas.addEventListener('pointerup', (event) => {
        const point = this.canvasPoint(event);
        const pointInside = this.isCanvasPoint(point);
        const previousRingRotation = this.puzzleRings.targetDriverRotation;
        if (this.puzzleRings.endPointer(event.pointerId, pointInside)) {
          if (this.puzzleRings.targetDriverRotation !== previousRingRotation) {
            this.audio.playEffect('gear');
            this.emitGearSparks();
          }
          if (this.canvas.hasPointerCapture(event.pointerId)) {
            this.canvas.releasePointerCapture(event.pointerId);
          }
          this.canvas.style.cursor = pointInside ? 'grab' : 'default';
          return;
        }
        const previousShutterOpening = this.irisShutter.targetOpening;
        const previousShutterRotation = this.irisShutter.targetRotation;
        if (this.irisShutter.endPointer(event.pointerId, pointInside)) {
          if (
            this.irisShutter.targetOpening !== previousShutterOpening ||
            this.irisShutter.targetRotation !== previousShutterRotation
          ) {
            this.audio.playEffect('shutter');
          }
          if (this.canvas.hasPointerCapture(event.pointerId)) {
            this.canvas.releasePointerCapture(event.pointerId);
          }
          this.irisShutter.isHovered = this.irisShutter.contains(point.x, point.y);
          this.canvas.style.cursor = this.irisShutter.isHovered ? 'grab' : 'default';
        }
      });

      this.canvas.addEventListener('pointercancel', () => {
        this.puzzleRings.cancelPointer();
        this.irisShutter.cancelPointer();
        this.canvas.style.cursor = 'default';
      });

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(this.handleResize);
        this.resizeObserver.observe(this.container);
      }
    }

    canvasPoint(event) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * this.viewport.width,
        y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * this.viewport.height,
      };
    }

    isCanvasPoint(point) {
      return Collision2D.pointInRect(point.x, point.y, {
        x: 0,
        y: 0,
        width: this.viewport.width,
        height: this.viewport.height,
      });
    }

    /**
     * Matches the canvas backing store to the container dimensions and DPR
     * so rendering stays crisp across screen sizes.
     */
    resizeCanvas() {
      const rect = this.container.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DEVICE_PIXEL_RATIO);

      if (
        this.viewport.width === width &&
        this.viewport.height === height &&
        this.viewport.dpr === dpr
      ) {
        return;
      }

      this.viewport = { width, height, dpr };
      this.canvas.width = Math.floor(width * dpr);
      this.canvas.height = Math.floor(height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    /**
     * Placeholder initialization sequence for future asset/audio preloading.
     */
    async loadInitialResources() {
      const steps = [
        { progress: 30, label: 'Preparing workshop...' },
        { progress: 70, label: 'Stoking furnace...' },
        { progress: 100, label: 'Ready' },
      ];

      for (const step of steps) {
        this.updateLoadingUI(step.progress, step.label);
        await this.wait(220);
      }
    }

    updateLoadingUI(progress, label) {
      if (this.loadingBarFill) {
        this.loadingBarFill.style.width = `${progress}%`;
      }
      if (this.loadingStatus) {
        this.loadingStatus.textContent = label;
      }
    }

    startGame() {
      this.score = 0;
      this.currentStreak = 0;
      this.startLevelIndex = this.highestCompletedLevel;
      this.transitionTo(GameState.PLAYING);
    }

    loadProgress() {
      const defaultProgress = {
        unlockedLevel: 1,
        highestCompletedLevel: 0,
        bestScore: 0,
        difficulty: 'normal',
      };

      try {
        const savedProgress = window.localStorage.getItem(GAME_PROGRESS_STORAGE_KEY);
        if (savedProgress !== null) {
          const parsedProgress = JSON.parse(savedProgress);
          if (
            !parsedProgress ||
            typeof parsedProgress !== 'object' ||
            Array.isArray(parsedProgress)
          ) {
            console.warn('Saved game progress is invalid; starting with fresh progress.');
            return defaultProgress;
          }
          if (parsedProgress.version !== 1 && parsedProgress.version !== 2) {
            console.warn(
              'Saved game progress has an unsupported version; starting with fresh progress.'
            );
            return defaultProgress;
          }

          const unlockedLevel =
            Number.isSafeInteger(parsedProgress.unlockedLevel) &&
            parsedProgress.unlockedLevel >= 1 &&
            parsedProgress.unlockedLevel < Number.MAX_SAFE_INTEGER
              ? parsedProgress.unlockedLevel
              : defaultProgress.unlockedLevel;
          const bestScore =
            Number.isSafeInteger(parsedProgress.bestScore) && parsedProgress.bestScore >= 0
              ? parsedProgress.bestScore
              : defaultProgress.bestScore;
          const difficulty = Object.prototype.hasOwnProperty.call(
            DIFFICULTY_PROFILES,
            parsedProgress.difficulty
          )
            ? parsedProgress.difficulty
            : defaultProgress.difficulty;
          const savedHighest =
            Number.isSafeInteger(parsedProgress.highestCompletedLevel) &&
            parsedProgress.highestCompletedLevel >= 0 &&
            parsedProgress.highestCompletedLevel < Number.MAX_SAFE_INTEGER
              ? parsedProgress.highestCompletedLevel
              : unlockedLevel - 1;
          const legacyHighest = Array.isArray(parsedProgress.completedLevels)
            ? parsedProgress.completedLevels.reduce(
                (highest, level) =>
                Number.isSafeInteger(level) &&
                level >= 0 &&
                level < Number.MAX_SAFE_INTEGER &&
                level > highest
                  ? level
                  : highest,
                0
              )
            : 0;
          const highestCompletedLevel = Math.max(
            savedHighest,
            legacyHighest,
            unlockedLevel - 1
          );

          return {
            highestCompletedLevel,
            unlockedLevel: highestCompletedLevel + 1,
            bestScore,
            difficulty,
          };
        }

        const legacySavedLevel = window.localStorage.getItem(LEGACY_UNLOCKED_LEVEL_STORAGE_KEY);
        const legacyLevel = legacySavedLevel === null ? 1 : Number(legacySavedLevel);
        const unlockedLevel =
          Number.isSafeInteger(legacyLevel) &&
          legacyLevel >= 1 &&
          legacyLevel < Number.MAX_SAFE_INTEGER
            ? legacyLevel
            : defaultProgress.unlockedLevel;
        return {
          ...defaultProgress,
          unlockedLevel,
          highestCompletedLevel: unlockedLevel - 1,
        };
      } catch (error) {
        console.warn('Saved game progress could not be loaded:', error);
        return defaultProgress;
      }
    }

    saveProgress() {
      try {
        window.localStorage.setItem(
          GAME_PROGRESS_STORAGE_KEY,
          JSON.stringify({
            version: 2,
            unlockedLevel: this.unlockedLevel,
            highestCompletedLevel: this.highestCompletedLevel,
            bestScore: this.bestScore,
            difficulty: this.difficulty,
          })
        );
        window.localStorage.removeItem(LEGACY_UNLOCKED_LEVEL_STORAGE_KEY);
      } catch (error) {
        console.warn('Saved game progress could not be stored:', error);
      }
    }

    updateProgressSummary() {
      if (this.bestScoreValue) {
        this.bestScoreValue.textContent = this.bestScore.toLocaleString('en-US');
      }
      if (this.completedLevelsValue) {
        this.completedLevelsValue.textContent =
          String(this.highestCompletedLevel);
      }
    }

    updateDifficultyControls() {
      const profile = DIFFICULTY_PROFILES[this.difficulty];
      if (this.difficultySelect) {
        this.difficultySelect.value = this.difficulty;
      }
      if (this.difficultyDescription && profile) {
        this.difficultyDescription.textContent = profile.description;
      }
      if (this.hudDifficultyValue && profile) {
        this.hudDifficultyValue.textContent = profile.label;
      }
    }

    setDifficulty(difficulty) {
      if (!DIFFICULTY_PROFILES[difficulty]) {
        this.updateDifficultyControls();
        return false;
      }
      if (difficulty === this.difficulty) {
        return true;
      }

      const isActiveLevel =
        this.state === GameState.PLAYING || this.state === GameState.PAUSED;
      const levelIndex = isActiveLevel
        ? this.shadowPuzzle.levelIndex
        : this.startLevelIndex;
      this.difficulty = difficulty;
      this.clearHint();
      this.timerDeadline = null;
      this.puzzleInteraction.reset();
      this.shutterGearTrain.reset();
      this.shadowPuzzle.reset(levelIndex, difficulty);
      this.configureCurrentLevel();
      this.timerRemainingSeconds = this.shadowPuzzle.target.timeLimitSeconds;
      this.renderCountdown();
      this.updateHUD();
      this.updateDifficultyControls();
      this.saveProgress();

      if (this.state === GameState.PLAYING) {
        this.timerDeadline = Date.now() + this.timerRemainingSeconds * 1000;
        this.renderCountdown();
      }
      return true;
    }

    resetProgress() {
      if (!window.confirm('Reset all saved game progress? This cannot be undone.')) {
        return;
      }

      this.unlockedLevel = 1;
      this.highestCompletedLevel = 0;
      this.bestScore = 0;
      this.currentStreak = 0;
      this.startLevelIndex = 0;
      this.timerDeadline = null;
      this.saveProgress();
      this.updatePlayButtonLabel();
      this.updateProgressSummary();
      this.resetRun(0);
    }

    updatePlayButtonLabel() {
      const label = this.playButton ? this.playButton.querySelector('span:last-child') : null;
      if (label) {
        label.textContent =
          this.unlockedLevel > 1 ? `Continue - Level ${this.unlockedLevel}` : 'Play Game';
      }
    }

    updateAudioControls() {
      [this.soundToggle, this.pauseSoundToggle].forEach((toggle) => {
        if (toggle) {
          toggle.checked = this.audio.enabled;
        }
      });
      if (this.musicToggle) {
        this.musicToggle.checked = this.audio.musicEnabled;
      }
      this.volumeSliders.forEach((slider) => {
        if (slider) {
          slider.value = String(this.audio.volume);
        }
      });
      this.volumeValues.forEach((value) => {
        if (value) {
          value.textContent = `${Math.round(this.audio.volume * 100)}%`;
        }
      });
    }

    setSoundEnabled(enabled) {
      this.audio.setEnabled(enabled);
      this.updateAudioControls();
    }

    setMusicEnabled(enabled) {
      this.audio.setMusicEnabled(enabled);
      this.updateAudioControls();
    }

    setAudioVolume(volume) {
      this.audio.setVolume(volume);
      this.updateAudioControls();
    }

    unlockNextLevel() {
      const completedLevel = this.shadowPuzzle.levelIndex + 1;
      const newlyCompleted = completedLevel > this.highestCompletedLevel;
      this.highestCompletedLevel = Math.max(
        this.highestCompletedLevel,
        completedLevel
      );
      this.unlockedLevel = this.highestCompletedLevel + 1;
      this.updatePlayButtonLabel();
      return newlyCompleted;
    }

    configureCurrentLevel() {
      const level = this.shadowPuzzle.target;
      this.irisShutter.configureBladeCount(level.bladeCount);
      this.puzzleRings.configure(level.ringCount, level.gearToothCounts);
      this.apertureLight.reset();
    }

    restartLevel() {
      if (this.state !== GameState.PLAYING && this.state !== GameState.PAUSED) {
        return false;
      }

      this.clearHint();
      this.timerDeadline = null;
      this.lastPuzzleScore = 0;
      this.lastTimeBonus = 0;
      this.lastStreakBonus = 0;
      this.lastMilestoneBonus = 0;
      this.puzzleInteraction.reset();
      this.shutterGearTrain.reset();
      this.shadowPuzzle.reset(this.shadowPuzzle.levelIndex);
      this.configureCurrentLevel();
      this.timerRemainingSeconds = this.shadowPuzzle.target.timeLimitSeconds;
      this.renderCountdown();
      this.updateHUD();

      if (this.state === GameState.PAUSED) {
        this.transitionTo(GameState.PLAYING);
        return true;
      }

      this.timerDeadline =
        Date.now() + this.timerRemainingSeconds * 1000;
      this.renderCountdown();
      this.canvas.focus({ preventScroll: true });
      return true;
    }

    startNextLevel() {
      if (this.state !== GameState.LEVEL_COMPLETE) {
        return false;
      }

      const nextLevelIndex = this.shadowPuzzle.levelIndex + 1;
      this.shadowPuzzle.reset(nextLevelIndex);
      this.puzzleInteraction.reset();
      this.shutterGearTrain.reset();
      this.configureCurrentLevel();
      this.timerRemainingSeconds = this.shadowPuzzle.target.timeLimitSeconds;
      this.lastPuzzleScore = 0;
      this.lastTimeBonus = 0;
      this.lastStreakBonus = 0;
      this.lastMilestoneBonus = 0;
      this.startLevelIndex = nextLevelIndex;
      this.updateHUD();
      this.transitionTo(GameState.PLAYING);
      this.showLevelTransition(nextLevelIndex + 1);
      return true;
    }

    showLevelTransition(levelNumber) {
      if (!this.levelTransition || !this.levelTransitionValue) {
        return;
      }

      this.levelTransitionValue.textContent = String(levelNumber);
      this.levelTransition.hidden = false;
    }

    replayCompletedLevel() {
      if (this.state !== GameState.LEVEL_COMPLETE) {
        return false;
      }

      const currentLevelIndex = this.shadowPuzzle.levelIndex;
      this.shadowPuzzle.reset(currentLevelIndex);
      this.puzzleInteraction.reset();
      this.shutterGearTrain.reset();
      this.configureCurrentLevel();
      this.timerRemainingSeconds = this.shadowPuzzle.target.timeLimitSeconds;
      this.lastPuzzleScore = 0;
      this.lastTimeBonus = 0;
      this.lastStreakBonus = 0;
      this.lastMilestoneBonus = 0;
      this.updateHUD();
      this.transitionTo(GameState.PLAYING);
      return true;
    }

    retryFailedLevel() {
      if (this.state !== GameState.GAME_OVER) {
        return false;
      }

      const failedLevelIndex = this.shadowPuzzle.levelIndex;
      this.timerDeadline = null;
      this.lastPuzzleScore = 0;
      this.lastTimeBonus = 0;
      this.lastStreakBonus = 0;
      this.lastMilestoneBonus = 0;
      this.puzzleInteraction.reset();
      this.shutterGearTrain.reset();
      this.shadowPuzzle.reset(failedLevelIndex);
      this.configureCurrentLevel();
      this.timerRemainingSeconds = this.shadowPuzzle.target.timeLimitSeconds;
      this.renderCountdown();
      this.updateHUD();
      this.transitionTo(GameState.PLAYING);
      return true;
    }

    resetRun(levelIndex = this.startLevelIndex) {
      this.elapsedSeconds = 0;
      this.score = 0;
      this.currentStreak = 0;
      this.lastPuzzleScore = 0;
      this.lastTimeBonus = 0;
      this.lastStreakBonus = 0;
      this.lastMilestoneBonus = 0;
      this.puzzleInteraction.reset();
      this.shutterGearTrain.reset();
      this.shadowPuzzle.reset(levelIndex);
      this.configureCurrentLevel();
      this.timerRemainingSeconds = this.shadowPuzzle.target.timeLimitSeconds;
      this.renderCountdown();
      this.updateHUD();
    }

    updateHUD() {
      const target = this.shadowPuzzle.target;

      if (this.hudLevelValue) {
        this.hudLevelValue.textContent =
          `Level ${this.shadowPuzzle.levelIndex + 1}`;
      }
      if (this.shapeControlGroup) {
        this.shapeControlGroup.hidden = !target.mechanics.shape;
      }
      this.updateDifficultyControls();
      if (this.hudObjectiveValue) {
        let objective;
        if (
          this.shadowPuzzle.status === 'success' ||
          this.shadowPuzzle.status === 'incorrect'
        ) {
          objective = this.shadowPuzzle.feedbackMessage;
        } else if (this.shadowPuzzle.status === 'complete') {
          objective = 'Puzzle solved! Forging the next level...';
        } else {
          objective = `Match the ${target.targetSilhouette} aperture`;
        }
        this.hudObjectiveValue.textContent = objective;
      }
      if (this.hudInstructions) {
        const instructions = [];
        if (target.mechanicIntroduction) {
          instructions.push(`${target.mechanicIntroduction}.`);
        }
        instructions.push('Use the Aperture buttons to match the opening.');
        if (target.mechanics.rotation) {
          instructions.push('Click or drag the shutter to rotate it.');
        }
        if (target.mechanics.shape) {
          instructions.push('Use the Shape buttons to match the contour.');
        }
        if (target.mechanics.rings) {
          instructions.push(
            `Drag the ${target.ringCount === 1 ? 'ring' : 'rings'} to align their gold markers.`
          );
        }
        if (target.mechanics.gears) {
          instructions.push('Connected gears move neighboring rings together.');
        }
        instructions.push('Press Hint if you need help.');
        this.hudInstructions.textContent = instructions.join(' ');
      }
      if (this.hudScoreValue) {
        this.hudScoreValue.textContent = this.score.toLocaleString('en-US');
      }
      if (this.hudStreakValue) {
        this.hudStreakValue.textContent = `Streak x${this.currentStreak}`;
      }
      if (this.hudProgressValue) {
        const alignment = Math.round(
          this.shadowPuzzle.alignmentProgress(this.irisShutter, this.puzzleRings) * 100
        );
        this.hudProgressValue.textContent = `${alignment}% aligned`;
        if (this.hudProgressBar) {
          this.hudProgressBar.setAttribute('aria-valuenow', String(alignment));
        }
        if (this.hudProgressFill) {
          this.hudProgressFill.style.width = `${alignment}%`;
        }
      }
      if (this.hudProgressBar) {
        this.hudProgressBar.setAttribute('aria-valuemax', '100');
      }
    }

    adjustPuzzleControl(control, amount) {
      if (this.state !== GameState.PLAYING || this.shadowPuzzle.status === 'success') {
        return false;
      }
      if (control === 'shape' && !this.shadowPuzzle.target.mechanics.shape) {
        return false;
      }

      this.clearHint();
      if (control === 'opening') {
        this.irisShutter.adjustOpening(amount);
      } else {
        this.irisShutter.adjustShape(amount);
      }
      this.audio.playEffect('shutter');
      this.updateHUD();
      return true;
    }

    showHint() {
      if (
        this.state !== GameState.PLAYING ||
        this.shadowPuzzle.status === 'success' ||
        !this.hintMessage
      ) {
        return false;
      }

      const target = this.shadowPuzzle.target;
      const aperture = target.apertureConfiguration;
      const conditions = this.shadowPuzzle.evaluate(
        this.irisShutter,
        this.puzzleRings
      ).conditions;
      let hint = null;
      let message;
      let controlButton = null;

      if (!conditions.openingSetting) {
        const direction = aperture.opening > this.irisShutter.targetOpening ? 1 : -1;
        const label = direction > 0 ? 'larger' : 'smaller';
        message = `Make the aperture ${label} with the highlighted button.`;
        controlButton =
          direction > 0 ? this.apertureIncreaseButton : this.apertureDecreaseButton;
        hint = { type: 'opening', direction };
      } else if (!conditions.openingSettled) {
        message = 'The aperture is moving into place. Give it a moment.';
        hint = { type: 'settle', focus: 'shutter' };
      } else if (!conditions.shapeSetting) {
        const direction = aperture.shapeDepth > this.irisShutter.targetShapeDepth ? 1 : -1;
        const label = direction > 0 ? 'sharper' : 'smoother';
        message = `Make the shutter ${label} with the highlighted button.`;
        controlButton = direction > 0 ? this.shapeIncreaseButton : this.shapeDecreaseButton;
        hint = { type: 'shape', direction };
      } else if (!conditions.shapeSettled) {
        message = 'The shutter shape is changing. Give it a moment.';
        hint = { type: 'settle', focus: 'shutter' };
      } else if (conditions.rotationSetting && !conditions.rotationSettled) {
        message = 'The shutter is turning into place. Give it a moment.';
        hint = { type: 'settle', focus: 'shutter' };
      } else if (!conditions.rotationSetting) {
        const period = (Math.PI * 2) / this.irisShutter.bladeCount;
        const halfPeriod = period * 0.5;
        const delta =
          ((aperture.rotation - this.irisShutter.targetRotation + halfPeriod) % period +
            period) %
            period -
          halfPeriod;
        const direction = Math.sign(delta) || 1;
        message =
          direction > 0
            ? 'Turn the shutter clockwise. Click for a small turn or drag it.'
            : 'Turn the shutter counter-clockwise. Drag it to line up the shadow.';
        hint = { type: 'rotation', direction };
      } else if (!conditions.ringPositions) {
        const ringIndex = this.puzzleRings.rings.findIndex((ring, index) => {
          const targetAngle = target.ringPositions[index];
          const targetSettingError = this.puzzleRings.shortestAngleDelta(
            targetAngle - this.puzzleRings.targetDriverRotation * ring.ratio
          );
          const settledError = this.puzzleRings.shortestAngleDelta(
            targetAngle - ring.rotation
          );
          return (
            Math.abs(targetSettingError) > 0.005 ||
            Math.abs(settledError) > 0.07
          );
        });
        const selectedRing = Math.max(0, ringIndex);
        const ring = this.puzzleRings.rings[selectedRing];
        const targetSettingError = this.puzzleRings.shortestAngleDelta(
          target.ringPositions[selectedRing] -
            this.puzzleRings.targetDriverRotation * ring.ratio
        );
        const currentError = this.puzzleRings.shortestAngleDelta(
          target.ringPositions[selectedRing] - ring.rotation
        );
        const directionError =
          Math.abs(targetSettingError) > 0.005 ? targetSettingError : currentError;
        const direction = Math.sign(directionError) || 1;
        message = `Drag ring ${selectedRing + 1} ${
          direction > 0 ? 'clockwise' : 'counter-clockwise'
        } until its white marker meets the gold marker.`;
        hint = { type: 'ring', ringIndex: selectedRing, direction };
      } else {
        message = 'Everything is lined up. Press Check Shadow!';
      }

      this.clearHint();
      this.currentHint = hint
        ? { ...hint, expiresAt: this.elapsedSeconds + 6 }
        : null;
      if (controlButton) {
        controlButton.classList.add('is-hint-target');
      }
      if (hint && hint.type === 'ring') {
        this.puzzleRings.selectedIndex = hint.ringIndex;
      } else if (hint && (hint.type !== 'settle' || hint.focus === 'shutter')) {
        this.irisShutter.isSelected = true;
      }
      this.hintMessage.textContent = message;
      this.hintMessage.hidden = false;
      return true;
    }

    clearHint() {
      if (!this.currentHint && (!this.hintMessage || this.hintMessage.hidden)) {
        return;
      }

      [
        this.apertureDecreaseButton,
        this.apertureIncreaseButton,
        this.shapeDecreaseButton,
        this.shapeIncreaseButton,
      ].forEach((button) => {
        if (button) {
          button.classList.remove('is-hint-target');
        }
      });
      if (this.currentHint && this.currentHint.type === 'ring') {
        this.puzzleRings.selectedIndex = -1;
      }
      if (
        this.currentHint &&
        ['opening', 'shape', 'rotation'].includes(this.currentHint.type)
      ) {
        this.irisShutter.isSelected = false;
      }
      this.currentHint = null;
      if (this.hintMessage) {
        this.hintMessage.textContent = '';
        this.hintMessage.hidden = true;
      }
    }

    updateCountdown(now) {
      if (this.state !== GameState.PLAYING || this.timerDeadline === null) {
        return;
      }

      if (this.shadowPuzzle.status !== 'success') {
        this.timerRemainingSeconds = Math.max(0, (this.timerDeadline - now) / 1000);
      }
      this.renderCountdown();
      if (this.timerRemainingSeconds <= 0) {
        this.gameOver();
      }
    }

    renderCountdown() {
      if (this.countdownValue) {
        const totalSeconds = Math.ceil(this.timerRemainingSeconds);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        this.countdownValue.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
        this.countdownValue.setAttribute('datetime', `PT${totalSeconds}S`);
      }
      const isLow = this.state === GameState.PLAYING &&
        this.timerRemainingSeconds <= LOW_TIME_WARNING_SECONDS;
      const isCritical = isLow && this.timerRemainingSeconds <= 8;
      if (this.countdownTimer) {
        this.countdownTimer.classList.toggle('is-warning', isLow);
        this.countdownTimer.classList.toggle('is-critical', isCritical);
      }
      if (this.container) {
        this.container.classList.toggle('is-critical', isCritical);
      }
    }

    activateSelectedPuzzleObject() {
      const activated = this.puzzleInteraction.activateSelected();
      if (activated) {
        const object = this.puzzleInteraction.objects[this.puzzleInteraction.selectedIndex];
        this.audio.playEffect(object && object.type === 'gear' ? 'gear' : 'shutter');
      }
      return activated;
    }

    emitGearSparks() {
      const ring = this.puzzleRings.rings[this.puzzleRings.selectedIndex];
      if (!ring) {
        return;
      }
      const radius = this.irisShutter.radius * ring.radiusRatio;
      const angle = ring.rotation;
      this.workshopRenderer.emitGearSparks(
        this.irisShutter.centerX + Math.cos(angle) * radius,
        this.irisShutter.centerY + Math.sin(angle) * radius,
        this.elapsedSeconds
      );
    }

    submitShadowPuzzle() {
      this.updateCountdown(Date.now());
      if (this.state !== GameState.PLAYING) {
        return false;
      }

      const submitted = this.shadowPuzzle.submit(this.irisShutter, this.puzzleRings);
      if (submitted) {
        this.audio.playEffect('success');
        this.workshopRenderer.emitSolvedGlow(
          this.irisShutter.centerX,
          this.irisShutter.centerY,
          this.irisShutter.radius
        );
        this.timerRemainingSeconds = Math.max(
          0,
          (this.timerDeadline - Date.now()) / 1000
        );
        this.timerDeadline = null;
        this.renderCountdown();
      } else if (this.shadowPuzzle.status === 'incorrect') {
        this.audio.playEffect('failure');
      }
      this.updateHUD();
      return submitted;
    }

    pauseGame() {
      this.transitionTo(GameState.PAUSED);
    }

    resumeGame() {
      this.transitionTo(GameState.PLAYING);
    }

    completeLevel() {
      this.transitionTo(GameState.LEVEL_COMPLETE);
      this.completionTimeoutId = window.setTimeout(() => {
        this.completionTimeoutId = null;
        this.startNextLevel();
      }, AUTO_ADVANCE_DELAY_MS);
    }

    gameOver() {
      this.audio.playEffect('failure');
      this.currentStreak = 0;
      this.transitionTo(GameState.GAME_OVER);
    }

    returnToMenu() {
      this.transitionTo(GameState.MENU);
    }

    transitionTo(nextState) {
      if (!Object.values(GameState).includes(nextState)) {
        console.warn(`Invalid game state: ${nextState}`);
        return false;
      }

      const previousState = this.state;
      if (previousState === nextState) {
        return true;
      }
      if (nextState !== GameState.PLAYING) {
        this.clearHint();
      }
      if (
        nextState !== GameState.PLAYING &&
        nextState !== GameState.PAUSED &&
        this.levelTransition
      ) {
        this.levelTransition.hidden = true;
      }
      if (nextState !== GameState.LEVEL_COMPLETE && this.completionTimeoutId !== null) {
        window.clearTimeout(this.completionTimeoutId);
        this.completionTimeoutId = null;
      }

      this.state = nextState;
      if (nextState !== GameState.PAUSED) {
        this.settingsReturnToPause = false;
      }
      this.canvas.dataset.gameState = nextState;
      if (this.container) {
        this.container.classList.toggle('is-paused', nextState === GameState.PAUSED);
      }
      this.closeOpenPanel();
      this.closeStatePanels();
      this.renderCountdown();
      if (this.gameHud) {
        this.gameHud.hidden =
          nextState !== GameState.PLAYING && nextState !== GameState.PAUSED;
      }
      if (this.puzzleControls) {
        this.puzzleControls.hidden = nextState !== GameState.PLAYING;
      }

      switch (nextState) {
        case GameState.MENU:
          this.audio.stopWorkshop();
          this.showMenu();
          break;
        case GameState.PLAYING:
          this.startLoop();
          this.audio.startWorkshop();
          this.hideMenu();
          this.closeOutcomePanel();
          this.closePausePanel();
          if (
            previousState !== GameState.PAUSED &&
            previousState !== GameState.LEVEL_COMPLETE &&
            previousState !== GameState.GAME_OVER
          ) {
            this.resetRun();
          }
          this.timerDeadline = Date.now() + this.timerRemainingSeconds * 1000;
          this.renderCountdown();
          this.updateHUD();
          this.canvas.focus({ preventScroll: true });
          break;
        case GameState.PAUSED:
          this.audio.pauseWorkshop();
          if (this.timerDeadline !== null) {
            this.timerRemainingSeconds = Math.max(
              0,
              (this.timerDeadline - Date.now()) / 1000
            );
            this.timerDeadline = null;
            this.renderCountdown();
          }
          this.irisShutter.cancelPointer();
          this.puzzleRings.cancelPointer();
          if (this.pauseButton) {
            this.pauseButton.hidden = true;
          }
          this.openPanel(this.pausePanel);
          break;
        case GameState.LEVEL_COMPLETE:
        case GameState.GAME_OVER:
          this.audio.stopWorkshop();
          this.timerDeadline = null;
          if (this.pauseButton) {
            this.pauseButton.hidden = true;
          }
          if (nextState === GameState.LEVEL_COMPLETE) {
            this.openOutcome(GameState.LEVEL_COMPLETE);
          } else {
            this.openOutcome(GameState.GAME_OVER);
          }
          break;
        default:
          break;
      }

      window.dispatchEvent(
        new CustomEvent('cinder-state-change', {
          detail: { previousState, state: nextState },
        })
      );
      return true;
    }

    showMenu() {
      this.closePausePanel();
      this.closeOutcomePanel();
      if (this.pauseButton) {
        this.pauseButton.hidden = true;
      }
      if (this.mainMenu) {
        this.mainMenu.classList.add('is-active');
        this.mainMenu.removeAttribute('aria-hidden');
      }
    }

    hideMenu() {
      if (this.pauseButton) {
        this.pauseButton.hidden = false;
      }
      if (this.mainMenu) {
        this.mainMenu.classList.remove('is-active');
        this.mainMenu.setAttribute('aria-hidden', 'true');
      }
    }

    closeStatePanels() {
      this.closePausePanel();
      this.closeOutcomePanel();
    }

    closePausePanel() {
      this.closePanel(this.pausePanel);
    }

    closeOutcomePanel() {
      this.closePanel(this.outcomePanel);
    }

    openOutcome(outcome) {
      const title = document.getElementById('outcome-title');
      const eyebrow = document.getElementById('outcome-eyebrow');
      const retryLabel = this.retryButton ? this.retryButton.querySelector('span') : null;
      const completed = outcome === GameState.LEVEL_COMPLETE;
      const gameOver = outcome === GameState.GAME_OVER;
      if (title) {
        title.textContent = completed ? 'Puzzle Solved!' : 'The Forge Has Gone Dark';
      }
      if (eyebrow) {
        eyebrow.textContent = completed ? 'The pattern is forged' : 'The furnace light has faded';
      }
      if (retryLabel) {
        retryLabel.textContent = completed ? 'Replay Level' : 'Retry Level';
      }
      if (this.nextLevelButton) {
        this.nextLevelButton.hidden = !completed;
      }
      if (this.completionContent) {
        this.completionContent.hidden = !completed;
      }
      if (this.gameOverContent) {
        this.gameOverContent.hidden = !gameOver;
      }
      if (this.gameOverScore && gameOver) {
        this.gameOverScore.textContent = this.score.toLocaleString('en-US');
      }
      if (this.outcomePanel) {
        this.outcomePanel.classList.toggle('is-completion', completed);
        this.outcomePanel.classList.toggle('is-game-over', gameOver);
      }
      if (completed) {
        const remainingSeconds = Math.floor(this.timerRemainingSeconds);
        const minutes = Math.floor(remainingSeconds / 60);
        const seconds = remainingSeconds % 60;
        if (this.completionMessage) {
          this.completionMessage.textContent =
            `${this.shadowPuzzle.target.targetSilhouette} aligned. The next pattern is forming.`;
        }
        if (this.completionPuzzleScore) {
          this.completionPuzzleScore.textContent =
            `+${this.lastPuzzleScore.toLocaleString('en-US')}`;
        }
        if (this.completionTimeBonus) {
          this.completionTimeBonus.textContent =
            `+${this.lastTimeBonus.toLocaleString('en-US')}`;
        }
        if (this.completionTimeRemaining) {
          this.completionTimeRemaining.textContent =
            `${minutes}:${String(seconds).padStart(2, '0')} remaining`;
        }
        if (this.completionEarned) {
          this.completionEarned.textContent =
            `+${(
              this.lastPuzzleScore +
              this.lastTimeBonus +
              this.lastStreakBonus +
              this.lastMilestoneBonus
            ).toLocaleString('en-US')}`;
        }
        if (this.completionRewardBonus) {
          this.completionRewardBonus.textContent =
            `+${(this.lastStreakBonus + this.lastMilestoneBonus).toLocaleString('en-US')}`;
        }
        if (this.completionRewardDetail) {
          const milestoneDetail =
            this.lastMilestoneBonus > 0
              ? ` · +${this.lastMilestoneBonus.toLocaleString('en-US')} milestone`
              : '';
          this.completionRewardDetail.textContent =
            `Streak x${this.currentStreak}${milestoneDetail}`;
        }
        this.renderCompletionSilhouette();
      }
      this.openPanel(this.outcomePanel);
    }

    renderCompletionSilhouette() {
      if (!this.completionSilhouette) {
        return;
      }
      const ctx = this.completionSilhouette.getContext('2d');
      if (!ctx) {
        return;
      }
      const target = this.shadowPuzzle.target;
      const aperture = target.apertureConfiguration;
      const center = this.completionSilhouette.width * 0.5;
      const radius = this.completionSilhouette.width * 0.34;
      const silhouetteRadius = radius * (0.28 + aperture.opening * 0.58);

      ctx.clearRect(
        0,
        0,
        this.completionSilhouette.width,
        this.completionSilhouette.height
      );
      ctx.save();
      ctx.shadowColor = PALETTE.amberGlow;
      ctx.shadowBlur = 20;
      traceSilhouettePath(
        ctx,
        center,
        center,
        silhouetteRadius,
        target.bladeCount,
        aperture.rotation,
        aperture.shapeDepth
      );
      const glow = ctx.createRadialGradient(
        center - silhouetteRadius * 0.3,
        center - silhouetteRadius * 0.3,
        1,
        center,
        center,
        silhouetteRadius
      );
      glow.addColorStop(0, 'rgba(255, 242, 194, 0.92)');
      glow.addColorStop(0.55, 'rgba(255, 170, 72, 0.78)');
      glow.addColorStop(1, 'rgba(255, 106, 26, 0.38)');
      ctx.fillStyle = glow;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 230, 171, 0.96)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    closePanel(panel) {
      if (!panel) {
        return;
      }
      panel.classList.remove('is-open');
      window.setTimeout(() => {
        if (!panel.classList.contains('is-open')) {
          panel.hidden = true;
        }
      }, 260);
    }

    openPanel(panel) {
      if (!panel) {
        return;
      }
      this.closeOpenPanel(panel);
      panel.hidden = false;
      requestAnimationFrame(() => panel.classList.add('is-open'));
    }

    openPausedSettings() {
      if (this.state !== GameState.PAUSED) {
        return;
      }
      this.settingsReturnToPause = true;
      if (this.pausePanel) {
        this.pausePanel.classList.remove('is-open');
        this.pausePanel.hidden = true;
      }
      this.openPanel(this.settingsPanel);
    }

    closeOpenPanel(excludePanel = null) {
      let closedPanel = false;
      for (const panel of [this.howPanel, this.settingsPanel]) {
        if (!panel || panel === excludePanel) {
          continue;
        }
        if (panel.classList.contains('is-open')) {
          closedPanel = true;
        }
        panel.classList.remove('is-open');
        window.setTimeout(() => {
          if (!panel.classList.contains('is-open')) {
            panel.hidden = true;
          }
        }, 260);
      }
      if (closedPanel && this.state === GameState.PAUSED && this.settingsReturnToPause) {
        this.settingsReturnToPause = false;
        this.openPanel(this.pausePanel);
      }
      return closedPanel;
    }

    async toggleFullscreen() {
      try {
        if (!document.fullscreenElement) {
          await this.container.requestFullscreen();
        } else {
          await document.exitFullscreen();
        }
      } catch (error) {
        console.warn('Fullscreen mode could not be changed:', error);
      }
    }

    updateFullscreenLabel() {
      if (!this.fullscreenButton) {
        return;
      }
      const label = this.fullscreenButton.querySelector('span');
      if (label) {
        label.textContent = document.fullscreenElement ? 'Exit Fullscreen' : 'Enter Fullscreen';
      }
    }

    finishLoading() {
      this.state = GameState.LOADING;
      this.transitionTo(GameState.MENU);
      if (this.loadingScreen) {
        this.loadingScreen.classList.add('is-hidden');
      }
    }

    startLoop() {
      if (this.animationFrameId !== null) {
        return;
      }
      this.lastTimestamp = performance.now();
      this.animationFrameId = requestAnimationFrame(this.loop);
    }

    loop(timestamp) {
      this.animationFrameId = null;
      const deltaSeconds = Math.min((timestamp - this.lastTimestamp) / 1000, 0.1);
      this.lastTimestamp = timestamp;

      if (this.state !== GameState.PAUSED) {
        this.update(deltaSeconds);
        this.render();
      }

      if (this.state !== GameState.PAUSED && this.animationFrameId === null) {
        this.animationFrameId = requestAnimationFrame(this.loop);
      }
    }

    update(deltaSeconds) {
      if (this.state === GameState.PAUSED) {
        return;
      }
      this.updateCountdown(Date.now());
      if (this.state !== GameState.PLAYING && this.state !== GameState.MENU) {
        if (this.state === GameState.LEVEL_COMPLETE || this.state === GameState.GAME_OVER) {
          this.workshopRenderer.updateBursts(deltaSeconds);
        }
        return;
      }
      this.elapsedSeconds += deltaSeconds;
      if (this.currentHint && this.elapsedSeconds >= this.currentHint.expiresAt) {
        this.clearHint();
      }
      this.workshopRenderer.update(deltaSeconds);
      this.puzzleInteraction.update(deltaSeconds);
      this.irisShutter.update(deltaSeconds);
      this.shutterGearTrain.update(this.irisShutter);
      this.puzzleRings.update(deltaSeconds);
      this.apertureLight.update(
        deltaSeconds,
        this.irisShutter.opening,
        this.irisShutter.shapeDepth
      );
      if (this.state === GameState.PLAYING) {
        const puzzleEvent = this.shadowPuzzle.update(deltaSeconds);
        if (puzzleEvent === 'complete') {
          this.lastPuzzleScore = LEVEL_COMPLETION_SCORE;
          this.lastTimeBonus =
            Math.floor(this.timerRemainingSeconds) * TIME_BONUS_PER_SECOND;
          this.currentStreak += 1;
          this.lastStreakBonus = Math.min(
            this.currentStreak * STREAK_BONUS_PER_LEVEL,
            MAX_STREAK_BONUS
          );
          const newlyCompletedLevel = this.unlockNextLevel();
          this.lastMilestoneBonus =
            newlyCompletedLevel &&
            this.highestCompletedLevel % LEVEL_MILESTONE_INTERVAL === 0
              ? LEVEL_MILESTONE_BONUS
              : 0;
          this.score +=
            this.lastPuzzleScore +
            this.lastTimeBonus +
            this.lastStreakBonus +
            this.lastMilestoneBonus;
          this.bestScore = Math.max(this.bestScore, this.score);
          this.saveProgress();
          this.updateProgressSummary();
          this.updateHUD();
          this.completeLevel();
        } else {
          this.updateHUD();
        }
      }
    }

    render() {
      const { width, height, dpr } = this.viewport;
      const ctx = this.ctx;

      if (this.state === GameState.LOADING) {
        ctx.fillStyle = PALETTE.charcoalDeep;
        ctx.fillRect(0, 0, width, height);
        return;
      }

      const timerIsActive =
        this.state === GameState.PLAYING ||
        this.state === GameState.PAUSED ||
        this.state === GameState.LEVEL_COMPLETE ||
        this.state === GameState.GAME_OVER;
      const charcoalDraft = timerIsActive
        ? clamp(
            this.timerRemainingSeconds / this.shadowPuzzle.target.timeLimitSeconds,
            0,
            1
          )
        : 1;
      this.workshopRenderer.render(
        ctx,
        width,
        height,
        dpr,
        this.elapsedSeconds,
        charcoalDraft
      );
      const layout = this.workshopRenderer.computeLayout(width, height);
      const irisVisible =
        this.state === GameState.PLAYING ||
        this.state === GameState.PAUSED ||
        this.state === GameState.LEVEL_COMPLETE ||
        this.state === GameState.GAME_OVER;
      if (irisVisible) {
        this.irisShutter.syncLayout(layout);
        this.apertureLight.render(
          ctx,
          layout,
          this.irisShutter,
          this.elapsedSeconds,
          dpr,
          this.workshopRenderer.reducedMotion
        );
      }
      if (this.state === GameState.PLAYING) {
        this.puzzleInteraction.syncObjects(layout);
        this.puzzleInteraction.render(ctx, this.elapsedSeconds);
      }
      if (irisVisible) {
        this.irisShutter.draw(ctx, this.elapsedSeconds);
        this.puzzleRings.render(
          ctx,
          this.irisShutter,
          this.shadowPuzzle.target.ringPositions
        );
        const gearObject = this.puzzleInteraction.objects.find((object) => object.type === 'gear');
        this.shutterGearTrain.render(
          ctx,
          this.irisShutter,
          Boolean(gearObject && gearObject.activated)
        );
      }
      if (this.state === GameState.PLAYING) {
        this.shadowPuzzleRenderer.render(
          ctx,
          this.irisShutter,
          this.elapsedSeconds,
          this.shadowPuzzle,
          this.puzzleRings,
          this.currentHint
        );
      }
      this.workshopRenderer.bursts.render(ctx);
    }

    wait(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    const app = new CinderApertureApp();
    window.cinderAperture = app;
    app.init().catch((error) => {
      console.error('Failed to initialize Cinder Aperture:', error);
      const status = document.getElementById('loading-status');
      if (status) {
        status.textContent = 'Initialization failed.';
      }
    });
  });
})();
