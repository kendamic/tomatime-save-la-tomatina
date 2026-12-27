/**
 * Central configuration for TOMATIME: Save La Tomatina.
 * All tunable street dimensions, Megabonk pixel render settings, palette,
 * platforming physics, lighting, and future phase values live here.
 */

export const GAME_STATE = Object.freeze({
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
});

// Core street dimensions (Buñol long escort/intercept layout)
export const STREET_WIDTH = 32; // X: -16 to +16
export const STREET_LENGTH = 170; // Z: +10 down to -160

export const ARENA = Object.freeze({
  STREET_WIDTH,
  STREET_LENGTH,
  HALF_WIDTH: STREET_WIDTH / 2, // 16
  Z_MAX: 10,
  Z_MIN: -160,
  START_Z: 0, // Wooden "LA TOMATINA" arch
  END_Z: -152, // City Hall Escape Gate marker line
  PLAZA_Z: -80, // Mid-street mini-plaza centerpiece
  PLAZA_HALF_LENGTH: 15, // Z: -65 to -95
  PLAZA_HALF_WIDTH: 22, // Widens X to -22..+22
  SIDEWALK_WIDTH: 4.0,
  SIDEWALK_HEIGHT: 0.22,
  CENTRAL_LANE_HALF_WIDTH: 5.0, // ~10 units wide kept clear for Mayor/carts
  WALL_HEIGHT: 12.0,
  FOUNTAIN_POS: Object.freeze({ x: 0, z: -80 }),
});

export const RENDER = Object.freeze({
  PIXEL_SCALE: 0.42, // Low-res retro indie pixel scale with imageRendering: 'pixelated'
  SHADOW_MAP_SIZE: 1536,
  SHADOW_BOUNDS: 44,
  EXPOSURE: 1.04,
  FOG_DENSITY: 0.0072,
});

export const COLORS = Object.freeze({
  // Golden-hour Mediterranean sky & atmosphere
  SKY_TOP: '#2e88e8',
  SKY_MID: '#6ec4ff',
  SKY_HORIZON: '#ffd9ad',
  FOG: 0xf4cfa3,

  // Pixel palette accents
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
  EYE_HEIGHT: 1.72,
  HEIGHT: 1.85,
  HALF_WIDTH: 0.42, // AABB collision half-extent
  WALK_SPEED: 8.4,
  SPRINT_SPEED: 8.4, // Balanced single base speed; Shift is dedicated slide-dash
  SURF_SPEED_MULTIPLIER: 1.3, // Controllable 1.3x speed boost on red tomato paint
  ACCELERATION: 72.0, // Snappy instant "Roblox Rivals"-style acceleration
  AIR_ACCELERATION: 28.0,
  DAMPING: 18.0, // Crisp instant stopping
  JUMP_VELOCITY: 8.8,
  BOUNCE_VELOCITY: 16.5,
  GRAVITY: 22.5,
  COYOTE_TIME: 0.12, // 120ms ledge forgiveness
  JUMP_BUFFER: 0.11, // 110ms pre-landing jump queue
  STEP_HEIGHT: 0.32, // Smooth auto-step onto sidewalks & low edges

  // Smooth, flowing 0.38s Shift crouch-slide
  DASH_DURATION: 0.38, // Longer flowing glide
  DASH_COOLDOWN: 1.2, // Responsive cooldown
  DASH_SPEED: 16.5, // Strong initial slide push gliding organically into walk speed
  DASH_RED_BOOST: 1.2, // ~20% further slicker glide on red tomato paint
  SLIDE_EYE_DIP: 0.8, // Smooth low camera drop toward road during slide
  SLIDE_ROLL_DEG: 5.0, // Fluid 5-degree side tilt during slide

  // Subtle dynamic speed feel
  FOV: 75, // Normal FOV
  SURF_FOV: 81, // On red pulp
  DASH_FOV: 86, // Mid crouch-slide
  THROW_FOV_PUNCH: 3.2, // Quick micro FOV punch on forceful tomato release
  FOV_LERP_SPEED: 13.0,
  STRAFE_ROLL_DEG: 2.0, // Light 2-degree strafe tilt
  LAND_DIP_MAX: 0.22,

  GRAB_DISTANCE: 4.0, // Max reach to grab cart tomatoes
  THROW_SPEED: 40.0, // Fast, forceful power throw (38-42 u/s)
  THROW_UP_BOOST: 2.2, // Crisp flatter power-throw arc

  NEAR: 0.12,
  FAR: 360,
  SPAWN: Object.freeze({ x: 0, y: 1.72, z: 8.6 }),
  LOOK_TARGET: Object.freeze({ x: 0, y: 2.55, z: -42 }),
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
  SLOW_TIME_SCALE: 0.12,
});

// Turf painting system (Phase 2 Splatoon pixel overlay)
export const TURF = Object.freeze({
  CANVAS_WIDTH: 256, // 8 px/unit matching 32x170 street ratio exactly
  CANVAS_HEIGHT: 1360,
  OVERLAY_Y: 0.03,
  RED_CORE: '#E62E2D',
  RED_BORDER: '#B31919',
  WET_COLOR: 'rgba(100, 220, 255, 0.35)',
  SPLAT_BASE_RADIUS: 2.4, // World units
  COVERAGE_STRIDE: 4,
  WIN_COVERAGE_RATIO: 0.65,
});

export const PROJECTILES = Object.freeze({
  SPEED: 40,
  GRAVITY: 13.0, // Flatter forceful arc
  MAX_ACTIVE: 56,
  LIFETIME: 4.5,
  SPLAT_RADIUS: 3.1, // Bigger chunky floor splat on power-throw impact
  RESPAWN_TIME: 4.0, // Cart tomato respawn duration in seconds
});

export const BOSS = Object.freeze({
  MAX_HP: 120,
  PHASE_TWO_THRESHOLD: 0.5,
  MOVE_SPEED: 3.6,
  ATTACK_COOLDOWN: 2.2,
  VOLLEY_COUNT: 5,
  START_Z: -6,
  ESCAPE_Z: ARENA.END_Z,
});

export const AUDIO = Object.freeze({
  MASTER_VOLUME: 0.65,
  SPLAT_VARIATION: 0.18,
});
