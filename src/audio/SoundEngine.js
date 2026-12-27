/**
 * SoundEngine (Stub — Phase 6)
 *
 * Planned responsibilities:
 * - Synthesize zero-asset Web Audio SFX (tomato splats, footsteps, jumps, whooshes).
 * - Pitch-shift playback dynamically according to GameLoop timeScale.
 * - Manage mute toggle and master gain node.
 */
export class SoundEngine {
  constructor() {
    this.unlocked = false;
  }

  unlock() {
    this.unlocked = true;
  }

  dispose() {}
}
