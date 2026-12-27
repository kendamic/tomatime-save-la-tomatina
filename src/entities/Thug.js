import * as THREE from 'three';
import { ARENA, PROJECTILES, STAGE_AI, THUG } from '../config/constants.js';

const STATE_TACTICAL_MOVE = 'TACTICAL_MOVE';
const STATE_PLANT_AND_AIM = 'PLANT_AND_AIM';
const STATE_EVADE_RECOVER = 'EVADE_RECOVER';
const STATE_STUNNED = 'STUNNED';
const STATE_ELIMINATED = 'ELIMINATED';

/** Fast 2D XZ segment vs solid AABB slab intersection check for Thug Line-of-Sight. */
function segmentHitsBoxXZ(ax, az, bx, bz, minX, maxX, minZ, maxZ) {
  const dx = bx - ax;
  const dz = bz - az;
  let tMin = 0.0;
  let tMax = 1.0;

  if (Math.abs(dx) < 1e-6) {
    if (ax < minX || ax > maxX) return false;
  } else {
    let t1 = (minX - ax) / dx;
    let t2 = (maxX - ax) / dx;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (az < minZ || az > maxZ) return false;
  } else {
    let t1 = (minZ - az) / dz;
    let t2 = (maxZ - az) / dz;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  return tMin >= 0.0 && tMin <= 1.0;
}

/**
 * Neat, Clean Megabonk Pixel-Art Tactical Thug (3-State Smart AI):
 * - STATE 1: TACTICAL_MOVE — Weaves/zig-zags smartly around cover to enter
 *   firing range (18-85u) and secure an unobstructed line of sight.
 * - STATE 2: PLANT_AND_AIM — Deliberately STOPS moving, plants feet firmly in
 *   a wide athletic stance (zero foot-sliding!), tracks live player velocity,
 *   aborts cleanly if player ducks behind cover mid-aim, and fires a lethal
 *   predictive ballistic Hard Tomato / Chili / Soap-Bomb!
 * - STATE 3: EVADE_RECOVER — Breaks stance post-throw (or when rushed < 10u)
 *   and zig-zags/backpedals to a fresh angle for 1.2-2.2s.
 * - Snappy 9 FPS stepped keyframe animations synced to exact AI state!
 */
export class Thug {
  constructor(scene, textures, spawnPos, index = 0, options = {}) {
    this.scene = scene;
    this.textures = textures;
    this.index = index;
    this.basePos = new THREE.Vector3(spawnPos.x, spawnPos.y, spawnPos.z);
    this.isBodyguard = Boolean(options.isBodyguard);
    this.busOffset = options.busOffset ? options.busOffset.clone() : null;

    this.state = STATE_TACTICAL_MOVE;
    this._stateTimer = 0;
    this._throwCooldown = 0.6 + (index % 4) * 0.45;
    this._animAccum = 0;
    this._stepTime = index * 1.1;
    this._stridePhase = index * 0.8;
    this._strafeDir = index % 2 === 0 ? 1 : -1;
    this._flankTimer = 1.0 + Math.random() * 1.0;
    this._pauseTimer = 0;
    this._isMoving = false;
    this._moveDirX = 0;
    this._moveDirZ = 1;
    this._throwWhipTimer = 0;
    this._flinchTimer = 0;
    this.tutorialProtected = false; // Invulnerable to KO/stun during Tutorial Steps 1–3!
    this._nextThrowType = 'hard';
    this._launchVel = new THREE.Vector3();

    this.root = new THREE.Group();
    this.root.name = this.isBodyguard ? `BusGuard_${index}` : `StreetThug_${index}`;
    this.root.position.copy(this.basePos);
    this._bodyPivot = new THREE.Group();
    this.root.add(this._bodyPivot);

    this._buildArticulatedModel();
    this.scene.add(this.root);
  }

  _buildArticulatedModel() {
    const jacketFrontMat = new THREE.MeshStandardMaterial({
      map: this.isBodyguard ? this.textures.thugJacketGuard : this.textures.thugJacket,
      flatShading: true,
      roughness: 0.86,
    });
    const jacketPlainMat = new THREE.MeshStandardMaterial({
      color: this.isBodyguard ? 0x1f3358 : 0x2f3542,
      flatShading: true,
      roughness: 0.88,
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      map: this.isBodyguard ? this.textures.thugSleeveGuard : this.textures.thugSleeve,
      flatShading: true,
      roughness: 0.86,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      map: this.textures.thugPants,
      flatShading: true,
      roughness: 0.88,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      map: this.textures.handSkin,
      flatShading: true,
      roughness: 0.78,
    });
    const skinPlainMat = new THREE.MeshStandardMaterial({
      color: 0xe8a87c,
      flatShading: true,
      roughness: 0.8,
    });
    const faceMat = new THREE.MeshStandardMaterial({
      map: this.isBodyguard ? this.textures.thugFaceGuard : this.textures.thugFace,
      flatShading: true,
      roughness: 0.78,
    });
    const bandanaMat = new THREE.MeshStandardMaterial({
      map: this.isBodyguard ? this.textures.thugBandanaGuard : this.textures.thugBandanaClean,
      flatShading: true,
      roughness: 0.74,
    });
    const hardTomMat = new THREE.MeshStandardMaterial({ map: this.textures.hardTomatoSkin, color: 0x5c0014, emissive: 0x45000f, emissiveIntensity: 0.65, flatShading: true });
    const chiliMat = new THREE.MeshStandardMaterial({ map: this.textures.chiliTomatoSkin, emissive: 0xff6200, emissiveIntensity: 0.95, flatShading: true });
    const bombMat = new THREE.MeshStandardMaterial({ map: this.textures.soapBombSkin, flatShading: true });

    this._flashMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.0, side: THREE.BackSide });

    // Hip-pivoted LEFT & RIGHT LEGS with crisp cuffed dark boots
    this._leftLegPivot = new THREE.Group();
    this._leftLegPivot.position.set(-0.21, 0.9, 0);
    const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.9, 0.34), pantsMat);
    lLeg.position.set(0, -0.45, 0);
    lLeg.castShadow = true;
    this._leftLegPivot.add(lLeg);
    this._bodyPivot.add(this._leftLegPivot);

    this._rightLegPivot = new THREE.Group();
    this._rightLegPivot.position.set(0.21, 0.9, 0);
    const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.9, 0.34), pantsMat);
    rLeg.position.set(0, -0.45, 0);
    rLeg.castShadow = true;
    this._rightLegPivot.add(rLeg);
    this._bodyPivot.add(this._rightLegPivot);

    // Articulated TORSO pivot (front face +Z has crisp tailored jacket/lapels/V-neck/belt!)
    this._torsoPivot = new THREE.Group();
    this._torsoPivot.position.set(0, 0.9, 0);
    this._bodyPivot.add(this._torsoPivot);

    const torsoMats = [jacketPlainMat, jacketPlainMat, jacketPlainMat, jacketPlainMat, jacketFrontMat, jacketPlainMat];
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.02, 0.54), torsoMats);
    torso.position.set(0, 0.51, 0);
    torso.castShadow = true;
    this._torsoPivot.add(torso);

    const shoulderGeo = new THREE.BoxGeometry(0.28, 0.22, 0.56);
    for (const sx of [-0.42, 0.42]) {
      const sh = new THREE.Mesh(shoulderGeo, jacketPlainMat);
      sh.position.set(sx, 0.94, 0);
      this._torsoPivot.add(sh);
    }

    const neckBand = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.56), bandanaMat);
    neckBand.position.set(0, 1.01, 0);
    this._torsoPivot.add(neckBand);

    // Articulated HEAD pivot (sunglasses + bandana front strictly on +Z!)
    this._headPivot = new THREE.Group();
    this._headPivot.position.set(0, 1.06, 0);
    const headMats = [skinPlainMat, skinPlainMat, bandanaMat, skinPlainMat, faceMat, skinPlainMat];
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.62, 0.6), headMats);
    head.position.set(0, 0.31, 0);
    head.castShadow = true;
    this._headPivot.add(head);

    const bandana = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.2, 0.66), bandanaMat);
    bandana.position.set(0, 0.5, 0);
    this._headPivot.add(bandana);
    const knot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.16), bandanaMat);
    knot.position.set(0, 0.47, -0.37);
    this._headPivot.add(knot);
    for (const side of [-1, 1]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.08), bandanaMat);
      tail.position.set(side * 0.08, 0.34, -0.4);
      tail.rotation.set(0.25, 0, side * 0.22);
      this._headPivot.add(tail);
    }
    this._torsoPivot.add(this._headPivot);

    // Shoulder-pivoted LEFT ARM w/ cuffed sleeve + distinct hand
    this._leftArmPivot = new THREE.Group();
    this._leftArmPivot.position.set(-0.63, 0.88, 0);
    const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.28), sleeveMat);
    lArm.position.set(0, -0.34, 0);
    lArm.castShadow = true;
    this._leftArmPivot.add(lArm);
    const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), skinMat);
    lHand.position.set(0, -0.78, 0);
    this._leftArmPivot.add(lHand);
    this._torsoPivot.add(this._leftArmPivot);

    // Shoulder-pivoted RIGHT throwing ARM w/ cuffed sleeve + distinct hand
    this._rightArmPivot = new THREE.Group();
    this._rightArmPivot.position.set(0.63, 0.88, 0);
    const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.28), sleeveMat);
    rArm.position.set(0, -0.34, 0);
    rArm.castShadow = true;
    this._rightArmPivot.add(rArm);
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), skinMat);
    fist.position.set(0, -0.78, 0);
    this._rightArmPivot.add(fist);

    this._telHard = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), hardTomMat);
    this._telHard.position.set(0, -0.96, 0.2);
    this._telHard.visible = false;
    this._rightArmPivot.add(this._telHard);

    this._telChili = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.56, 6), chiliMat);
    this._telChili.rotation.x = Math.PI / 2;
    this._telChili.position.set(0, -0.96, 0.2);
    this._telChili.visible = false;
    this._rightArmPivot.add(this._telChili);

    this._telBomb = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), bombMat);
    this._telBomb.position.set(0, -0.96, 0.2);
    this._telBomb.visible = false;
    this._rightArmPivot.add(this._telBomb);

    this._torsoPivot.add(this._rightArmPivot);

    const shell = new THREE.Mesh(new THREE.BoxGeometry(1.22, 2.74, 0.82), this._flashMat);
    shell.position.set(0, 1.37, 0);
    this._bodyPivot.add(shell);

    this._stunRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 5, 10), new THREE.MeshBasicMaterial({ color: 0xffd84a }));
    this._stunRing.rotation.x = Math.PI / 2;
    this._stunRing.position.set(0, 0.95, 0);
    this._stunRing.visible = false;
    this.root.add(this._stunRing);
  }

  isStunned() { return this.state === STATE_STUNNED; }
  isEliminated() { return this.state === STATE_ELIMINATED; }

  getHitCenter(out = new THREE.Vector3()) {
    return out.set(this.root.position.x, this.root.position.y + 1.35, this.root.position.z);
  }

  /** Comedic hit-flinch without knocking out or removing the thug (Tutorial Steps 1–3). */
  triggerFlinch() {
    this._flinchTimer = 0.3;
    this._flashMat.color.setHex(0xffe033);
    this._flashMat.opacity = 0.72;
  }

  stun(duration = THUG.STUN_DURATION) {
    if (this.state === STATE_ELIMINATED) return;
    if (this.tutorialProtected) { this.triggerFlinch(); return; }
    this.state = STATE_STUNNED;
    this._stateTimer = duration;
    this._hideTelegraph();
    this._stunRing.visible = true;
    this._bodyPivot.rotation.x = -Math.PI / 2;
    this._bodyPivot.position.set(0, 0.34, 0.85);
  }

  eliminate(launchDir) {
    if (this.tutorialProtected) { this.triggerFlinch(); return; }
    this.state = STATE_ELIMINATED;
    this._stateTimer = this.isBodyguard ? 999 : THUG.ELIM_RESPAWN_TIME;
    this._hideTelegraph();
    this._stunRing.visible = false;
    this._launchVel.set(launchDir.x * 24, 15.5, launchDir.z * 24);
  }

  _hideTelegraph() {
    this._telHard.visible = false;
    this._telChili.visible = false;
    this._telBomb.visible = false;
    this._flashMat.opacity = 0;
  }

  _hasLineOfSight(playerPos, allColliders) {
    if (!allColliders) return true;
    const tx = this.root.position.x;
    const tz = this.root.position.z;
    const ty = this.root.position.y + 2.0;
    const px = playerPos.x;
    const pz = playerPos.z;
    for (let i = 0; i < allColliders.length; i++) {
      const col = allColliders[i];
      if (!col.active || col.type === 'bouncy') continue;
      // Ignore bus/low obstacles if the thug is standing ABOVE them (e.g. rooftop guards!)
      if (col.maxY <= ty - 0.1 || col.maxY < 1.25) continue;
      // Ignore tiny side walls outside street corridor
      if (Math.abs(col.minX) > 16.5 && Math.abs(col.maxX) > 16.5) continue;
      if (segmentHitsBoxXZ(tx, tz, px, pz, col.minX, col.maxX, col.minZ, col.maxZ)) {
        return false;
      }
    }
    return true;
  }

  _pickNextThrow(ai) {
    const roll = Math.random();
    if (roll < ai.bombChance) {
      this._nextThrowType = 'bomb';
      this._telBomb.visible = true;
      this._flashMat.color.setHex(0x00e5ff);
    } else if (Math.random() < PROJECTILES.CHILI_THUG_CHANCE) {
      this._nextThrowType = 'chili_hard';
      this._telChili.visible = true;
      this._flashMat.color.setHex(0xff8c1a);
    } else {
      this._nextThrowType = 'hard';
      this._telHard.visible = true;
      this._flashMat.color.setHex(0xff2a2a);
    }
  }

  _moveTactical(worldDelta, playerPos, ai, allColliders, isEvading) {
    const pos = this.root.position;
    const dx = playerPos.x - pos.x;
    const dz = playerPos.z - pos.z;
    const dist = Math.max(0.01, Math.hypot(dx, dz));
    const dirX = dx / dist;
    const dirZ = dz / dist;

    // Natural varied flank bursts (1.0s - 2.0s) instead of robotic nonstop oscillation
    this._flankTimer -= worldDelta;
    if (this._flankTimer <= 0) {
      this._flankTimer = 1.0 + Math.random() * 1.0;
      if (Math.random() < 0.7) this._strafeDir *= -1;
      if (!isEvading && dist > 18 && dist < 85 && Math.random() < 0.25) {
        this._pauseTimer = 0.25 + Math.random() * 0.25;
      }
    }

    if (this._pauseTimer > 0) {
      this._pauseTimer -= worldDelta;
      this._isMoving = false;
      return;
    }

    let moveX = -dirZ * this._strafeDir * (isEvading ? 1.0 : 0.8);
    let moveZ = dirX * this._strafeDir * (isEvading ? 1.0 : 0.8);

    if (isEvading) {
      // Break away / backpedal to a fresh angle after throwing or when rushed!
      if (dist < 22) {
        moveX -= dirX * 0.95;
        moveZ -= dirZ * 0.95;
      }
    } else {
      // Close into comfortable firing range (18-85u)
      if (dist > 85) {
        moveX += dirX * 1.15;
        moveZ += dirZ * 1.15;
      } else if (dist < 18) {
        moveX -= dirX * 0.95;
        moveZ -= dirZ * 0.95;
      } else if (dist > 34) {
        moveX += dirX * 0.45;
        moveZ += dirZ * 0.45;
      }
    }

    const len = Math.hypot(moveX, moveZ);
    if (len < 0.05) { this._isMoving = false; return; }
    const normX = moveX / len;
    const normZ = moveZ / len;
    const stepX = normX * ai.runSpeed * worldDelta;
    const stepZ = normZ * ai.runSpeed * worldDelta;

    let nextX = Math.max(ARENA.MIN_PLAYABLE_X + 0.3, Math.min(ARENA.MAX_PLAYABLE_X - 0.3, Math.max(-12.5, Math.min(12.5, pos.x + stepX))));
    let nextZ = Math.max(ARENA.MIN_PLAYABLE_Z + 12, Math.min(ARENA.MAX_PLAYABLE_Z - 12, pos.z + stepZ));

    if (allColliders) {
      const r = 0.82;
      let blockedX = false, blockedZ = false;
      for (let i = 0; i < allColliders.length; i++) {
        const col = allColliders[i];
        if (!col.active || col.type === 'bouncy' || col.maxY <= 0.4) continue;
        if (nextX + r > col.minX && nextX - r < col.maxX && pos.z + r > col.minZ && pos.z - r < col.maxZ) blockedX = true;
        if (pos.x + r > col.minX && pos.x - r < col.maxX && nextZ + r > col.minZ && nextZ - r < col.maxZ) blockedZ = true;
      }
      if (blockedX) { nextX = pos.x; this._strafeDir *= -1; }
      if (blockedZ) nextZ = pos.z;
    }

    const movedX = nextX - pos.x;
    const movedZ = nextZ - pos.z;
    this._isMoving = Math.hypot(movedX, movedZ) > 0.002;
    if (this._isMoving) {
      const mLen = Math.hypot(movedX, movedZ);
      this._moveDirX = movedX / mLen;
      this._moveDirZ = movedZ / mLen;
    }
    pos.x = Math.max(ARENA.MIN_PLAYABLE_X + 0.3, Math.min(ARENA.MAX_PLAYABLE_X - 0.3, nextX));
    pos.z = Math.max(ARENA.MIN_PLAYABLE_Z + 2.0, Math.min(ARENA.MAX_PLAYABLE_Z - 2.0, nextZ));
  }

  _faceAngle(targetYaw, speed, worldDelta) {
    let diff = targetYaw - this.root.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.root.rotation.y += diff * Math.min(1, worldDelta * speed);
  }

  update(worldDelta, playerPos, playerVel, projectiles, stageLevel = 1, busPos = null, allColliders = null, allowThrow = true) {
    if (worldDelta <= 0) return;

    if (this.isBodyguard && busPos && this.busOffset && this.state !== STATE_ELIMINATED) {
      this.root.position.set(busPos.x + this.busOffset.x, this.busOffset.y, busPos.z + this.busOffset.z);
    }

    // Comic stepped spin-tumble knockout!
    if (this.state === STATE_ELIMINATED) {
      this._stateTimer -= worldDelta;
      if (this._launchVel.y > -24) {
        this._launchVel.y -= 28 * worldDelta;
        this.root.position.addScaledVector(this._launchVel, worldDelta);
        this.root.position.x = Math.max(ARENA.MIN_PLAYABLE_X + 0.3, Math.min(ARENA.MAX_PLAYABLE_X - 0.3, this.root.position.x));
        this.root.position.z = Math.max(ARENA.MIN_PLAYABLE_Z + 2.0, Math.min(ARENA.MAX_PLAYABLE_Z - 2.0, this.root.position.z));
        this._animAccum += worldDelta;
        if (this._animAccum >= 1 / 9) {
          this._animAccum %= 1 / 9;
          this._bodyPivot.rotation.x -= 1.45;
          this._bodyPivot.rotation.z += 0.95;
        }
      } else {
        this.root.visible = false;
      }
      if (!this.isBodyguard && this._stateTimer <= 0) this.reset();
      return;
    }

    const dx = playerPos.x - this.root.position.x;
    const dz = playerPos.z - this.root.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > THUG.ACTIVE_DISTANCE) return;

    const ai = STAGE_AI[stageLevel >= 2 ? 2 : 1];
    this._stepTime += worldDelta;
    if (this._throwCooldown > 0) this._throwCooldown = Math.max(0, this._throwCooldown - worldDelta);
    if (this._throwWhipTimer > 0) this._throwWhipTimer = Math.max(0, this._throwWhipTimer - worldDelta);

    if (this.state === STATE_STUNNED) {
      this._stateTimer -= worldDelta;
      this._stunRing.rotation.z += worldDelta * 4.5;
      if (this._stateTimer <= 0) {
        this.state = STATE_TACTICAL_MOVE;
        this._throwCooldown = 0.8;
        this._stunRing.visible = false;
        this._bodyPivot.rotation.x = 0;
        this._bodyPivot.position.set(0, 0, 0);
      }
      return;
    }

    const canWalk = !this.isBodyguard && this.basePos.y < 0.5;
    const playerYaw = Math.atan2(dx, dz);
    const hasLOS = this._hasLineOfSight(playerPos, allColliders);

    // 3-State Tactical AI: TACTICAL_MOVE -> PLANT_AND_AIM -> EVADE_RECOVER
    if (this.state === STATE_TACTICAL_MOVE) {
      this._hideTelegraph();
      if (canWalk) {
        this._moveTactical(worldDelta, playerPos, ai, allColliders, false);
        if (this._isMoving) {
          this._stridePhase += worldDelta * (stageLevel >= 2 ? 12.0 : 9.0);
          // Face travel direction while running/weaving!
          this._faceAngle(Math.atan2(this._moveDirX, this._moveDirZ), 8.5, worldDelta);
        } else {
          this._faceAngle(playerYaw, 9.0, worldDelta);
        }
      } else {
        this._isMoving = false;
        this._faceAngle(playerYaw, 9.0, worldDelta);
      }

      // Transition to PLANT_AND_AIM when cooldown ready, throwing allowed, & clear shot exists!
      if (allowThrow && this._throwCooldown <= 0 && dist <= THUG.THROW_RANGE && dist >= 10 && hasLOS) {
        this.state = STATE_PLANT_AND_AIM;
        this._stateTimer = ai.telegraph;
        this._isMoving = false; // Firmly plant feet!
        this._pickNextThrow(ai);
      }
    } else if (this.state === STATE_PLANT_AND_AIM) {
      // STOP moving completely — plant feet & track player cleanly!
      this._isMoving = false;
      this._faceAngle(playerYaw, 14.0, worldDelta);
      this._flashMat.opacity = Math.sin(this._stepTime * 38) > 0 ? 0.78 : 0.25;

      // If player rushes within 10u OR ducks behind cover mid-aim, abort cleanly & reposition!
      if ((dist < 10 && canWalk) || (!hasLOS && this._stateTimer > 0.08)) {
        this._hideTelegraph();
        this.state = dist < 10 && canWalk ? STATE_EVADE_RECOVER : STATE_TACTICAL_MOVE;
        this._stateTimer = dist < 10 && canWalk ? 1.2 + Math.random() * 0.6 : 0;
        this._throwCooldown = 0.25;
      } else {
        this._stateTimer -= worldDelta;
        if (this._stateTimer <= 0) {
          this._fireBallisticPredictive(playerPos, playerVel, projectiles, ai);
          this._hideTelegraph();
          this._throwWhipTimer = 0.34;
          this.state = STATE_EVADE_RECOVER;
          this._stateTimer = 1.2 + Math.random() * 1.0; // 1.2s-2.2s post-throw reposition!
          this._throwCooldown = ai.cooldownMin + Math.random() * (ai.cooldownMax - ai.cooldownMin);
          this._strafeDir = Math.random() < 0.5 ? -1 : 1;
          this._pauseTimer = 0;
        }
      }
    } else if (this.state === STATE_EVADE_RECOVER) {
      this._hideTelegraph();
      this._stateTimer -= worldDelta;
      if (canWalk && this._throwWhipTimer <= 0.14) {
        this._moveTactical(worldDelta, playerPos, ai, allColliders, true);
        if (this._isMoving) {
          this._stridePhase += worldDelta * (stageLevel >= 2 ? 12.0 : 9.0);
          this._faceAngle(Math.atan2(this._moveDirX, this._moveDirZ), 9.0, worldDelta);
        } else {
          this._faceAngle(playerYaw, 9.0, worldDelta);
        }
      } else {
        this._isMoving = false;
        this._faceAngle(playerYaw, 10.0, worldDelta);
      }

      if (this._stateTimer <= 0) {
        this.state = STATE_TACTICAL_MOVE;
      }
    }

    // Crisp low-frame Megabonk stepped animations (~9 FPS) synced to AI state!
    const STEP = 1 / 9;
    this._animAccum += worldDelta;
    if (this._animAccum >= STEP) {
      this._animAccum %= STEP;

      if (this.state === STATE_PLANT_AND_AIM) {
        // Wide athletic planted stance (ZERO foot-sliding!), torso twisted back, arm cocked high!
        this._torsoPivot.rotation.set(-0.26, -0.56, 0);
        this._headPivot.rotation.y = 0.5;
        this._rightArmPivot.rotation.x = -2.92;
        this._leftArmPivot.rotation.x = -0.52;
        this._leftLegPivot.rotation.set(0.28, 0, -0.14);
        this._rightLegPivot.rotation.set(-0.28, 0, 0.14);
        this._bodyPivot.position.y = -0.02;
      } else if (this._throwWhipTimer > 0) {
        // Sharp forward arm-snap release follow-through
        this._torsoPivot.rotation.set(0.36, 0.5, 0);
        this._headPivot.rotation.y = -0.4;
        this._rightArmPivot.rotation.x = -0.55;
        this._leftArmPivot.rotation.x = 0.72;
        this._leftLegPivot.rotation.set(-0.34, 0, -0.1);
        this._rightLegPivot.rotation.set(0.34, 0, 0.1);
        this._bodyPivot.position.y = -0.04;
      } else if (this._isMoving) {
        // Bold pumping leg-and-arm running stride!
        const frame = Math.floor(this._stridePhase / (Math.PI * 0.5)) % 4;
        const s = frame === 0 ? 1 : frame === 2 ? -1 : 0;
        const bob = s === 0 ? 0.14 : 0.0;
        this._torsoPivot.rotation.set(0.16, s * 0.16, 0);
        this._headPivot.rotation.y = -s * 0.12;
        this._leftLegPivot.rotation.set(s * 0.82, 0, 0);
        this._rightLegPivot.rotation.set(-s * 0.82, 0, 0);
        this._leftArmPivot.rotation.x = -s * 0.76;
        this._rightArmPivot.rotation.x = s * 0.76;
        this._bodyPivot.position.y = bob;
      } else {
        // Bouncy combat idle
        const up = Math.floor(this._stepTime * 3.5) % 2 === 0;
        this._torsoPivot.rotation.set(up ? 0.04 : 0, 0, 0);
        this._headPivot.rotation.y = 0;
        this._leftLegPivot.rotation.set(0, 0, 0);
        this._rightLegPivot.rotation.set(0, 0, 0);
        this._leftArmPivot.rotation.x = up ? 0.2 : -0.08;
        this._rightArmPivot.rotation.x = up ? -0.24 : 0.08;
        this._bodyPivot.position.y = up ? 0.08 : 0.0;
      }
    }
  }

  /** Long-range ballistic arc prediction: horizontal lead + exact vertical gravity compensation! */
  _fireBallisticPredictive(playerPos, playerVel, projectiles, ai) {
    const origin = new THREE.Vector3(this.root.position.x, this.root.position.y + 2.3, this.root.position.z);
    const approxDist = origin.distanceTo(playerPos);
    const flightTime = Math.max(0.24, Math.min(2.6, approxDist / ai.throwSpeed));

    const leadX1 = playerPos.x + (playerVel?.x ?? 0) * flightTime * ai.leadFactor;
    const leadZ1 = playerPos.z + (playerVel?.z ?? 0) * flightTime * ai.leadFactor;
    const refinedDist = Math.hypot(leadX1 - origin.x, leadZ1 - origin.z);
    const t = Math.max(0.24, Math.min(2.6, refinedDist / ai.throwSpeed));

    const leadX = playerPos.x + (playerVel?.x ?? 0) * t * ai.leadFactor;
    const leadZ = playerPos.z + (playerVel?.z ?? 0) * t * ai.leadFactor;
    const leadY = Math.max(1.0, playerPos.y - 0.12 + (playerVel?.y ?? 0) * t * ai.leadFactor * 0.4);

    const vx = (leadX - origin.x) / t;
    const vz = (leadZ - origin.z) / t;
    const vy = (leadY - origin.y + 0.5 * PROJECTILES.NPC_GRAVITY * t * t) / t;
    const vel = new THREE.Vector3(vx, vy, vz);

    if (this._nextThrowType === 'bomb') projectiles.spawnSoapBomb(origin, vel);
    else if (this._nextThrowType === 'chili_hard') projectiles.spawnHardTomato(origin, vel, true);
    else projectiles.spawnHardTomato(origin, vel, false);
  }

  reset() {
    this.root.visible = true;
    this.root.position.copy(this.basePos);
    this.root.rotation.set(0, 0, 0);
    this._bodyPivot.rotation.set(0, 0, 0);
    this._bodyPivot.position.set(0, 0, 0);
    this._torsoPivot.rotation.set(0, 0, 0);
    this._headPivot.rotation.set(0, 0, 0);
    this._leftArmPivot.rotation.set(0, 0, 0);
    this._rightArmPivot.rotation.set(0, 0, 0);
    this._leftLegPivot.rotation.set(0, 0, 0);
    this._rightLegPivot.rotation.set(0, 0, 0);
    this._hideTelegraph();
    this._stunRing.visible = false;
    this.state = STATE_TACTICAL_MOVE;
    this._stateTimer = 0;
    this._throwCooldown = 0.6 + (this.index % 4) * 0.45;
    this._pauseTimer = 0;
    this._throwWhipTimer = 0;
  }

  dispose() {
    this.scene.remove(this.root);
  }
}
