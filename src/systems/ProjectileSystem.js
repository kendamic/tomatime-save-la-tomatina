/**
 * ProjectileSystem (Stub — Phase 3)
 *
 * Planned responsibilities:
 * - Pool and simulate thrown tomato projectiles with ballistic arcs.
 * - Handle collisions against arena walls, fountain pillar, thugs, and the Mayor boss.
 * - Emit impact events to TurfSystem, combat systems, and SoundEngine.
 */
export class ProjectileSystem {
  constructor() {
    this.projectiles = [];
  }

  /** @param {number} _delta */
  update(_delta) {}

  reset() {
    this.projectiles.length = 0;
  }

  dispose() {}
}
