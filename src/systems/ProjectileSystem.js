import * as THREE from 'three';
import { ARENA, PROJECTILES } from '../config/constants.js';

/**
 * ProjectileSystem (Phase 4 — 4 Unmistakable Visual Types):
 * 1) NORMAL (Squeezed): Smooth round bright festival-red #FF3329, green stem, NO glow/halo!
 * 2) HARD TOMATO: 25% larger spiky faceted dark maroon #5C0014 + pulsing YELLOW-GOLD wireframe halo!
 * 3) SPICY CHILI: Elongated tapered neon molten ORANGE-YELLOW #FF6A00/#FFE600 w/ rising fire sparks!
 * 4) SOAP-BOMB: Chunky dark navy/charcoal w/ flashing electric-CYAN soap rings & cyan bubbles!
 */
export class ProjectileSystem {
  constructor(scene, textures, turf, arena) {
    this.scene = scene;
    this.textures = textures;
    this.turf = turf;
    this.arena = arena;

    this.projectiles = [];
    this._highlighted = null;
    this._trailParticles = [];

    this._group = new THREE.Group();
    this._group.name = 'TomatoProjectiles';
    this.scene.add(this._group);

    this._trailGroup = new THREE.Group();
    this._trailGroup.name = 'ProjectileTrails';
    this.scene.add(this._trailGroup);

    // 1. NORMAL Squeezed Tomato (smooth round bright #FF3329, NO halo/glow)
    this._softGeo = new THREE.SphereGeometry(0.32, 8, 6);
    this._stemGeo = new THREE.BoxGeometry(0.11, 0.13, 0.11);
    this._softMat = new THREE.MeshStandardMaterial({ map: this.textures.tomatoSkin, color: 0xff3329, roughness: 0.8 });
    this._stemMat = new THREE.MeshStandardMaterial({ color: 0x45c435, flatShading: true });

    // 2. HARD Tomato (25% larger angular spiky #5C0014 armored rock + bright YELLOW-GOLD wireframe halo!)
    this._hardGeo = new THREE.IcosahedronGeometry(0.45, 0);
    this._spikeGeo = new THREE.ConeGeometry(0.12, 0.28, 4);
    this._hardMat = new THREE.MeshStandardMaterial({
      map: this.textures.hardTomatoSkin,
      color: 0x5c0014,
      emissive: 0x3b000d,
      emissiveIntensity: 0.65,
      flatShading: true,
      roughness: 0.2,
      metalness: 0.35,
    });
    this._goldWireGeo = new THREE.TorusGeometry(0.7, 0.065, 5, 12);
    this._goldWireMat = new THREE.MeshBasicMaterial({ color: 0xffe033, wireframe: true });

    // 3. SPICY CHILI TOMATO (completely distinct elongated fiery orange-yellow cone!)
    this._chiliGeo = new THREE.ConeGeometry(0.28, 0.86, 6);
    this._chiliMat = new THREE.MeshStandardMaterial({
      map: this.textures.chiliTomatoSkin,
      color: 0xff6a00,
      emissive: 0xff9e00,
      emissiveIntensity: 1.15,
      flatShading: true,
      roughness: 0.25,
    });

    // 4. SOAP-BOMB (dark navy/charcoal w/ flashing electric-CYAN soap rings!)
    this._bombGeo = new THREE.OctahedronGeometry(0.4, 1);
    this._bombMat = new THREE.MeshStandardMaterial({ map: this.textures.soapBombSkin, flatShading: true, roughness: 0.35, metalness: 0.25 });
    this._soapRingGeo = new THREE.TorusGeometry(0.48, 0.06, 5, 12);
    this._soapRingMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });

    // Trail particles
    this._trailGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    this._trailSoftMat = new THREE.MeshBasicMaterial({ color: 0xff5a4e, transparent: true, opacity: 0.68 });
    this._trailHardMat = new THREE.MeshBasicMaterial({ color: 0xb80f28, transparent: true, opacity: 0.92 });
    this._trailChiliMat = new THREE.MeshBasicMaterial({ color: 0xffe600, transparent: true, opacity: 0.95 });
    this._trailCyanMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.92 });

    this._tmpCamDir = new THREE.Vector3();
    this._tmpToProj = new THREE.Vector3();
    this._tmpHitCenter = new THREE.Vector3();
    this._tmpMayorPos = new THREE.Vector3();
  }

  _trimPool() {
    if (this.projectiles.length >= PROJECTILES.MAX_ACTIVE) {
      const oldest = this.projectiles.shift();
      if (this._highlighted === oldest) this._highlighted = null;
      this._group.remove(oldest.mesh);
    }
  }

  spawnCivilianTomato(origin, velocity) {
    this._trimPool();
    const g = new THREE.Group();
    g.add(new THREE.Mesh(this._softGeo, this._softMat));
    const stem = new THREE.Mesh(this._stemGeo, this._stemMat);
    stem.position.y = 0.28;
    g.add(stem);
    g.position.copy(origin);
    this._group.add(g);

    this.projectiles.push({ mesh: g, ring: null, soapRings: null, vel: velocity.clone(), spin: new THREE.Vector3(3, 5, 2), life: 4.0, splatRadius: PROJECTILES.CIV_SPLAT_RADIUS, gravity: PROJECTILES.CIV_GRAVITY, trailTimer: 0, type: 'squeezed_civ', source: 'civ' });
  }

  spawnPlayerTomato(origin, velocity, kind = 'soft') {
    this._trimPool();
    const g = new THREE.Group();
    const isChili = kind === 'chili_soft' || kind === 'chili_hard';
    const isHard = kind === 'hard' || kind === 'chili_hard';

    if (isChili) {
      const cone = new THREE.Mesh(this._chiliGeo, this._chiliMat);
      cone.rotation.x = Math.PI / 2;
      g.add(cone);
    } else if (isHard) {
      g.add(new THREE.Mesh(this._hardGeo, this._hardMat));
      g.add(new THREE.Mesh(this._goldWireGeo, this._goldWireMat));
    } else {
      g.add(new THREE.Mesh(this._softGeo, this._softMat));
      const stem = new THREE.Mesh(this._stemGeo, this._stemMat);
      stem.position.y = 0.28;
      g.add(stem);
    }
    g.position.copy(origin);
    this._group.add(g);

    this.projectiles.push({
      mesh: g, ring: null, soapRings: null,
      vel: velocity.clone(),
      spin: new THREE.Vector3(10, 8, -9),
      life: PROJECTILES.LIFETIME,
      splatRadius: isChili ? PROJECTILES.CHILI_BLAST_RADIUS : PROJECTILES.SPLAT_RADIUS,
      gravity: PROJECTILES.GRAVITY,
      trailTimer: 0,
      type: isChili ? 'chili_player' : (isHard ? 'hard_player' : 'squeezed_player'),
      isChili, isHard, source: 'player',
    });
  }

  spawnHardTomato(origin, velocity, isChili = false) {
    this._trimPool();
    const g = new THREE.Group();
    if (isChili) {
      const cone = new THREE.Mesh(this._chiliGeo, this._chiliMat);
      cone.rotation.x = Math.PI / 2;
      g.add(cone);
    } else {
      g.add(new THREE.Mesh(this._hardGeo, this._hardMat));
      const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      for (const [dx, dy, dz] of dirs) {
        const sp = new THREE.Mesh(this._spikeGeo, this._hardMat);
        sp.position.set(dx * 0.36, dy * 0.36, dz * 0.36);
        if (dx !== 0) sp.rotation.z = -dx * Math.PI / 2;
        if (dy < 0) sp.rotation.z = Math.PI;
        if (dz !== 0) sp.rotation.x = dz * Math.PI / 2;
        g.add(sp);
      }
    }

    const ring = new THREE.Mesh(this._goldWireGeo, this._goldWireMat);
    g.add(ring);
    g.position.copy(origin);
    this._group.add(g);

    this.projectiles.push({
      mesh: g, ring, soapRings: null,
      vel: velocity.clone(),
      spin: new THREE.Vector3(6, 5, -5),
      life: PROJECTILES.LIFETIME,
      splatRadius: isChili ? PROJECTILES.CHILI_BLAST_RADIUS : PROJECTILES.NPC_SPLAT_RADIUS,
      gravity: PROJECTILES.NPC_GRAVITY,
      trailTimer: 0,
      type: isChili ? 'chili_hard' : 'hard',
      isChili, source: 'npc',
    });
  }

  spawnSoapBomb(origin, velocity) {
    this._trimPool();
    const g = new THREE.Group();
    g.add(new THREE.Mesh(this._bombGeo, this._bombMat));
    const r1 = new THREE.Mesh(this._soapRingGeo, this._soapRingMat);
    const r2 = new THREE.Mesh(this._soapRingGeo, this._soapRingMat);
    r2.rotation.y = Math.PI / 2;
    g.add(r1, r2);
    g.position.copy(origin);
    this._group.add(g);

    this.projectiles.push({
      mesh: g, ring: null, soapRings: [r1, r2],
      vel: velocity.clone(),
      spin: new THREE.Vector3(5, 9, 4),
      life: PROJECTILES.LIFETIME,
      splatRadius: PROJECTILES.BOMB_ERASE_RADIUS,
      gravity: PROJECTILES.NPC_GRAVITY,
      trailTimer: 0,
      type: 'bomb', source: 'npc',
    });
  }

  _spawnTrailDot(pos, type) {
    if (this._trailParticles.length >= 190) return;
    let mat = this._trailSoftMat, scale = 0.65;
    if (type === 'bomb') { mat = this._trailCyanMat; scale = 1.15; }
    else if (type === 'chili_hard' || type === 'chili_player') { mat = this._trailChiliMat; scale = 1.35; }
    else if (type === 'hard' || type === 'hard_player') { mat = this._trailHardMat; scale = 1.12; }
    const mesh = new THREE.Mesh(this._trailGeo, mat);
    mesh.position.copy(pos);
    mesh.scale.setScalar(scale);
    this._trailGroup.add(mesh);
    this._trailParticles.push({ mesh, life: type === 'squeezed_civ' ? 0.1 : 0.28, maxLife: type === 'squeezed_civ' ? 0.1 : 0.28, baseScale: scale, floatUp: type.includes('chili') });
  }

  findCatchableProjectile(camera, maxDist = PROJECTILES.CATCH_DISTANCE) {
    const camPos = camera.position;
    camera.getWorldDirection(this._tmpCamDir);
    let best = null, bestScore = -Infinity;
    const maxDistSq = maxDist * maxDist;
    for (const p of this.projectiles) {
      if (p.source !== 'npc') continue;
      const dSq = camPos.distanceToSquared(p.mesh.position);
      if (dSq > maxDistSq) continue;
      this._tmpToProj.subVectors(p.mesh.position, camPos).normalize();
      const dot = this._tmpCamDir.dot(this._tmpToProj);
      if (dot < PROJECTILES.CATCH_CONE_DOT) continue;
      const score = dot * 3.0 - Math.sqrt(dSq) * 0.25;
      if (score > bestScore) { bestScore = score; best = p; }
    }
    this._highlighted = best;
    return best;
  }

  consumeProjectile(proj) {
    const idx = this.projectiles.indexOf(proj);
    if (idx === -1) return null;
    const pt = proj.mesh.position.clone();
    const type = proj.type;
    if (this._highlighted === proj) this._highlighted = null;
    this._group.remove(proj.mesh);
    this.projectiles.splice(idx, 1);
    return { pos: pt, type };
  }

  _impact(index, hitFloor, x, y, z, ctx) {
    const proj = this.projectiles[index];
    if (this._highlighted === proj) this._highlighted = null;
    this._group.remove(proj.mesh);
    this.projectiles.splice(index, 1);

    if (proj.type === 'bomb') {
      this.turf.eraseSplat(x, z, PROJECTILES.BOMB_ERASE_RADIUS);
      this.turf.spawnDroplets(x, Math.max(0.2, y + 0.16), z, 18, 7.2, 'wet');
      if (ctx?.onBombImpact) ctx.onBombImpact(x, y, z);
      return;
    }
    if (proj.type === 'chili_player') {
      this.turf.paintSplat(x, z, PROJECTILES.CHILI_BLAST_RADIUS);
      this.turf.spawnDroplets(x, Math.max(0.25, y + 0.2), z, 28, 9.8, 'fire');
      if (ctx?.onChiliBlast) ctx.onChiliBlast(x, z, PROJECTILES.CHILI_STUN_RADIUS);
      return;
    }
    if (hitFloor || y <= 1.8) this.turf.paintSplat(x, z, proj.splatRadius);
    const count = proj.source === 'player' ? 18 : proj.source === 'npc' ? 12 : 6;
    this.turf.spawnDroplets(x, Math.max(0.18, y + 0.15), z, count, proj.source === 'player' ? 7.8 : 4.8, 'red');
    if (ctx?.onSplatImpact) ctx.onSplatImpact(x, y, z, proj.splatRadius, proj.source === 'civ');
    if ((proj.type === 'hard' || proj.type === 'hard_player' || proj.type === 'chili_hard') && ctx?.onCartCheck) {
      ctx.onCartCheck(x, z);
    }
  }

  update(worldDelta, ctx) {
    if (worldDelta <= 0) return;

    for (let i = this._trailParticles.length - 1; i >= 0; i--) {
      const tp = this._trailParticles[i];
      tp.life -= worldDelta;
      if (tp.life <= 0) { this._trailGroup.remove(tp.mesh); this._trailParticles.splice(i, 1); }
      else {
        if (tp.floatUp) tp.mesh.position.y += 2.8 * worldDelta;
        tp.mesh.scale.setScalar(Math.max(0.1, (tp.life / tp.maxLife) * tp.baseScale));
      }
    }

    const colliders = ctx?.allColliders ?? this.arena.getColliders();
    const nowPulse = Math.sin(performance.now() * 0.02);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= worldDelta;
      if (p.life <= 0) { this._group.remove(p.mesh); this.projectiles.splice(i, 1); continue; }

      p.vel.y -= p.gravity * worldDelta;
      p.mesh.position.addScaledVector(p.vel, worldDelta);
      p.mesh.rotation.x += p.spin.x * worldDelta;
      p.mesh.rotation.y += p.spin.y * worldDelta;
      p.mesh.rotation.z += p.spin.z * worldDelta;

      if (p.ring && ctx?.camera) {
        p.ring.lookAt(ctx.camera.position);
        p.ring.scale.setScalar(0.95 + nowPulse * 0.14);
      }
      if (p.soapRings) {
        p.soapRings[0].rotation.x += worldDelta * 12;
        p.soapRings[1].rotation.z += worldDelta * 12;
      }

      p.trailTimer -= worldDelta;
      if (p.trailTimer <= 0) {
        p.trailTimer = p.type === 'squeezed_civ' ? 0.1 : 0.025;
        this._spawnTrailDot(p.mesh.position, p.type);
      }

      const pos = p.mesh.position;

      // Player hit check (hostile NPC only!)
      if (p.source === 'npc' && ctx?.playerPos) {
        const dx = pos.x - ctx.playerPos.x, dy = pos.y - (ctx.playerPos.y - 0.35), dz = pos.z - ctx.playerPos.z;
        if (dx * dx + dz * dz < 0.72 * 0.72 && Math.abs(dy) < 1.05) {
          if (p.type === 'bomb') {
            if (ctx.onBombHitPlayer) ctx.onBombHitPlayer(pos);
            this._impact(i, false, pos.x, pos.y, pos.z, ctx);
            continue;
          } else if (!ctx.playerDashing && ctx.onHitPlayer) {
            ctx.onHitPlayer(PROJECTILES.NPC_DAMAGE);
            this._impact(i, false, pos.x, pos.y, pos.z, ctx);
            continue;
          }
        }
      }

      // Player projectile hits Mayor Boss!
      if (p.source === 'player' && ctx?.mayor && !ctx.mayor.defeated) {
        ctx.mayor.getMayorWorldPos(this._tmpMayorPos);
        const dx = pos.x - this._tmpMayorPos.x, dy = pos.y - this._tmpMayorPos.y, dz = pos.z - this._tmpMayorPos.z;
        if (dx * dx + dz * dz < 1.75 * 1.75 && Math.abs(dy) < 2.2) {
          const kind = p.isChili ? 'chili' : (p.isHard ? 'hard' : 'normal');
          this._impact(i, false, pos.x, pos.y, pos.z, ctx);
          if (ctx.onHitMayor) ctx.onHitMayor(kind);
          continue;
        }
      }

      // Player projectile hits Thugs (street OR bus guards!)
      if (p.source === 'player' && ctx?.thugs) {
        let hit = false;
        for (const thug of ctx.thugs) {
          if (thug.isStunned() || thug.isEliminated()) continue;
          thug.getHitCenter(this._tmpHitCenter);
          const dx = pos.x - this._tmpHitCenter.x, dy = pos.y - this._tmpHitCenter.y, dz = pos.z - this._tmpHitCenter.z;
          if (dx * dx + dz * dz < 1.1 * 1.1 && Math.abs(dy) < 1.5) {
            this.turf.paintSplat(thug.root.position.x, thug.root.position.z, p.splatRadius);
            const wasHard = p.isHard, wasChili = p.isChili;
            this._impact(i, false, pos.x, pos.y, pos.z, ctx);
            if (ctx.onHitThug) ctx.onHitThug(thug, wasHard, wasChili);
            hit = true;
            break;
          }
        }
        if (hit) continue;
      }

      if (pos.y <= 0.24) { this._impact(i, true, pos.x, 0.06, pos.z, ctx); continue; }
      if (Math.abs(pos.x) > ARENA.PLAZA_HALF_WIDTH || pos.z < ARENA.Z_MIN || pos.z > ARENA.Z_MAX) {
        this._impact(i, false, pos.x, pos.y, pos.z, ctx); continue;
      }

      const r = 0.24;
      let hitSolid = false, hitLow = false;
      for (const col of colliders) {
        if (!col.active || col.type === 'bouncy') continue;
        if (pos.x + r > col.minX && pos.x - r < col.maxX && pos.y + r > col.minY && pos.y - r < col.maxY && pos.z + r > col.minZ && pos.z - r < col.maxZ) {
          hitSolid = true;
          hitLow = col.maxY <= ARENA.SIDEWALK_HEIGHT + 0.05;
          break;
        }
      }
      if (hitSolid) this._impact(i, hitLow, pos.x, pos.y, pos.z, ctx);
    }
  }

  reset() {
    this._highlighted = null;
    for (const p of this.projectiles) this._group.remove(p.mesh);
    this.projectiles.length = 0;
    for (const tp of this._trailParticles) this._trailGroup.remove(tp.mesh);
    this._trailParticles.length = 0;
  }

  dispose() {
    this.reset();
    this.scene.remove(this._group);
    this.scene.remove(this._trailGroup);
  }
}
