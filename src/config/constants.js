/**
 * Central configuration for TOMATIME: Save La Tomatina (Phase 4 Complete).
 * 32x750 Spanish street (Z: +375 -> -375), 5 seamless TurfSystem tiles,
 * Corrupt Mayor's Water-Sweeper Bus boss, 44 sidewalk Festival Civilians,
 * 26+ Smart Predictive Thugs, usable-anytime Slow-Mo, and crisp tomato taxonomy.
 */

export const GAME_STATE = Object.freeze({
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  VICTORY: 'VICTORY',
  DEFEAT: 'DEFEAT',
});

// 3x longer Spanish festival street: 32 wide x 750 long (Z: +375 down to -375)
export const STREET_WIDTH = 32; // X: -16 to +16
export const STREET_LENGTH = 750; // Z: +375 down to -375

export const ARENA = Object.freeze({
  STREET_WIDTH,
  STREET_LENGTH,
  HALF_WIDTH: STREET_WIDTH / 2, // 16
  Z_MAX: 375,
  Z_MIN: -375,
  START_Z: 360, // Wooden "LA TOMATINA" arch
  END_Z: -365, // City Hall Gate escape line
  FOUNTAIN_ZS: Object.freeze([140, 0, -160]), // 3 jumpable fountain plazas
  PLAZA_HALF_LENGTH: 22,
  PLAZA_HALF_WIDTH: 22,
  SIDEWALK_WIDTH: 4.0,
  SIDEWALK_HEIGHT: 0.22,
  CENTRAL_LANE_HALF_WIDTH: 5.2,
  WALL_HEIGHT: 12.2,
  // Strict inner playable bounds inset >= PLAYER.HALF_WIDTH + 0.45 inside innermost townhouse trims (±15.68 plinth, ±15.44 lanterns)
  MIN_PLAYABLE_X: -14.7,
  MAX_PLAYABLE_X: 14.7,
  MIN_PLAYABLE_Z: -373.2,
  MAX_PLAYABLE_Z: 373.2,
  CART_BLAST_RADIUS: 7.0,
  CART_CHAIN_RADIUS: 11.0,
  CART_RESPAWN_TIME: 12.0,
});

export const RENDER = Object.freeze({
  PIXEL_SCALE: 0.42,
  SHADOW_MAP_SIZE: 1536,
  SHADOW_BOUNDS: 52,
  EXPOSURE: 1.04,
  FOG_DENSITY: 0.005,
});

export const STAGE_THEMES = Object.freeze({
  1: Object.freeze({
    name: 'GOLDEN NOON',
    sunColor: 0xffdfa8,
    sunIntensity: 2.35,
    hemiSky: 0x8fd0ff,
    hemiGround: 0xd97d4e,
    hemiIntensity: 1.12,
    fillColor: 0xaad4ff,
    fillIntensity: 0.48,
    fogColor: 0xf4cfa3,
    fogDensity: 0.005,
    sunOffset: Object.freeze({ x: 28, y: 42, z: 22 }),
    exposure: 1.04,
    skyTint: 0xffffff,
  }),
  // Former Stage 3 Crimson Festival Dusk is now seamless Stage 2 — FINAL!
  2: Object.freeze({
    name: 'CRIMSON DUSK',
    sunColor: 0xff6e5e,
    sunIntensity: 2.35,
    hemiSky: 0xc96c8c,
    hemiGround: 0x6b2824,
    hemiIntensity: 0.88,
    fillColor: 0x6880d8,
    fillIntensity: 0.48,
    fogColor: 0x9e4b52,
    fogDensity: 0.0066,
    sunOffset: Object.freeze({ x: -34, y: 18, z: -22 }),
    exposure: 1.0,
    skyTint: 0xff8b8b,
  }),
});

export const COLORS = Object.freeze({
  SKY_TOP: '#2e88e8',
  SKY_MID: '#6ec4ff',
  SKY_HORIZON: '#ffd9ad',
  FOG: 0xf4cfa3,
  SUNLIGHT: 0xffdea6,
  HEMI_SKY: 0x8fd0ff,
  HEMI_GROUND: 0xd97d4e,
  FILL_LIGHT: 0xaad4ff,
  GOLD: 0xf6c445,
  CRIMSON: 0xd8272e,
  CRIMSON_DARK: 0x9c161d,
  TERRACOTTA: 0xcc613d,
  WOOD_DARK: 0x5d3924,
  WOOD_MID: 0x8f5b38,
  IRON: 0x262328,
  LANTERN_GLOW: 0xffd275,
});

export const PLAYER = Object.freeze({
  MAX_HP: 100,
  EYE_HEIGHT: 1.72,
  HEIGHT: 1.85,
  HALF_WIDTH: 0.42,

  WALK_SPEED: 12.6, // Default Auto-Sprint: fast athletic running by default!
  SPRINT_SPEED: 12.6,
  SURF_SPEED_MULTIPLIER: 1.35, // Red Paint Run Cap: 1.35x base speed
  CATCH_SURGE_SPEED: 17.5,
  CATCH_SURGE_DURATION: 0.28,
  ACCELERATION: 96.0,
  AIR_ACCELERATION: 38.0,
  DAMPING: 20.0,
  JUMP_VELOCITY: 12.4,
  DOUBLE_JUMP_VELOCITY: 11.6,
  BOUNCE_VELOCITY: 22.4, // Enough lift to clear the 5.5u bus roof easily!
  GRAVITY: 30.4,
  COYOTE_TIME: 0.12,
  JUMP_BUFFER: 0.11,
  STEP_HEIGHT: 0.34,
  AUTO_VAULT_HEIGHT: 1.6,

  DASH_DURATION: 0.36,
  DASH_COOLDOWN: 1.15, // Strict 1.15s slide cooldown (never refunded on slide-jump!)
  RUSH_DASH_COOLDOWN: 0.35,
  DASH_SPEED: 18.27, // 1.45x base speed!
  DASH_RED_BOOST: 1.1, // Capped cleanly at 1.6x base speed on red paint!
  SLIDE_CAP_MULT: 1.45,
  SLIDE_RED_CAP_MULT: 1.6,
  RUSH_CAP_MULT: 1.75,
  CHILI_RUSH_CAP_MULT: 1.95,
  BHOP_BLEED_WINDOW: 0.35,
  SLIDE_EYE_DIP: 0.8,
  SLIDE_ROLL_DEG: 5.0,
  SLIDE_JUMP_BOOST: 1.45,

  SLAM_MIN_HEIGHT: 1.5,
  SLAM_VELOCITY: -34.0,
  SLAM_SPLAT_RADIUS: 6.5,
  SLAM_STUN_RADIUS: 7.5,
  SLAM_HITSTOP: 0.055,

  RUSH_DURATION: 4.0,
  RUSH_SPEED_MULTIPLIER: 1.65,
  RUSH_HEAL: 15,
  CHILI_RUSH_DURATION: 5.5,
  CHILI_RUSH_SPEED_MULTIPLIER: 1.9,
  CHILI_RUSH_HEAL: 25,
  RUSH_STAMINA_REFILL: 45,
  RUSH_HITSTOP: 0.05,

  FOV: 78, // Idle FOV
  RUN_FOV: 85, // Default Auto-Sprint FOV
  SURF_FOV: 93, // Red Paint / Slide-Jump FOV
  DASH_FOV: 92,
  SLIDE_JUMP_FOV: 95,
  RUSH_FOV: 99, // TOMA-RUSH!! FOV
  SLOWMO_FOV: 64,
  THROW_FOV_PUNCH: 3.2,
  FOV_LERP_SPEED: 12.5,
  STRAFE_ROLL_DEG: 2.5, // Snappy 2.5-degree strafe banking
  LAND_DIP_MAX: 0.24,

  GRAB_DISTANCE: 4.4,
  WHIFF_COOLDOWN: 0.15, // Light responsive whiff recovery
  THROW_SPEED: 42.0,
  THROW_UP_BOOST: 2.2,

  NEAR: 0.12,
  FAR: 520,
  SPAWN: Object.freeze({ x: 0, y: 1.72, z: 368.0 }),
  LOOK_TARGET: Object.freeze({ x: 0, y: 3.4, z: 280 }),
});

// Usable anytime stamina >= 6! Soft 5% tap cost, tiny 0.15s anti-bounce, big +45% kill refill!
export const SLOWMO = Object.freeze({
  MIN_TIME_SCALE: 0.15,
  PLAYER_SPEED_FACTOR: 0.55,
  RAMP_DOWN_SPEED: 15.0,
  RAMP_UP_SPEED: 12.0,
  STAMINA_MAX: 100,
  MIN_TO_ACTIVATE: 6.0, // Usable anytime >= 6%
  ENTRY_COST: 5.0, // Light 5% tap cost
  RELEASE_LOCKOUT: 0.15, // Tiny anti-bounce delay
  DRAIN_RATE: 28.0,
  IDLE_RECHARGE_RATE: 8.0, // Light passive recharge
  RED_MOVE_RECHARGE_RATE: 32.0, // Fast recharge on red tomato paint
  CATCH_REFILL: 20.0,
  KILL_REFILL: 45.0, // Big +45% thug-kill recovery!
  DUNK_REFILL: 45.0,
});

export const LIGHTING = Object.freeze({
  SUN_OFFSET: Object.freeze({ x: 28, y: 38, z: 22 }),
  SUN_INTENSITY: 2.35,
  HEMI_INTENSITY: 1.12,
  FILL_POSITION: Object.freeze({ x: -24, y: 18, z: -30 }),
  FILL_INTENSITY: 0.48,
});

export const LOOP = Object.freeze({
  MAX_DELTA: 0.05,
  FIXED_STEP: 1 / 60,
  DEFAULT_TIME_SCALE: 1.0,
  SLOW_TIME_SCALE: 0.15,
});

// Tiled TurfSystem: 5 seamless 150-unit canvas tiles covering Z = +375 to -375
export const TURF = Object.freeze({
  TILE_COUNT: 5,
  TILE_LENGTH: 150, // 5 * 150 = 750 exact!
  CANVAS_WIDTH: 256, // 8 px/unit across 32
  CANVAS_HEIGHT: 1200, // 8 px/unit across 150
  OVERLAY_Y: 0.03,
  RED_CORE: '#E62E2D',
  RED_BORDER: '#B31919',
  WET_COLOR: 'rgba(100, 220, 255, 0.35)',
  SPLAT_BASE_RADIUS: 2.8,
  COVERAGE_STRIDE: 4,
});

export const PROJECTILES = Object.freeze({
  SPEED: 42,
  GRAVITY: 13.0,
  NPC_GRAVITY: 11.2,
  CIV_GRAVITY: 16.0,
  MAX_ACTIVE: 120,
  LIFETIME: 5.5,
  SPLAT_RADIUS: 3.5,
  CHILI_BLAST_RADIUS: 7.0,
  CHILI_STUN_RADIUS: 7.5,
  CIV_SPLAT_RADIUS: 2.8,
  NPC_SPLAT_RADIUS: 2.4,
  BOMB_ERASE_RADIUS: 4.2,
  NPC_DAMAGE: 20,
  BOMB_DAMAGE: 25,
  CATCH_DISTANCE: 6.8, // Generous magnetic mid-air catch radius!
  CATCH_CONE_DOT: 0.707, // ~45-degree cone around crosshair!
  CHILI_CART_CHANCE: 0.15,
  CHILI_THUG_CHANCE: 0.15,
  RESPAWN_TIME: 4.0,
});

export const THUG = Object.freeze({
  ACTIVE_DISTANCE: 145.0, // Spot & engage deep down the boulevard!
  THROW_RANGE: 115.0, // Long-range ballistic arc throwing!
  TELEGRAPH_DURATION: 0.6,
  STUN_DURATION: 4.0,
  ELIM_RESPAWN_TIME: 12.0,
  HIT_STOP_DURATION: 0.035,
  IDEAL_MIN_DIST: 16.0,
  IDEAL_MAX_DIST: 34.0,
  RUN_SPEED_S1: 5.4,
  RUN_SPEED_S2: 7.6,
});

// Seamless 2-Stage Difficulty Split (Stage 1: Easy-Moderate, Stage 2: Hard Predictive!)
export const STAGE_AI = Object.freeze({
  1: Object.freeze({ throwSpeed: 30.0, leadFactor: 0.28, bombChance: 0.12, cooldownMin: 1.4, cooldownMax: 2.2, telegraph: 0.55, runSpeed: 5.4 }),
  2: Object.freeze({ throwSpeed: 36.0, leadFactor: 0.9, bombChance: 0.35, cooldownMin: 1.2, cooldownMax: 1.8, telegraph: 0.36, runSpeed: 7.6 }),
});

export const BOSS = Object.freeze({
  NAME: 'EL ALCALDE LIMPIO',
  START_Z: 330,
  ESCAPE_Z: ARENA.END_Z, // -365
  BUS_WIDTH: 9.0,
  BUS_LENGTH: 16.0,
  BUS_HEIGHT: 5.5,
  BASE_HP: 300,
  SPEED_STAGE_1: 6.2, // Urgent thrilling chase!
  SPEED_STAGE_2: 8.0, // Relentless Stage 2 Finale!
  DMG_NORMAL: 15,
  DMG_HARD: 30,
  DMG_CHILI: 50,
  DMG_SLAM_DUNK: 65,
  DMG_RUSH_RAM: 55,
  STAGGER_DURATION: 2.0,
});

export const STYLE_RANKS = Object.freeze([
  { id: 'D', label: 'DRY', min: 0, color: '#bdb4a6' },
  { id: 'C', label: 'JUICY', min: 15, color: '#64d2ff' },
  { id: 'B', label: 'SAUCY', min: 35, color: '#ffd645' },
  { id: 'A', label: 'SPICY', min: 60, color: '#ff7b29' },
  { id: 'S', label: 'SPLASH KING', min: 85, color: '#ff3838' },
  { id: 'SSS', label: 'TOMATISSIMO!!', min: 115, color: '#ffe66d' },
]);

export const AUDIO = Object.freeze({
  MASTER_VOLUME: 0.65,
  SPLAT_VARIATION: 0.18,
});
