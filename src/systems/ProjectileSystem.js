import * as THREE from 'three';
import { ARENA, PROJECTILES } from '../config/constants.js';

/**
 * ProjectileSystem — Modular thrown tomato physics & floor splat integration.
 * Ready for both player-thrown tomatoes (now) and NPC-thrown tomatoes (Phase 3).
 * Strict rule: TurfSystem.paintSplat() is ONLY invoked when a thrown tomato impacts.
 */
export class ProjectileSystem {
  /**
   * @param {THREE.Scene} scene
   * @param {import('../graphics/PixelTextures.js').PixelTextures} textures
   * @param {import('./TurfSystem.js').TurfSystem} turf
   * @param {import('../entities/Arena.js').Arena} arena
   */
  constructor(scene, textures, turf, arena) {
    this.scene = scene;
    this.textures = textures;
    this.turf = turf;
    this.arena = arena;

    this.projectiles = [];
    this._group = new THREE.Group();
    this._group.name = 'TomatoProjectiles';
    this.scene.add(this._group);

    this._tomatoGeo = new THREE.SphereGeometry(0.28, 8, 6);
    this._stemGeo = new THREE.BoxGeometry(0.1, 0.12, 0.1);
    this._tomatoMat = new THREE.MeshStandardMaterial({
      map: this.textures.tomatoSkin,
      roughness: 0.35,
    });
    this._stemMat = new THREE.MeshStandardMaterial({
      color: 0x3b8f34,
      roughness: 0.8,
    });
  }

  /**
   * Spawns a thrown tomato projectile along a ballistic arc.
   * @param {THREE.Vector3} origin
   * @param {THREE.Vector3} velocity
   * @param {number} [splatRadius=PROJECTILES.SPLAT_RADIUS]
   * @param {'player' | 'npc'} [source='player']
   */
  spawnTomato(origin, velocity, splatRadius = PROJECTILES.SPLAT_RADIUS, source = 'player') {
    if (this.projectiles.length >= PROJECTILES.MAX_ACTIVE) {
      const oldest = this.projectiles.shift();
      this._group.remove(oldest.mesh);
    }

    const holder = new THREE.Group();
    const sphere = new THREE.Mesh(this._tomatoGeo, this._tomatoMat);
    sphere.castShadow = true;
    holder.add(sphere);

    const stem = new THREE.Mesh(this._stemGeo, this._stemMat);
    stem.position.y = 0.28;
    holder.add(stem);

    holder.position.copy(origin);
    this._group.add(holder);

    this.projectiles.push({
      mesh: holder,
      vel: velocity.clone(),
      spin: new THREE.Vector3(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 14
      ),
      life: PROJECTILES.LIFETIME,
      splatRadius,
      source,
    });
  }

  _impact(index, hitFloor, x, y, z, splatRadius) {
    const proj = this.projectiles[index];
    this._group.remove(proj.mesh);
    this.projectiles.splice(index, 1);

    if (hitFloor) {
      // Bigger chunky pixelated splatter + punchy crimson droplet burst on impact
      this.turf.paintSplat(x, z, splatRadius);
      this.turf.spawnDroplets(x, Math.max(0.2, y + 0.16), z, 20, 8.2, 'red');
    } else {
      // Wall/cart/crate impact: bigger burst and splash road beneath if low enough
      this.turf.spawnDroplets(x, y, z, 15, 6.8, 'red');
      if (y <= 1.9) {
        this.turf.paintSplat(x, z, splatRadius * 0.78);
      }
    }
  }

  /** @param {number} delta */
  update(delta) {
    if (delta <= 0) return;
    const colliders = this.arena.getColliders();

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= delta;
      if (p.life <= 0) {
        this._group.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      p.vel.y -= PROJECTILES.GRAVITY * delta;
      p.mesh.position.addScaledVector(p.vel, delta);
      p.mesh.rotation.x += p.spin.x * delta;
      p.mesh.rotation.y += p.spin.y * delta;
      p.mesh.rotation.z += p.spin.z * delta;

      const pos = p.mesh.position;

      // 1. Street floor collision
      if (pos.y <= 0.22) {
        this._impact(i, true, pos.x, 0.06, pos.z, p.splatRadius);
        continue;
      }

      // 2. Out-of-bounds street safety
      if (
        pos.x < -ARENA.PLAZA_HALF_WIDTH ||
        pos.x > ARENA.PLAZA_HALF_WIDTH ||
        pos.z < ARENA.Z_MIN ||
        pos.z > ARENA.Z_MAX
      ) {
        this._impact(i, false, pos.x, pos.y, pos.z, p.splatRadius);
        continue;
      }

      // 3. Solid AABB colliders (carts, crates, walls, fountain, City Hall pillars)
      const r = 0.24;
      let hitSolid = false;
      let hitTopOfLow = false;
      for (let c = 0; c < colliders.length; c++) {
        const col = colliders[c];
        if (col.type === 'bouncy') continue;
        if (
          pos.x + r > col.minX &&
          pos.x - r < col.maxX &&
          pos.y + r > col.minY &&
          pos.y - r < col.maxY &&
          pos.z + r > col.minZ &&
          pos.z - r < col.maxZ
        ) {
          hitSolid = true;
          hitTopOfLow = col.maxY <= ARENA.SIDEWALK_HEIGHT + 0.05;
          break;
        }
      }

      if (hitSolid) {
        this._impact(i, hitTopOfLow, pos.x, pos.y, pos.z, p.splatRadius);
      }
    }
  }

  reset() {
    for (const p of this.projectiles) {
      this._group.remove(p.mesh);
    }
    this.projectiles.length = 0;
  }

  dispose() {
    this.reset();
    this._tomatoGeo.dispose();
    this._stemGeo.dispose();
    this._tomatoMat.dispose();
    this._stemMat.dispose();
    this.scene.remove(this._group);
  }
}
