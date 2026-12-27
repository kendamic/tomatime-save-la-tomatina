import * as THREE from 'three';
import { ARENA, TURF } from '../config/constants.js';

const STATE_CLEAN = 0;
const STATE_RED = 1;
const STATE_WET = 2;

/**
 * Tiled TurfSystem (Phase 4 — 5 Seamless 150-unit Canvas Tiles across 32x750 street):
 * Each tile is 256 x 1200 (8 px/unit) with NearestFilter & generateMipmaps = false
 * for razor-sharp Megabonk pixel splatters at locked 60 FPS!
 * All operations (paintSplat, eraseSplat, eraseRect, getSurfaceAt) handle tile seams cleanly.
 */
export class TurfSystem {
  constructor(scene) {
    this.scene = scene;
    this.tileCount = TURF.TILE_COUNT; // 5
    this.tileLength = TURF.TILE_LENGTH; // 150
    this.tileW = TURF.CANVAS_WIDTH; // 256
    this.tileH = TURF.CANVAS_HEIGHT; // 1200
    this.pxPerUnitX = this.tileW / ARENA.STREET_WIDTH;
    this.pxPerUnitZ = this.tileH / this.tileLength;

    this.tiles = [];
    this._group = new THREE.Group();
    this._group.name = 'TiledTurfOverlay';

    for (let i = 0; i < this.tileCount; i++) {
      const zMin = ARENA.Z_MIN + i * this.tileLength;
      const zMax = zMin + this.tileLength;
      const zCenter = (zMin + zMax) / 2;

      const canvas = document.createElement('canvas');
      canvas.width = this.tileW;
      canvas.height = this.tileH;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;

      const texture = new THREE.CanvasTexture(canvas);
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestFilter;
      texture.generateMipmaps = false;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;

      const geo = new THREE.PlaneGeometry(ARENA.STREET_WIDTH, this.tileLength);
      const mat = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(0, TURF.OVERLAY_Y, zCenter);
      mesh.renderOrder = 2;
      this._group.add(mesh);

      this.tiles.push({
        zMin,
        zMax,
        canvas,
        ctx,
        texture,
        geo,
        mat,
        mesh,
        grid: new Uint8Array(this.tileW * this.tileH),
      });
    }
    this.scene.add(this._group);

    // Lightweight chunky pixel particle pool
    this._particles = [];
    this._particleGroup = new THREE.Group();
    this._particleGroup.name = 'TurfParticles';
    this._particleGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
    this._matCore = new THREE.MeshBasicMaterial({ color: 0xe62e2d });
    this._matDark = new THREE.MeshBasicMaterial({ color: 0xb31919 });
    this._matFire = new THREE.MeshBasicMaterial({ color: 0xffa61a });
    this._matYellow = new THREE.MeshBasicMaterial({ color: 0xffe600 });
    this._matWet = new THREE.MeshBasicMaterial({ color: 0x64dcff, transparent: true, opacity: 0.8 });
    this.scene.add(this._particleGroup);
  }

  _tileIndexForZ(worldZ) {
    const idx = Math.floor((worldZ - ARENA.Z_MIN) / this.tileLength);
    if (idx < 0 || idx >= this.tileCount) return -1;
    return idx;
  }

  _toTilePixel(tile, worldX, worldZ) {
    const u = (worldX + ARENA.HALF_WIDTH) / ARENA.STREET_WIDTH;
    const v = (worldZ - tile.zMin) / this.tileLength;
    return {
      px: Math.floor(u * this.tileW),
      py: Math.floor(v * this.tileH),
    };
  }

  paintSplat(worldX, worldZ, radius = TURF.SPLAT_BASE_RADIUS) {
    const rPx = Math.max(3, Math.round(radius * this.pxPerUnitX));
    const maxR = Math.ceil(rPx * 1.45);
    const seedA = Math.random() * Math.PI * 2;
    const seedB = Math.random() * Math.PI * 2;
    const lobes = 4 + Math.floor(Math.random() * 4);

    // Pre-generate 6-8 droplet offsets in world coordinates so they bridge tile seams cleanly
    const droplets = [];
    const dropletCount = 6 + Math.floor(Math.random() * 3);
    for (let i = 0; i < dropletCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = radius * (1.12 + Math.random() * 0.65);
      droplets.push({ wx: worldX + Math.cos(ang) * dist, wz: worldZ + Math.sin(ang) * dist, sz: Math.random() > 0.45 ? 2 : 1 });
    }

    for (let i = 0; i < this.tileCount; i++) {
      const tile = this.tiles[i];
      if (worldZ + radius * 1.9 < tile.zMin || worldZ - radius * 1.9 > tile.zMax) continue;

      const { px: cx, py: cy } = this._toTilePixel(tile, worldX, worldZ);
      let dirty = false;

      for (let dy = -maxR; dy <= maxR; dy++) {
        const py = cy + dy;
        if (py < 0 || py >= this.tileH) continue;
        for (let dx = -maxR; dx <= maxR; dx++) {
          const px = cx + dx;
          if (px < 0 || px >= this.tileW) continue;
          const dist = Math.hypot(dx, dy);
          if (dist > maxR) continue;
          const angle = Math.atan2(dy, dx);
          const effR = rPx * (0.8 + 0.2 * Math.sin(angle * lobes + seedA) + 0.11 * Math.cos(angle * (lobes + 2) + seedB));
          if (dist <= effR) {
            tile.ctx.fillStyle = dist >= effR * 0.78 ? TURF.RED_BORDER : TURF.RED_CORE;
            tile.ctx.fillRect(px, py, 1, 1);
            tile.grid[py * this.tileW + px] = STATE_RED;
            dirty = true;
          }
        }
      }

      for (const dr of droplets) {
        const p = this._toTilePixel(tile, dr.wx, dr.wz);
        for (let oy = 0; oy < dr.sz; oy++) {
          for (let ox = 0; ox < dr.sz; ox++) {
            const tx = p.px + ox;
            const ty = p.py + oy;
            if (tx < 0 || tx >= this.tileW || ty < 0 || ty >= this.tileH) continue;
            tile.ctx.fillStyle = ox === 0 && oy === 0 ? TURF.RED_CORE : TURF.RED_BORDER;
            tile.ctx.fillRect(tx, ty, 1, 1);
            tile.grid[ty * this.tileW + tx] = STATE_RED;
            dirty = true;
          }
        }
      }

      if (dirty) tile.texture.needsUpdate = true;
    }
  }

  eraseSplat(worldX, worldZ, radius = TURF.SPLAT_BASE_RADIUS) {
    const rPx = Math.max(3, Math.round(radius * this.pxPerUnitX));
    for (let i = 0; i < this.tileCount; i++) {
      const tile = this.tiles[i];
      if (worldZ + radius < tile.zMin || worldZ - radius > tile.zMax) continue;
      const { px: cx, py: cy } = this._toTilePixel(tile, worldX, worldZ);
      let dirty = false;
      for (let dy = -rPx; dy <= rPx; dy++) {
        const py = cy + dy;
        if (py < 0 || py >= this.tileH) continue;
        for (let dx = -rPx; dx <= rPx; dx++) {
          const px = cx + dx;
          if (px < 0 || px >= this.tileW) continue;
          if (dx * dx + dy * dy <= rPx * rPx) {
            tile.ctx.clearRect(px, py, 1, 1);
            tile.ctx.fillStyle = TURF.WET_COLOR;
            tile.ctx.fillRect(px, py, 1, 1);
            tile.grid[py * this.tileW + px] = STATE_WET;
            dirty = true;
          }
        }
      }
      if (dirty) tile.texture.needsUpdate = true;
    }
  }

  /**
   * Erases red tomato paint inside a world rectangle centered at (centerX, centerZ)
   * with given width (X) and length (Z) — called every frame by Mayor's Water-Sweeper Bus!
   */
  eraseRect(centerX, centerZ, width, length) {
    const minX = centerX - width / 2;
    const maxX = centerX + width / 2;
    const minZ = centerZ - length / 2;
    const maxZ = centerZ + length / 2;

    for (let i = 0; i < this.tileCount; i++) {
      const tile = this.tiles[i];
      if (maxZ < tile.zMin || minZ > tile.zMax) continue;
      const a = this._toTilePixel(tile, minX, Math.max(tile.zMin, minZ));
      const b = this._toTilePixel(tile, maxX, Math.min(tile.zMax, maxZ));
      const x0 = Math.max(0, Math.min(a.px, b.px));
      const x1 = Math.min(this.tileW - 1, Math.max(a.px, b.px));
      const y0 = Math.max(0, Math.min(a.py, b.py));
      const y1 = Math.min(this.tileH - 1, Math.max(a.py, b.py));
      const w = x1 - x0 + 1;
      const h = y1 - y0 + 1;
      if (w <= 0 || h <= 0) continue;

      tile.ctx.clearRect(x0, y0, w, h);
      tile.ctx.fillStyle = TURF.WET_COLOR;
      tile.ctx.fillRect(x0, y0, w, h);
      for (let y = y0; y <= y1; y++) {
        const row = y * this.tileW;
        for (let x = x0; x <= x1; x++) tile.grid[row + x] = STATE_WET;
      }
      tile.texture.needsUpdate = true;
    }
  }

  getSurfaceAt(worldX, worldZ) {
    if (worldX < -ARENA.HALF_WIDTH || worldX > ARENA.HALF_WIDTH) return 'clean';
    const ti = this._tileIndexForZ(worldZ);
    if (ti === -1) return 'clean';
    const tile = this.tiles[ti];
    const { px, py } = this._toTilePixel(tile, worldX, worldZ);
    if (px < 0 || px >= this.tileW || py < 0 || py >= this.tileH) return 'clean';
    const code = tile.grid[py * this.tileW + px];
    if (code === STATE_RED) return 'red';
    if (code === STATE_WET) return 'wet';
    return 'clean';
  }

  spawnDroplets(worldX, worldY, worldZ, count, speed = 5.5, kind = 'red') {
    const maxParticles = 190;
    for (let i = 0; i < count; i++) {
      if (this._particles.length >= maxParticles) break;
      let mat = Math.random() > 0.35 ? this._matCore : this._matDark;
      if (kind === 'wet') mat = this._matWet;
      else if (kind === 'fire') mat = Math.random() > 0.45 ? this._matFire : this._matYellow;

      const mesh = new THREE.Mesh(this._particleGeo, mat);
      const scale = 0.65 + Math.random() * 0.95;
      mesh.scale.setScalar(scale);
      mesh.position.set(worldX, worldY, worldZ);
      const ang = Math.random() * Math.PI * 2;
      const horiz = (0.3 + Math.random() * 0.75) * speed;
      const vel = new THREE.Vector3(Math.cos(ang) * horiz, (0.45 + Math.random() * 0.75) * speed, Math.sin(ang) * horiz);
      this._particleGroup.add(mesh);
      this._particles.push({ mesh, vel, life: 0.3 + Math.random() * 0.28, maxLife: 0.58, baseScale: scale, floatUp: kind === 'fire' });
    }
  }

  update(delta) {
    for (let i = this._particles.length - 1; i >= 0; i--) {
      const p = this._particles[i];
      p.life -= delta;
      if (p.life <= 0) {
        this._particleGroup.remove(p.mesh);
        this._particles.splice(i, 1);
        continue;
      }
      p.vel.y += (p.floatUp ? 6.0 : -19.0) * delta;
      p.mesh.position.addScaledVector(p.vel, delta);
      if (!p.floatUp && p.mesh.position.y < 0.08) {
        p.mesh.position.y = 0.08;
        p.vel.y *= -0.25;
        p.vel.x *= 0.6;
        p.vel.z *= 0.6;
      }
      p.mesh.scale.setScalar(Math.max(0.1, p.baseScale * (p.life / p.maxLife)));
    }
  }

  reset() {
    for (const tile of this.tiles) {
      tile.ctx.clearRect(0, 0, this.tileW, this.tileH);
      tile.grid.fill(STATE_CLEAN);
      tile.texture.needsUpdate = true;
    }
    for (const p of this._particles) this._particleGroup.remove(p.mesh);
    this._particles.length = 0;
  }

  dispose() {
    this.reset();
    for (const tile of this.tiles) {
      tile.texture.dispose();
      tile.geo.dispose();
      tile.mat.dispose();
    }
    this.scene.remove(this._group);
    this.scene.remove(this._particleGroup);
  }
}
