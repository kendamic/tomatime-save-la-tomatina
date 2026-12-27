import * as THREE from 'three';
import { ARENA, TURF } from '../config/constants.js';

const STATE_CLEAN = 0;
const STATE_RED = 1;
const STATE_WET = 2;

/**
 * TurfSystem (Phase 2 — Pixelated Splatoon-Style Street Overlay)
 *
 * Renders a crisp, transparent low-res CanvasTexture (256x1360, NearestFilter,
 * zero mipmaps) layered just above the Phase 1 cobblestone road mesh (y = 0.03).
 * Maintains a synchronized Uint8Array state grid for O(1) surface queries
 * and fast strided coverage calculation without GPU readback stalls.
 */
export class TurfSystem {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    this.scene = scene;
    this.width = TURF.CANVAS_WIDTH;
    this.height = TURF.CANVAS_HEIGHT;

    this.pxPerUnitX = this.width / ARENA.STREET_WIDTH;
    this.pxPerUnitZ = this.height / ARENA.STREET_LENGTH;

    // Offscreen low-res pixel canvas
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;

    // Fast CPU state grid synced with canvas pixels (0=clean, 1=red, 2=wet)
    this._stateGrid = new Uint8Array(this.width * this.height);

    // Crisp pixelated CanvasTexture (no blur, no mipmaps)
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;

    // Transparent overlay plane matching exact street bounds (32 x 170, Z: +10..-160)
    const zCenter = (ARENA.Z_MAX + ARENA.Z_MIN) / 2; // -75
    this._overlayGeo = new THREE.PlaneGeometry(ARENA.STREET_WIDTH, ARENA.STREET_LENGTH);
    this._overlayMat = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    this.overlayMesh = new THREE.Mesh(this._overlayGeo, this._overlayMat);
    this.overlayMesh.name = 'TurfPaintOverlay';
    this.overlayMesh.rotation.x = -Math.PI / 2;
    this.overlayMesh.position.set(0, TURF.OVERLAY_Y, zCenter);
    this.overlayMesh.renderOrder = 2;
    this.scene.add(this.overlayMesh);

    this._coverageDirty = true;
    this._cachedCoverage = 0;

    // Lightweight chunky pixel particle pool for splats & surf footstep droplets
    this._particles = [];
    this._particleGroup = new THREE.Group();
    this._particleGroup.name = 'TurfParticles';
    this._particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    this._particleMatCore = new THREE.MeshBasicMaterial({ color: 0xe62e2d });
    this._particleMatDark = new THREE.MeshBasicMaterial({ color: 0xb31919 });
    this._particleMatWet = new THREE.MeshBasicMaterial({
      color: 0x64dcff,
      transparent: true,
      opacity: 0.78,
    });
    this.scene.add(this._particleGroup);
  }

  /**
   * Converts world (X, Z) coordinates to canvas integer pixel coordinates.
   * Note: PlaneGeometry rotated -PI/2 maps UV v=1 (canvas y=0) to -Z (north / Z_MIN),
   * and UV v=0 (canvas y=height) to +Z (south / Z_MAX).
   */
  _worldToPixel(worldX, worldZ) {
    const u = (worldX + ARENA.HALF_WIDTH) / ARENA.STREET_WIDTH;
    const v = (worldZ - ARENA.Z_MIN) / ARENA.STREET_LENGTH;
    const inBounds = u >= 0 && u <= 1 && v >= 0 && v <= 1;
    return {
      px: Math.max(0, Math.min(this.width - 1, Math.floor(u * this.width))),
      py: Math.max(0, Math.min(this.height - 1, Math.floor(v * this.height))),
      inBounds,
    };
  }

  _setPixelState(x, y, state) {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return;
    this._stateGrid[y * this.width + x] = state;
  }

  /**
   * Paints an organic, chunky Megabonk-style crimson tomato splatter onto the street.
   * @param {number} worldX
   * @param {number} worldZ
   * @param {number} [radius=TURF.SPLAT_BASE_RADIUS] World units radius
   */
  paintSplat(worldX, worldZ, radius = TURF.SPLAT_BASE_RADIUS) {
    const { px: cx, py: cy, inBounds } = this._worldToPixel(worldX, worldZ);
    if (!inBounds) return;

    const rPx = Math.max(3, Math.round(radius * this.pxPerUnitX));
    const maxR = Math.ceil(rPx * 1.45);
    const seedA = Math.random() * Math.PI * 2;
    const seedB = Math.random() * Math.PI * 2;
    const lobes = 4 + Math.floor(Math.random() * 4);

    // Core organic splatter blob + darker border pixel ring
    for (let dy = -maxR; dy <= maxR; dy++) {
      const py = cy + dy;
      if (py < 0 || py >= this.height) continue;

      for (let dx = -maxR; dx <= maxR; dx++) {
        const px = cx + dx;
        if (px < 0 || px >= this.width) continue;

        const dist = Math.hypot(dx, dy);
        if (dist > maxR) continue;

        const angle = Math.atan2(dy, dx);
        const wobble =
          0.8 +
          0.2 * Math.sin(angle * lobes + seedA) +
          0.11 * Math.cos(angle * (lobes + 2) + seedB);
        const effR = rPx * wobble;

        if (dist <= effR) {
          const isBorder = dist >= effR * 0.78;
          this.ctx.fillStyle = isBorder ? TURF.RED_BORDER : TURF.RED_CORE;
          this.ctx.fillRect(px, py, 1, 1);
          this._setPixelState(px, py, STATE_RED);
        }
      }
    }

    // 6-8 scattered detached pixel droplets around the main splat
    const dropletCount = 6 + Math.floor(Math.random() * 3);
    for (let i = 0; i < dropletCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = rPx * (1.12 + Math.random() * 0.72);
      const dx = Math.round(cx + Math.cos(ang) * dist);
      const dy = Math.round(cy + Math.sin(ang) * dist);
      const dSize = Math.random() > 0.45 ? 2 : 1;

      for (let oy = 0; oy < dSize; oy++) {
        for (let ox = 0; ox < dSize; ox++) {
          const tx = dx + ox;
          const ty = dy + oy;
          if (tx < 0 || tx >= this.width || ty < 0 || ty >= this.height) continue;
          this.ctx.fillStyle = ox === 0 && oy === 0 ? TURF.RED_CORE : TURF.RED_BORDER;
          this.ctx.fillRect(tx, ty, 1, 1);
          this._setPixelState(tx, ty, STATE_RED);
        }
      }
    }

    this.texture.needsUpdate = true;
    this._coverageDirty = true;
  }

  /**
   * Clears red paint back to transparent and leaves a faint translucent cyan wet streak
   * (for Stage 2's street washer).
   * @param {number} worldX
   * @param {number} worldZ
   * @param {number} [radius=TURF.SPLAT_BASE_RADIUS]
   */
  eraseSplat(worldX, worldZ, radius = TURF.SPLAT_BASE_RADIUS) {
    const { px: cx, py: cy, inBounds } = this._worldToPixel(worldX, worldZ);
    if (!inBounds) return;

    const rPx = Math.max(3, Math.round(radius * this.pxPerUnitX));

    for (let dy = -rPx; dy <= rPx; dy++) {
      const py = cy + dy;
      if (py < 0 || py >= this.height) continue;

      for (let dx = -rPx; dx <= rPx; dx++) {
        const px = cx + dx;
        if (px < 0 || px >= this.width) continue;

        if (dx * dx + dy * dy <= rPx * rPx) {
          this.ctx.clearRect(px, py, 1, 1);
          this.ctx.fillStyle = TURF.WET_COLOR;
          this.ctx.fillRect(px, py, 1, 1);
          this._setPixelState(px, py, STATE_WET);
        }
      }
    }

    this.texture.needsUpdate = true;
    this._coverageDirty = true;
  }

  /**
   * Queries painted floor surface at world (X, Z) in O(1).
   * @param {number} worldX
   * @param {number} worldZ
   * @returns {'red' | 'wet' | 'clean'}
   */
  getSurfaceAt(worldX, worldZ) {
    const { px, py, inBounds } = this._worldToPixel(worldX, worldZ);
    if (!inBounds) return 'clean';

    const clampedX = Math.max(0, Math.min(this.width - 1, px));
    const clampedY = Math.max(0, Math.min(this.height - 1, py));
    const code = this._stateGrid[clampedY * this.width + clampedX];

    if (code === STATE_RED) return 'red';
    if (code === STATE_WET) return 'wet';
    return 'clean';
  }

  /**
   * Computes painted red coverage percentage (0-100%) efficiently with stride of 4.
   * @returns {number}
   */
  getRedCoveragePercent() {
    if (!this._coverageDirty) {
      return this._cachedCoverage;
    }

    const grid = this._stateGrid;
    const stride = TURF.COVERAGE_STRIDE;
    let redCount = 0;
    let totalSampled = 0;

    for (let i = 0; i < grid.length; i += stride) {
      if (grid[i] === STATE_RED) redCount++;
      totalSampled++;
    }

    this._cachedCoverage = totalSampled > 0 ? (redCount / totalSampled) * 100 : 0;
    this._coverageDirty = false;
    return this._cachedCoverage;
  }

  /**
   * Spawns a burst of chunky pixel droplets at a world location.
   * @param {number} worldX
   * @param {number} worldY
   * @param {number} worldZ
   * @param {number} count
   * @param {number} [speed=5.0]
   * @param {'red' | 'wet'} [kind='red']
   */
  spawnDroplets(worldX, worldY, worldZ, count, speed = 5.0, kind = 'red') {
    const maxParticles = 140;
    for (let i = 0; i < count; i++) {
      if (this._particles.length >= maxParticles) break;

      const mat =
        kind === 'wet'
          ? this._particleMatWet
          : Math.random() > 0.35
            ? this._particleMatCore
            : this._particleMatDark;
      const mesh = new THREE.Mesh(this._particleGeo, mat);
      const scale = 0.65 + Math.random() * 0.9;
      mesh.scale.setScalar(scale);
      mesh.position.set(worldX, worldY, worldZ);

      const ang = Math.random() * Math.PI * 2;
      const horiz = (0.35 + Math.random() * 0.75) * speed;
      const vel = new THREE.Vector3(
        Math.cos(ang) * horiz,
        (0.5 + Math.random() * 0.7) * speed,
        Math.sin(ang) * horiz
      );

      this._particleGroup.add(mesh);
      this._particles.push({
        mesh,
        vel,
        life: 0.32 + Math.random() * 0.28,
        maxLife: 0.6,
        baseScale: scale,
      });
    }
  }

  /**
   * Simulates active red/wet pixel splatter droplets.
   * @param {number} delta
   */
  update(delta) {
    for (let i = this._particles.length - 1; i >= 0; i--) {
      const p = this._particles[i];
      p.life -= delta;

      if (p.life <= 0) {
        this._particleGroup.remove(p.mesh);
        this._particles.splice(i, 1);
        continue;
      }

      p.vel.y -= 18.0 * delta;
      p.mesh.position.addScaledVector(p.vel, delta);
      if (p.mesh.position.y < 0.08) {
        p.mesh.position.y = 0.08;
        p.vel.y *= -0.25;
        p.vel.x *= 0.6;
        p.vel.z *= 0.6;
      }
      const shrink = Math.max(0.1, p.life / p.maxLife);
      p.mesh.scale.setScalar(p.baseScale * shrink);
    }
  }

  reset() {
    this.ctx.clearRect(0, 0, this.width, this.height);
    this._stateGrid.fill(STATE_CLEAN);
    this.texture.needsUpdate = true;
    this._coverageDirty = true;
    this._cachedCoverage = 0;

    for (const p of this._particles) {
      this._particleGroup.remove(p.mesh);
    }
    this._particles.length = 0;
  }

  dispose() {
    this.reset();
    this.texture.dispose();
    this._overlayGeo.dispose();
    this._overlayMat.dispose();
    this._particleGeo.dispose();
    this._particleMatCore.dispose();
    this._particleMatDark.dispose();
    this._particleMatWet.dispose();
    this.scene.remove(this.overlayMesh);
    this.scene.remove(this._particleGroup);
  }
}
