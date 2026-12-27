import * as THREE from 'three';
import { ARENA, PLAYER } from '../config/constants.js';

function angleDelta(current, previous) {
  let diff = current - previous;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * High-Speed Arcade FPS Controller (Phase 3 Final):
 * - Preserves anatomically correct, relaxed Far Cry-style Megabonk right hand
 *   (thumb on inner-left -X, 11 FPS stepped frame animations, chunky 16x16 textures).
 * - +25% base speed, +35% jump & gravity, Double Jump (SPACE x2), Auto-Vault,
 *   0.36s Slide & Slide-Jump (SHIFT -> SPACE, FOV 92), Air Slam Dunk (vy=-34).
 * - Strict Hard-Tomato-Only Eating (Q) -> Goku-aura TOMA-RUSH!! / CHILI RUSH!!.
 * - Held tomato visual switches unmistakably between Soft / Chili / Hard / Chili-Hard!
 */
export class Player {
  constructor(input, arena, turf = null, textures = null) {
    this.input = input;
    this.arena = arena;
    this.turf = turf;
    this.textures = textures;
    this.cameraObject = input.getObject();

    this.velocity = new THREE.Vector3();
    this.onGround = true;
    this._coyoteTimer = 0;
    this._jumpBufferTimer = 0;
    this._jumpsRemaining = 2; // Double Jump!
    this._heightAboveGround = 0;

    // Health, combat & Rush state
    this.hp = PLAYER.MAX_HP;
    this.maxHp = PLAYER.MAX_HP;
    this.isDead = false;
    this.damageFlash = 0;
    this._shakeAmount = 0;
    this._catchSurgeTimer = 0;

    this.rushTimer = 0;
    this.isChiliRush = false;
    this._rushDripTimer = 0;

    // Turf-surfing, Crouch-Slide, Slide-Jump & Air Slam Dunk
    this.currentSurface = 'clean';
    this.isSurfing = false;
    this.isDashing = false;
    this.isSlamming = false;
    this.horizSpeed = 0;
    this._sprintBobPhase = 0;
    this._slideJumpBoostTimer = 0;
    this._slideWasOnRed = false;
    this._timeSinceLand = 99;
    this._dashTimer = 0;
    this._dashCooldown = 0;
    this._dashDir = new THREE.Vector3();
    this._dashPeakSpeed = PLAYER.DASH_SPEED;
    this._slideRollSign = 1;
    this._slideEyeOffset = 0;
    this._surfDropletTimer = 0;

    // Held tomato state: 'none' | 'soft' | 'chili_soft' | 'hard' | 'chili_hard'
    this.heldKind = 'none';
    this._whiffTimer = 0;
    this._eatRefuseFlash = 0;

    // Stepped 11 FPS Megabonk viewmodel state
    this._bobPhase = 0;
    this._idleTime = 0;
    this._animTickAccum = 0;
    this._throwFrame = -1;
    this._grabFrame = -1;
    this._catchFrame = -1;
    this._eatFrame = -1;
    this._whiffFrame = -1;
    this._throwFovPunch = 0;
    this._throwCameraKick = 0;
    this._throwRecoilTimer = 0;
    this._throwRecoilStrength = 1.0;
    this._throwRecoilRollSign = 1;

    // Mouse-look inertia sway
    this._prevYaw = 0;
    this._prevPitch = 0;
    this._swayX = 0;
    this._swayY = 0;
    this._swayVelX = 0;
    this._swayVelY = 0;
    this._hasPrevAngles = false;

    this._currentFov = PLAYER.FOV;
    this._currentRoll = 0;
    this._cameraDip = 0;
    this._cameraDipVel = 0;

    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._wishDir = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);

    // First-person hand nodes
    this._handGroup = null;
    this._wristPivot = null;
    this._fingerNodes = [];
    this._thumbNode = null;
    this._heldSoft = null;
    this._heldHard = null;
    this._heldChiliSoft = null;
    this._heldChiliHard = null;
    this._rushAuraMat = null;
    this._handBasePos = new THREE.Vector3(0.45, -0.25, -0.52);
    this._buildFirstPersonHand();

    this.reset();
  }

  get hasTomato() {
    return this.heldKind !== 'none';
  }

  get isRushing() {
    return this.rushTimer > 0;
  }

  isHoldingHardTomato() {
    return this.heldKind === 'hard' || this.heldKind === 'chili_hard';
  }

  _buildFirstPersonHand() {
    if (!this.textures) return;

    const handRoot = new THREE.Group();
    handRoot.name = 'FarCryMegabonkRightHand';
    handRoot.position.copy(this._handBasePos);

    const skinMat = new THREE.MeshStandardMaterial({ map: this.textures.handSkin, flatShading: true, roughness: 0.78 });
    const sleeveMat = new THREE.MeshStandardMaterial({ map: this.textures.sleeveWhite, flatShading: true, roughness: 0.88 });
    const bandMat = new THREE.MeshStandardMaterial({ map: this.textures.wristbandRed, flatShading: true, roughness: 0.72 });
    const softMat = new THREE.MeshStandardMaterial({ map: this.textures.tomatoSkin, color: 0xff3329, flatShading: true, roughness: 0.78 });
    const hardMat = new THREE.MeshStandardMaterial({ map: this.textures.hardTomatoSkin, color: 0x5c0014, emissive: 0x3b000d, emissiveIntensity: 0.75, flatShading: true, roughness: 0.2, metalness: 0.35 });
    const chiliMat = new THREE.MeshStandardMaterial({ map: this.textures.chiliTomatoSkin, color: 0xff6a00, emissive: 0xffa800, emissiveIntensity: 1.15, flatShading: true, roughness: 0.25 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x45c435, flatShading: true });

    // Glowing Kaio-Ken hand aura shell during TOMA-RUSH!!
    this._rushAuraMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.0, side: THREE.BackSide });

    const arm = new THREE.Group();
    arm.position.set(0.01, -0.02, -0.01);
    arm.rotation.set(0.28, 0.42, 0.12);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.088, 0.2, 6), sleeveMat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, -0.01, 0.215);
    arm.add(sleeve);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.078, 0.056, 6), sleeveMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.008, 0.115);
    arm.add(cuff);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.062, 0.165, 6), skinMat);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, -0.004, 0.036);
    arm.add(forearm);

    const forearmAura = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.078, 0.18, 6), this._rushAuraMat);
    forearmAura.rotation.x = Math.PI / 2;
    forearmAura.position.set(0, -0.004, 0.036);
    arm.add(forearmAura);

    const wristband = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.046, 6), bandMat);
    wristband.rotation.x = Math.PI / 2;
    wristband.position.set(0, -0.003, -0.012);
    arm.add(wristband);

    const wristPivot = new THREE.Group();
    wristPivot.position.set(0, 0, -0.032);
    arm.add(wristPivot);
    this._wristPivot = wristPivot;

    const palmGeo = new THREE.CylinderGeometry(0.062, 0.05, 0.115, 6);
    palmGeo.rotateX(Math.PI / 2);
    palmGeo.scale(1.02, 0.44, 1.0);
    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.position.set(0, 0, -0.055);
    wristPivot.add(palm);

    const palmAura = new THREE.Mesh(palmGeo, this._rushAuraMat);
    palmAura.scale.set(1.2, 1.45, 1.16);
    palmAura.position.set(0, 0, -0.055);
    wristPivot.add(palmAura);

    // Thumb on INNER-LEFT (-X) side facing screen center
    const thumbBase = new THREE.Group();
    thumbBase.position.set(-0.052, -0.008, -0.042);
    thumbBase.rotation.set(-0.24, 0.56, 0.36);
    const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.046, 6), skinMat);
    t1.rotation.x = Math.PI / 2;
    t1.position.set(0, 0, -0.02);
    thumbBase.add(t1);
    const thumbTipPivot = new THREE.Group();
    thumbTipPivot.position.set(0, 0, -0.042);
    thumbTipPivot.rotation.set(-0.34, 0.16, 0);
    const t2 = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.036, 6), skinMat);
    t2.rotation.x = Math.PI / 2;
    t2.position.set(0, 0, -0.016);
    thumbTipPivot.add(t2);
    thumbBase.add(thumbTipPivot);
    wristPivot.add(thumbBase);

    this._thumbNode = {
      base: thumbBase, tip: thumbTipPivot,
      restBaseX: -0.24, restBaseY: 0.56, restTipX: -0.34,
      holdBaseX: -0.32, holdBaseY: 0.72, holdTipX: -0.45,
    };

    const fingerSpecs = [
      { x: -0.036, z: -0.106, splayY: 0.08, l1: 0.042, l2: 0.034, r: 0.013, restX1: -0.26, restX2: -0.34, holdX1: -0.42, holdX2: -0.62 },
      { x: -0.011, z: -0.112, splayY: 0.01, l1: 0.047, l2: 0.037, r: 0.0135, restX1: -0.38, restX2: -0.48, holdX1: -0.48, holdX2: -0.68 },
      { x: 0.015, z: -0.108, splayY: -0.05, l1: 0.044, l2: 0.034, r: 0.0125, restX1: -0.52, restX2: -0.6, holdX1: -0.55, holdX2: -0.74 },
      { x: 0.04, z: -0.098, splayY: -0.12, l1: 0.034, l2: 0.028, r: 0.011, restX1: -0.66, restX2: -0.72, holdX1: -0.64, holdX2: -0.8 },
    ];
    for (const spec of fingerSpecs) {
      const knuckle = new THREE.Group();
      knuckle.position.set(spec.x, 0.002, spec.z);
      knuckle.rotation.set(spec.restX1, spec.splayY, 0);
      const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(spec.r * 0.88, spec.r, spec.l1, 6), skinMat);
      seg1.rotation.x = Math.PI / 2;
      seg1.position.set(0, 0, -spec.l1 * 0.46);
      knuckle.add(seg1);
      const tipPivot = new THREE.Group();
      tipPivot.position.set(0, 0, -spec.l1 * 0.92);
      tipPivot.rotation.set(spec.restX2, 0, 0);
      const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(spec.r * 0.68, spec.r * 0.88, spec.l2, 6), skinMat);
      seg2.rotation.x = Math.PI / 2;
      seg2.position.set(0, 0, -spec.l2 * 0.46);
      tipPivot.add(seg2);
      knuckle.add(tipPivot);
      wristPivot.add(knuckle);
      this._fingerNodes.push({ knuckle, tipPivot, spec });
    }

    // 4 unmistakable held tomato meshes inside palm
    const heldPos = new THREE.Vector3(-0.006, -0.056, -0.092);

    this._heldSoft = new THREE.Group();
    this._heldSoft.position.copy(heldPos);
    const sMesh = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 6), softMat);
    sMesh.scale.set(1.14, 0.78, 1.14);
    this._heldSoft.add(sMesh);
    const sStem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.03), stemMat);
    sStem.position.y = 0.072;
    this._heldSoft.add(sStem);
    this._heldSoft.visible = false;
    wristPivot.add(this._heldSoft);

    this._heldChiliSoft = new THREE.Group();
    this._heldChiliSoft.position.copy(heldPos);
    const csMesh = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 6), chiliMat);
    csMesh.rotation.x = Math.PI / 2 - 0.3;
    this._heldChiliSoft.add(csMesh);
    this._heldChiliSoft.visible = false;
    wristPivot.add(this._heldChiliSoft);

    this._heldHard = new THREE.Group();
    this._heldHard.position.copy(heldPos);
    this._heldHard.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.112, 0), hardMat));
    const hGlow = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.015, 5, 10), new THREE.MeshBasicMaterial({ color: 0xffe033, wireframe: true }));
    this._heldHard.add(hGlow);
    this._heldHard.visible = false;
    wristPivot.add(this._heldHard);

    this._heldChiliHard = new THREE.Group();
    this._heldChiliHard.position.copy(heldPos);
    const chCone = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.24, 6), chiliMat);
    chCone.rotation.x = Math.PI / 2 - 0.3;
    this._heldChiliHard.add(chCone);
    const chGlow = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.015, 5, 10), new THREE.MeshBasicMaterial({ color: 0xffe600, wireframe: true }));
    this._heldChiliHard.add(chGlow);
    this._heldChiliHard.visible = false;
    wristPivot.add(this._heldChiliHard);

    handRoot.add(arm);
    this._handGroup = handRoot;
    this.cameraObject.add(handRoot);
  }

  _syncHeldVisual() {
    if (this._heldSoft) this._heldSoft.visible = this.heldKind === 'soft';
    if (this._heldChiliSoft) this._heldChiliSoft.visible = this.heldKind === 'chili_soft';
    if (this._heldHard) this._heldHard.visible = this.heldKind === 'hard';
    if (this._heldChiliHard) this._heldChiliHard.visible = this.heldKind === 'chili_hard';
  }

  getActiveHeldMesh() {
    if (this.heldKind === 'soft') return this._heldSoft;
    if (this.heldKind === 'chili_soft') return this._heldChiliSoft;
    if (this.heldKind === 'hard') return this._heldHard;
    if (this.heldKind === 'chili_hard') return this._heldChiliHard;
    return null;
  }

  grabTomato(kind = 'soft') {
    this.heldKind = kind;
    this._syncHeldVisual();
    this._grabFrame = 0;
    this._catchFrame = -1;
    this._throwFrame = -1;
    this._eatFrame = -1;
    this._animTickAccum = 1;
  }

  catchHardTomato(isChili = false) {
    this.heldKind = isChili ? 'chili_hard' : 'hard';
    this._syncHeldVisual();
    this._catchFrame = 0;
    this._grabFrame = -1;
    this._throwFrame = -1;
    this._eatFrame = -1;
    this._animTickAccum = 1;
    this._dashCooldown = 0; // Reset SHIFT slide cooldown!
    this._catchSurgeTimer = PLAYER.CATCH_SURGE_DURATION;
    this._throwFovPunch = 2.8;
    return !this.onGround; // Returns true if CRIT CATCH (airborne)!
  }

  /** Strict Hard-Tomato-Only Eating (Q). Returns 'ok' | 'chili' | 'not_hard' | 'empty'. */
  eatHeldTomato() {
    if (this.heldKind === 'none') return 'empty';
    if (this.heldKind === 'soft' || this.heldKind === 'chili_soft') {
      this._eatRefuseFlash = 0.7;
      this._shakeAmount = Math.max(this._shakeAmount, 0.08);
      return 'not_hard';
    }

    const isChili = this.heldKind === 'chili_hard';
    this.heldKind = 'none';
    this._syncHeldVisual();
    this._eatFrame = 0;
    this._animTickAccum = 1;

    this.isChiliRush = isChili;
    this.rushTimer = isChili ? PLAYER.CHILI_RUSH_DURATION : PLAYER.RUSH_DURATION;
    this.hp = Math.min(this.maxHp, this.hp + (isChili ? PLAYER.CHILI_RUSH_HEAL : PLAYER.RUSH_HEAL));
    this._dashCooldown = 0;
    this._throwFovPunch = 4.5;
    this._shakeAmount = Math.max(this._shakeAmount, 0.24);
    return isChili ? 'chili' : 'ok';
  }

  triggerWhiff() {
    if (this._whiffTimer > 0) return false;
    this._whiffTimer = PLAYER.WHIFF_COOLDOWN;
    this._whiffFrame = 0;
    this._animTickAccum = 1;
    return true;
  }

  canWhiff() {
    return this._whiffTimer <= 0;
  }

  consumeHeldTomato() {
    if (this.heldKind === 'none') return null;
    const kind = this.heldKind;
    this.heldKind = 'none';
    this._syncHeldVisual();
    this._throwFrame = 0;
    this._grabFrame = -1;
    this._catchFrame = -1;
    this._animTickAccum = 1;

    // Punchy throw camera recoil/shake scaled stronger for Hard & Chili tomatoes!
    const isChili = kind === 'chili_soft' || kind === 'chili_hard';
    const isHard = kind === 'hard';
    const mul = isChili ? 1.65 : isHard ? 1.35 : 1.0;
    this._throwFovPunch = PLAYER.THROW_FOV_PUNCH * mul;
    this._throwCameraKick = 0.09 * mul;
    this._throwRecoilTimer = 0.14;
    this._throwRecoilStrength = mul;
    this._throwRecoilRollSign = Math.random() < 0.5 ? -1 : 1;
    this._shakeAmount = Math.max(this._shakeAmount, 0.14 * mul);
    return kind;
  }

  addShake(amount) {
    this._shakeAmount = Math.max(this._shakeAmount, amount);
  }

  takeDamage(amount, ignoreSlide = false) {
    if (this.isDead || (!ignoreSlide && this.isDashing)) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.damageFlash = 1.0;
    this._shakeAmount = Math.max(this._shakeAmount, 0.22);
    if (this.hp <= 0) this.isDead = true;
    return true;
  }

  getThrowParams() {
    const dir = new THREE.Vector3();
    this.cameraObject.getWorldDirection(dir).normalize();
    const right = new THREE.Vector3().crossVectors(dir, this._up).normalize();
    const origin = this.cameraObject.position.clone().addScaledVector(dir, 0.72).addScaledVector(right, 0.28);
    origin.y -= 0.14;
    const velocity = dir.multiplyScalar(PLAYER.THROW_SPEED);
    velocity.y += PLAYER.THROW_UP_BOOST;
    return { origin, velocity };
  }

  reset() {
    this.cameraObject.position.set(PLAYER.SPAWN.x, PLAYER.SPAWN.y, PLAYER.SPAWN.z);
    this.cameraObject.lookAt(PLAYER.LOOK_TARGET.x, PLAYER.LOOK_TARGET.y, PLAYER.LOOK_TARGET.z);
    this.cameraObject.rotation.z = 0;
    this.cameraObject.fov = PLAYER.FOV;
    this.cameraObject.updateProjectionMatrix();

    this.velocity.set(0, 0, 0);
    this.onGround = true;
    this._jumpsRemaining = 2;
    this._coyoteTimer = PLAYER.COYOTE_TIME;
    this._jumpBufferTimer = 0;
    this._heightAboveGround = 0;

    this.hp = PLAYER.MAX_HP;
    this.isDead = false;
    this.damageFlash = 0;
    this._shakeAmount = 0;
    this._catchSurgeTimer = 0;
    this.rushTimer = 0;
    this.isChiliRush = false;

    this.currentSurface = 'clean';
    this.isSurfing = false;
    this.isDashing = false;
    this.isSlamming = false;
    this.horizSpeed = 0;
    this._sprintBobPhase = 0;
    this._slideJumpBoostTimer = 0;
    this._slideWasOnRed = false;
    this._timeSinceLand = 99;
    this._dashTimer = 0;
    this._dashCooldown = 0;
    this._slideEyeOffset = 0;

    this.heldKind = 'none';
    this._syncHeldVisual();
    this._whiffTimer = 0;
    this._eatRefuseFlash = 0;
    this._throwFrame = -1;
    this._grabFrame = -1;
    this._catchFrame = -1;
    this._eatFrame = -1;
    this._whiffFrame = -1;
    this._throwFovPunch = 0;
    this._throwCameraKick = 0;
    this._throwRecoilTimer = 0;
    this._throwRecoilStrength = 1.0;
    this._throwRecoilRollSign = 1;

    this._hasPrevAngles = false;
    this._swayX = 0;
    this._swayY = 0;
    this._swayVelX = 0;
    this._swayVelY = 0;
    this._currentFov = PLAYER.FOV;
    this._currentRoll = 0;
    this._cameraDip = 0;
    this._cameraDipVel = 0;
  }

  /** Lightweight reposition for seamless Stage 1 -> Stage 2 carryover (keeps HP, Rush, & held state!). */
  repositionForStage2() {
    this.cameraObject.position.set(PLAYER.SPAWN.x, PLAYER.SPAWN.y, PLAYER.SPAWN.z);
    this.cameraObject.lookAt(PLAYER.LOOK_TARGET.x, PLAYER.LOOK_TARGET.y, PLAYER.LOOK_TARGET.z);
    this.cameraObject.rotation.z = 0;
    this.velocity.set(0, 0, 0);
    this.onGround = true;
    this._jumpsRemaining = 2;
    this._coyoteTimer = PLAYER.COYOTE_TIME;
    this._jumpBufferTimer = 0;
    this._heightAboveGround = 0;
    this.isDashing = false;
    this.isSlamming = false;
    this._dashTimer = 0;
    this._slideEyeOffset = 0;
    this._cameraDip = 0;
    this._cameraDipVel = 0;
    this._hasPrevAngles = false;
  }

  _overlapsVertical(feetY, col) {
    return feetY < col.maxY - 0.02 && feetY + PLAYER.HEIGHT > col.minY + 0.02;
  }
  _overlapsZ(z, col) {
    return z + PLAYER.HALF_WIDTH > col.minZ && z - PLAYER.HALF_WIDTH < col.maxZ;
  }
  _overlapsX(x, col) {
    return x + PLAYER.HALF_WIDTH > col.minX && x - PLAYER.HALF_WIDTH < col.maxX;
  }

  _triggerCrouchSlide(moveInput, x, feetY, z) {
    this.isDashing = true;
    this._dashTimer = PLAYER.DASH_DURATION;
    this._dashCooldown = this.isRushing ? PLAYER.RUSH_DASH_COOLDOWN : PLAYER.DASH_COOLDOWN;

    if (this._wishDir.lengthSq() > 0.001) this._dashDir.copy(this._wishDir).normalize();
    else this._dashDir.copy(this._forward).normalize();

    this._slideRollSign = moveInput.right !== 0 ? -Math.sign(moveInput.right) : 1;
    const onRed = this.onGround && feetY <= 0.14 && this.currentSurface === 'red';
    this._slideWasOnRed = onRed;
    const rushMul = this.isRushing ? (this.isChiliRush ? PLAYER.CHILI_RUSH_CAP_MULT : PLAYER.RUSH_CAP_MULT) : (onRed ? PLAYER.SLIDE_RED_CAP_MULT : PLAYER.SLIDE_CAP_MULT);
    this._dashPeakSpeed = PLAYER.WALK_SPEED * rushMul;

    if (onRed && this.turf) {
      this.turf.spawnDroplets(x - this._dashDir.x * 0.35, 0.16, z - this._dashDir.z * 0.35, 10, 5.8, 'red');
    }
  }

  _updateFirstPersonHand(delta, horizSpeed) {
    if (!this._handGroup) return;

    const yaw = this.cameraObject.rotation.y;
    const pitch = this.cameraObject.rotation.x;
    if (!this._hasPrevAngles) { this._prevYaw = yaw; this._prevPitch = pitch; this._hasPrevAngles = true; }
    const dYaw = THREE.MathUtils.clamp(angleDelta(yaw, this._prevYaw), -0.25, 0.25);
    const dPitch = THREE.MathUtils.clamp(pitch - this._prevPitch, -0.25, 0.25);
    this._prevYaw = yaw;
    this._prevPitch = pitch;

    this._swayVelX += -dYaw * 0.45;
    this._swayVelY += -dPitch * 0.36;
    this._swayVelX += (-this._swayX * 110 - this._swayVelX * 16) * delta;
    this._swayVelY += (-this._swayY * 110 - this._swayVelY * 16) * delta;
    this._swayX = THREE.MathUtils.clamp(this._swayX + this._swayVelX * delta, -0.065, 0.065);
    this._swayY = THREE.MathUtils.clamp(this._swayY + this._swayVelY * delta, -0.05, 0.05);

    this._idleTime += delta;
    const moveRatio = this.onGround ? Math.min(1.25, horizSpeed / PLAYER.WALK_SPEED) : 0.1;
    this._bobPhase += delta * (1.8 + moveRatio * 8.4);

    // Stepped 11 FPS Megabonk frame-by-frame animation
    const STEP_INTERVAL = 1 / 11;
    this._animTickAccum += delta;
    if (this._animTickAccum < STEP_INTERVAL) return;
    this._animTickAccum %= STEP_INTERVAL;

    if (this._rushAuraMat) {
      if (this.isRushing) {
        this._rushAuraMat.color.setHex(this.isChiliRush ? 0xffae22 : 0xff2222);
        this._rushAuraMat.opacity = Math.sin(this._idleTime * 28) > 0 ? 0.55 : 0.3;
      } else {
        this._rushAuraMat.opacity = 0;
      }
    }

    const bobX = Math.round(Math.sin(this._bobPhase * 0.5) * (0.005 + moveRatio * 0.024) * 100) / 100;
    const bobY = Math.round(Math.sin(this._bobPhase) * (0.005 + moveRatio * 0.018) * 100) / 100;
    const breathY = Math.round(Math.sin(this._idleTime * 2.1) * 0.008 * 100) / 100;

    const slideTuckY = this.isDashing || this.isSlamming ? -0.075 : 0;
    const slideTuckZ = this.isDashing ? 0.045 : 0;
    const slideTiltZ = this.isDashing ? 0.18 : 0;

    let animOffX = 0, animOffY = 0, animOffZ = 0, animRotX = 0, animRotZ = 0, openWide = false, splayWide = false;
    const heldMesh = this.getActiveHeldMesh();

    if (this._eatFrame >= 0) {
      // 3-frame stepped Goku hand-to-mouth crunch/chomp!
      if (this._eatFrame === 0) { animOffX = -0.22; animOffY = 0.2; animOffZ = 0.18; animRotX = 0.4; }
      else if (this._eatFrame === 1) { animOffX = -0.3; animOffY = 0.28; animOffZ = 0.26; animRotX = 0.65; }
      else { animOffX = -0.14; animOffY = 0.08; animOffZ = 0.06; animRotX = 0.15; }
      this._eatFrame++;
      if (this._eatFrame > 2) this._eatFrame = -1;
    } else if (this._throwFrame >= 0) {
      // Expressive 5-frame stepped Megabonk power whip!
      if (this._throwFrame === 0) {
        // Frame 1: Deep wrist/forearm cock-back wind-up
        animOffX = 0.08; animOffY = 0.12; animOffZ = 0.2; animRotX = 0.72; animRotZ = 0.16;
      } else if (this._throwFrame === 1) {
        // Frame 2: Explosive forward whip-snap lunge toward crosshair
        animOffX = -0.1; animOffY = -0.01; animOffZ = -0.32; animRotX = -0.96; animRotZ = -0.28; openWide = true;
      } else if (this._throwFrame === 2) {
        // Frame 3: Wide open-hand splayed release follow-through
        animOffX = -0.08; animOffY = -0.09; animOffZ = -0.24; animRotX = -0.74; animRotZ = -0.2; openWide = true; splayWide = true;
      } else if (this._throwFrame === 3) {
        // Frame 4: Crisp snap recoil downward
        animOffX = -0.02; animOffY = -0.11; animOffZ = -0.09; animRotX = -0.38; animRotZ = -0.08;
      } else {
        // Frame 5: Settle back into relaxed Far Cry resting pose
        animOffY = -0.02; animRotX = -0.1;
      }
      this._throwFrame++;
      if (this._throwFrame > 4) this._throwFrame = -1;
    } else if (this._catchFrame >= 0) {
      if (this._catchFrame === 0) { animOffZ = -0.22; animOffY = 0.05; animOffX = -0.05; animRotX = -0.22; openWide = true; if (heldMesh) heldMesh.scale.setScalar(0.9); }
      else if (this._catchFrame === 1) { animOffZ = 0.02; animOffY = -0.06; animRotX = 0.16; if (heldMesh) heldMesh.scale.set(1.42, 0.58, 1.42); }
      else { animOffY = 0.01; if (heldMesh) heldMesh.scale.setScalar(1.0); }
      this._catchFrame++;
      if (this._catchFrame > 2) this._catchFrame = -1;
    } else if (this._grabFrame >= 0) {
      if (this._grabFrame === 0) { animOffZ = -0.14; animOffY = -0.08; animRotX = -0.28; if (heldMesh) heldMesh.scale.setScalar(0.86); }
      else if (this._grabFrame === 1) { animOffZ = -0.04; animOffY = -0.11; animRotX = -0.12; if (heldMesh) heldMesh.scale.set(1.24, 0.74, 1.24); }
      else { animOffY = -0.02; if (heldMesh) heldMesh.scale.setScalar(1.0); }
      this._grabFrame++;
      if (this._grabFrame > 2) this._grabFrame = -1;
    } else if (this._whiffFrame >= 0) {
      if (this._whiffFrame === 0) { animOffZ = -0.12; animOffY = -0.04; animRotX = -0.3; openWide = true; }
      else if (this._whiffFrame === 1) { animOffZ = -0.06; animOffY = -0.14; animRotX = -0.5; }
      else { animOffY = -0.05; animRotX = -0.2; }
      this._whiffFrame++;
      if (this._whiffFrame > 2) this._whiffFrame = -1;
    } else if (heldMesh) {
      heldMesh.scale.setScalar(1.0);
    }

    this._handGroup.position.set(
      this._handBasePos.x + bobX + this._swayX + animOffX,
      this._handBasePos.y + bobY + breathY + slideTuckY + this._swayY + animOffY,
      this._handBasePos.z + slideTuckZ + animOffZ
    );
    this._handGroup.rotation.set(
      animRotX + this._swayY * 1.1,
      this._swayX * 1.4,
      -this._currentRoll * 0.55 + animRotZ + slideTiltZ
    );

    if (this._wristPivot) {
      this._wristPivot.rotation.z = this.hasTomato ? 0.18 : 0.0;
      this._wristPivot.rotation.x = this.hasTomato ? 0.24 : 0.0;
    }
    for (let i = 0; i < this._fingerNodes.length; i++) {
      const { knuckle, tipPivot, spec } = this._fingerNodes[i];
      knuckle.rotation.x = openWide ? (splayWide ? 0.22 : 0.08) : (this.hasTomato ? spec.holdX1 : spec.restX1);
      knuckle.rotation.y = splayWide ? spec.splayY * 2.4 + (i - 1.5) * -0.11 : spec.splayY;
      tipPivot.rotation.x = openWide ? (splayWide ? 0.1 : 0.04) : (this.hasTomato ? spec.holdX2 : spec.restX2);
    }
    if (this._thumbNode) {
      const t = this._thumbNode;
      t.base.rotation.x = openWide ? (splayWide ? 0.16 : 0.05) : (this.hasTomato ? t.holdBaseX : t.restBaseX);
      t.base.rotation.y = openWide ? (splayWide ? 0.15 : 0.35) : (this.hasTomato ? t.holdBaseY : t.restBaseY);
      t.tip.rotation.x = openWide ? 0.0 : (this.hasTomato ? t.holdTipX : t.restTipX);
    }
  }

  update(rawDelta, inSlowMo = false, hooks = {}) {
    rawDelta = Math.min(rawDelta, 0.05); // Cap dt so lag spikes can never tunnel across walls!
    if (rawDelta <= 0) return;
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - rawDelta * 3.4);
    if (this._eatRefuseFlash > 0) this._eatRefuseFlash = Math.max(0, this._eatRefuseFlash - rawDelta);
    if (this._whiffTimer > 0) this._whiffTimer = Math.max(0, this._whiffTimer - rawDelta);
    if (this._shakeAmount > 0) this._shakeAmount = Math.max(0, this._shakeAmount - rawDelta * 1.4);
    if (this.isDead) return;

    const delta = inSlowMo ? rawDelta * 0.55 : rawDelta;

    if (this.rushTimer > 0 && !hooks.freezeRushTimer) {
      this.rushTimer = Math.max(0, this.rushTimer - rawDelta);
      if (this.rushTimer <= 0) this.isChiliRush = false;
    }

    const colliders = hooks.allColliders ?? this.arena.getColliders();
    const moveInput = this.input.getMoveInput();
    const pos = this.cameraObject.position;
    let x = pos.x;
    let z = pos.z;
    let feetY = pos.y - this._slideEyeOffset - this._cameraDip - PLAYER.EYE_HEIGHT;

    if (this.turf && this.onGround && feetY <= 0.14) {
      this.currentSurface = this.turf.getSurfaceAt(x, z);
    } else {
      this.currentSurface = 'clean';
    }

    // Continuous red paint trail directly underneath feet during TOMA-RUSH!!
    if (this.isRushing && this.onGround && feetY <= 0.25 && this.turf) {
      this._rushDripTimer -= rawDelta;
      if (this._rushDripTimer <= 0) {
        this._rushDripTimer = 0.08;
        this.turf.paintSplat(x, z, 1.5);
      }
    }

    if (this.onGround) {
      this._coyoteTimer = PLAYER.COYOTE_TIME;
      this._jumpsRemaining = 2;
      this._heightAboveGround = 0;
      this._timeSinceLand += rawDelta;
    } else {
      this._coyoteTimer = Math.max(0, this._coyoteTimer - delta);
      this._heightAboveGround = feetY;
    }

    if (this.input.consumeJump()) this._jumpBufferTimer = PLAYER.JUMP_BUFFER;
    else this._jumpBufferTimer = Math.max(0, this._jumpBufferTimer - delta);

    if (this._dashCooldown > 0) this._dashCooldown = Math.max(0, this._dashCooldown - rawDelta);
    if (this._catchSurgeTimer > 0) this._catchSurgeTimer = Math.max(0, this._catchSurgeTimer - rawDelta);
    if (this._slideJumpBoostTimer > 0) this._slideJumpBoostTimer = Math.max(0, this._slideJumpBoostTimer - delta);

    this.cameraObject.getWorldDirection(this._forward);
    this._forward.y = 0;
    if (this._forward.lengthSq() > 0.0001) this._forward.normalize();
    else this._forward.set(0, 0, -1);
    this._right.crossVectors(this._forward, this._up).normalize();

    this._wishDir.set(0, 0, 0).addScaledVector(this._forward, moveInput.forward).addScaledVector(this._right, moveInput.right);

    const onRedStreet = this.onGround && feetY <= 0.14 && this.currentSurface === 'red';

    // Clean 2-action SHIFT controls: Ground + SHIFT = Crouch-Slide | Airborne >= 1.5u + SHIFT = Air Slam Dunk!
    if (this.input.consumeDash()) {
      if (!this.onGround && this._heightAboveGround >= PLAYER.SLAM_MIN_HEIGHT && !this.isSlamming) {
        this.isSlamming = true;
        this.isDashing = false;
        this.velocity.y = PLAYER.SLAM_VELOCITY;
      } else if (!this.isDashing && !this.isSlamming && this._dashCooldown <= 0) {
        this._triggerCrouchSlide(moveInput, x, feetY, z);
        if (hooks.onSlide) hooks.onSlide(onRedStreet);
      }
    }

    let maxSpeed = PLAYER.WALK_SPEED;
    if (this.isRushing) maxSpeed = PLAYER.WALK_SPEED * (this.isChiliRush ? PLAYER.CHILI_RUSH_CAP_MULT : PLAYER.RUSH_CAP_MULT);
    else if (onRedStreet) maxSpeed = PLAYER.WALK_SPEED * PLAYER.SURF_SPEED_MULTIPLIER;
    if (this._catchSurgeTimer > 0) maxSpeed = Math.max(maxSpeed, Math.min(PLAYER.CATCH_SURGE_SPEED, PLAYER.WALK_SPEED * PLAYER.SLIDE_CAP_MULT));

    if (this.isDashing) {
      this._dashTimer = Math.max(0, this._dashTimer - delta);
      const progress = 1 - this._dashTimer / PLAYER.DASH_DURATION;
      const easeOut = Math.pow(1 - progress, 1.65);
      const curSpeed = maxSpeed + (this._dashPeakSpeed - maxSpeed) * easeOut;
      this.velocity.x = this._dashDir.x * curSpeed;
      this.velocity.z = this._dashDir.z * curSpeed;
      if (onRedStreet && this.turf) {
        this._surfDropletTimer -= delta;
        if (this._surfDropletTimer <= 0) {
          this._surfDropletTimer = 0.025;
          this.turf.spawnDroplets(x - this._dashDir.x * 0.36, feetY + 0.1, z - this._dashDir.z * 0.36, 3, 4.8, 'red');
        }
      }
      if (this._dashTimer <= 0) {
        this.isDashing = false;
        this.velocity.x = this._dashDir.x * maxSpeed;
        this.velocity.z = this._dashDir.z * maxSpeed;
      }
    } else {
      const accel = this.onGround ? PLAYER.ACCELERATION : PLAYER.AIR_ACCELERATION;
      if (this._wishDir.lengthSq() > 0.0001) {
        this._wishDir.normalize();
        const blend = 1 - Math.exp((-accel * delta) / Math.max(8, maxSpeed));
        this.velocity.x += (this._wishDir.x * maxSpeed - this.velocity.x) * blend;
        this.velocity.z += (this._wishDir.z * maxSpeed - this.velocity.z) * blend;
      } else if (this.onGround) {
        const damping = Math.exp(-PLAYER.DAMPING * delta);
        this.velocity.x *= damping;
        this.velocity.z *= damping;
      }
    }

    // JUMP / SLIDE-JUMP / DOUBLE JUMP (strictly no velocity stacking!)
    if (this._jumpBufferTimer > 0) {
      if (this._coyoteTimer > 0 || (this.isDashing && this.onGround)) {
        const wasSliding = this.isDashing;
        this.velocity.y = PLAYER.JUMP_VELOCITY;
        this.onGround = false;
        this.isDashing = false;
        this.isSlamming = false;
        this._dashTimer = 0; // Keep full _dashCooldown running (NEVER refund it!)
        this._coyoteTimer = 0;
        this._jumpBufferTimer = 0;
        this._jumpsRemaining = 1;
        if (hooks.onJump) hooks.onJump(false, false);
        if (wasSliding) {
          this._slideJumpBoostTimer = 0.5;
          // Set slide-jump velocity cleanly TO the cap instead of adding onto existing speed!
          const sjCap = PLAYER.WALK_SPEED * (this.isRushing
            ? (this.isChiliRush ? PLAYER.CHILI_RUSH_CAP_MULT : PLAYER.RUSH_CAP_MULT)
            : (this._slideWasOnRed || onRedStreet ? PLAYER.SLIDE_RED_CAP_MULT : PLAYER.SLIDE_CAP_MULT));
          this.velocity.x = this._dashDir.x * sjCap;
          this.velocity.z = this._dashDir.z * sjCap;
        } else if (this._timeSinceLand < PLAYER.BHOP_BLEED_WINDOW && !this.isRushing) {
          // Bunny-hop momentum bleed on repeated rapid jumps within 0.35s of landing!
          const curH = Math.hypot(this.velocity.x, this.velocity.z);
          if (curH > PLAYER.WALK_SPEED) {
            const bled = Math.max(PLAYER.WALK_SPEED, curH * 0.78);
            const scale = bled / curH;
            this.velocity.x *= scale;
            this.velocity.z *= scale;
          }
        }
      } else if (this._jumpsRemaining > 0) {
        // Crisp Double Jump with FOV pop & pixel air-puff!
        this.velocity.y = PLAYER.DOUBLE_JUMP_VELOCITY;
        this.isSlamming = false;
        this._jumpsRemaining--;
        this._jumpBufferTimer = 0;
        this._throwFovPunch = Math.max(this._throwFovPunch, 2.4);
        if (this.turf) this.turf.spawnDroplets(x, feetY + 0.08, z, 6, 4.0, 'wet');
        if (hooks.onJump) hooks.onJump(true, false);
      }
    }

    // HARD PER-STATE HORIZONTAL SPEED CAP every physics frame (exponential stacking impossible!)
    let speedCap = PLAYER.WALK_SPEED; // 1.0x Default Run Cap
    if (this.isRushing) {
      speedCap = PLAYER.WALK_SPEED * (this.isChiliRush ? PLAYER.CHILI_RUSH_CAP_MULT : PLAYER.RUSH_CAP_MULT);
    } else if (this.isDashing || this._slideJumpBoostTimer > 0) {
      speedCap = PLAYER.WALK_SPEED * (this._slideWasOnRed || onRedStreet ? PLAYER.SLIDE_RED_CAP_MULT : PLAYER.SLIDE_CAP_MULT);
    } else if (onRedStreet) {
      speedCap = PLAYER.WALK_SPEED * PLAYER.SURF_SPEED_MULTIPLIER; // 1.35x Red Paint Run Cap
    } else if (this._catchSurgeTimer > 0) {
      speedCap = Math.min(PLAYER.CATCH_SURGE_SPEED, PLAYER.WALK_SPEED * PLAYER.SLIDE_CAP_MULT);
    }

    const rawHoriz = Math.hypot(this.velocity.x, this.velocity.z);
    if (rawHoriz > speedCap) {
      const clampScale = speedCap / rawHoriz;
      this.velocity.x *= clampScale;
      this.velocity.z *= clampScale;
    }

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    this.horizSpeed = horizSpeed;
    this.isSurfing = (onRedStreet || this.isRushing) && horizSpeed > 1.0;

    if (onRedStreet && !this.isDashing && horizSpeed > 1.5 && this.turf) {
      this._surfDropletTimer -= delta;
      if (this._surfDropletTimer <= 0) {
        this._surfDropletTimer = 0.055;
        const inv = 1 / Math.max(0.01, horizSpeed);
        this.turf.spawnDroplets(x - this.velocity.x * inv * 0.36, feetY + 0.1, z - this.velocity.z * inv * 0.36, 2, 3.4, 'red');
      }
    }

    this.velocity.y -= PLAYER.GRAVITY * delta;

    // Sub-stepped horizontal axis-separated AABB resolution (step <= 0.4u)
    // with AUTO-VAULT and ANTI-SQUEEZE inward/upward resolution near building walls!
    const hw = PLAYER.HALF_WIDTH;
    const totalDisp = Math.hypot(this.velocity.x * delta, this.velocity.z * delta);
    const subSteps = Math.max(1, Math.ceil(totalDisp / 0.4));
    const stepDt = delta / subSteps;

    for (let s = 0; s < subSteps; s++) {
      x += this.velocity.x * stepDt;
      for (let i = 0; i < colliders.length; i++) {
        const col = colliders[i];
        if (!col.active || col.type === 'bouncy') continue;
        if (!this._overlapsZ(z, col) || !this._overlapsVertical(feetY, col) || !this._overlapsX(x, col)) continue;
        const stepDelta = col.maxY - feetY;
        if (this.onGround && stepDelta > 0 && stepDelta <= PLAYER.STEP_HEIGHT) {
          feetY = col.maxY;
          continue;
        }
        // AUTO-VAULT onto waist-high crates & cart edges when moving forward!
        if (stepDelta > PLAYER.STEP_HEIGHT && stepDelta <= PLAYER.AUTO_VAULT_HEIGHT && this.velocity.y >= -4) {
          feetY = col.maxY + 0.02;
          this.velocity.y = Math.max(this.velocity.y, 4.2);
          continue;
        }
        // Anti-squeeze: NEVER push player outward past MIN_PLAYABLE_X / MAX_PLAYABLE_X into a building!
        const pushLeft = col.minX - hw;
        const pushRight = col.maxX + hw;
        if (this.velocity.x > 0) {
          if (pushLeft < ARENA.MIN_PLAYABLE_X) {
            if (pushRight <= ARENA.MAX_PLAYABLE_X) x = pushRight;
            else { feetY = col.maxY + 0.02; this.velocity.y = Math.max(this.velocity.y, 3.0); }
          } else {
            x = pushLeft;
          }
        } else if (this.velocity.x < 0) {
          if (pushRight > ARENA.MAX_PLAYABLE_X) {
            if (pushLeft >= ARENA.MIN_PLAYABLE_X) x = pushLeft;
            else { feetY = col.maxY + 0.02; this.velocity.y = Math.max(this.velocity.y, 3.0); }
          } else {
            x = pushRight;
          }
        } else {
          // Static overlap (e.g., bus/prop squeezing laterally): resolve INWARD toward street center (X = 0)!
          x = x < 0 ? Math.min(ARENA.MAX_PLAYABLE_X, pushRight) : Math.max(ARENA.MIN_PLAYABLE_X, pushLeft);
        }
        this.velocity.x = 0;
      }

      z += this.velocity.z * stepDt;
      for (let i = 0; i < colliders.length; i++) {
        const col = colliders[i];
        if (!col.active || col.type === 'bouncy') continue;
        if (!this._overlapsX(x, col) || !this._overlapsVertical(feetY, col) || !this._overlapsZ(z, col)) continue;
        const stepDelta = col.maxY - feetY;
        if (this.onGround && stepDelta > 0 && stepDelta <= PLAYER.STEP_HEIGHT) {
          feetY = col.maxY;
          continue;
        }
        if (stepDelta > PLAYER.STEP_HEIGHT && stepDelta <= PLAYER.AUTO_VAULT_HEIGHT && this.velocity.y >= -4) {
          feetY = col.maxY + 0.02;
          this.velocity.y = Math.max(this.velocity.y, 4.2);
          continue;
        }
        if (this.velocity.z > 0) z = col.minZ - hw;
        else if (this.velocity.z < 0) z = col.maxZ + hw;
        this.velocity.z = 0;
      }

      // Per-substep hard boundary guard against tunneling through townhouse walls
      if (x <= ARENA.MIN_PLAYABLE_X) { x = ARENA.MIN_PLAYABLE_X; if (this.velocity.x < 0) this.velocity.x = 0; }
      else if (x >= ARENA.MAX_PLAYABLE_X) { x = ARENA.MAX_PLAYABLE_X; if (this.velocity.x > 0) this.velocity.x = 0; }
      if (z <= ARENA.MIN_PLAYABLE_Z) { z = ARENA.MIN_PLAYABLE_Z; if (this.velocity.z < 0) this.velocity.z = 0; }
      else if (z >= ARENA.MAX_PLAYABLE_Z) { z = ARENA.MAX_PLAYABLE_Z; if (this.velocity.z > 0) this.velocity.z = 0; }
    }

    const wasOnGround = this.onGround;
    const preLandVelY = this.velocity.y;
    const prevFeetY = feetY;
    feetY += this.velocity.y * delta;
    let landed = false;

    if (feetY <= 0) { feetY = 0; this.velocity.y = 0; landed = true; }

    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (!col.active || !this._overlapsX(x, col) || !this._overlapsZ(z, col)) continue;
      const tol = col.type === 'bouncy' ? 0.6 : 0.4;
      if (this.velocity.y <= 0 && prevFeetY >= col.maxY - tol && feetY <= col.maxY) {
        feetY = col.maxY;
        if (col.type === 'bouncy') {
          this.velocity.y = PLAYER.BOUNCE_VELOCITY;
          this.onGround = false;
          this.isSlamming = false;
          this._jumpsRemaining = 2; // Reset double jump on awning bounce!
          this._coyoteTimer = 0;
          landed = false;
          if (col.onBounce) col.onBounce();
          if (hooks.onJump) hooks.onJump(false, true);
        } else {
          this.velocity.y = 0;
          landed = true;
          // Carry player horizontally along with Mayor's moving Water-Sweeper Bus roof!
          if (col.moveDeltaZ) z += col.moveDeltaZ;
        }
      } else if (col.type !== 'bouncy' && this.velocity.y > 0 && prevFeetY + PLAYER.HEIGHT <= col.minY + 0.3 && feetY + PLAYER.HEIGHT >= col.minY) {
        feetY = col.minY - PLAYER.HEIGHT;
        this.velocity.y = 0;
      }
    }

    // Track landing time for bunny-hop bleed window & end slide-jump cap on touch-down
    if (!wasOnGround && landed) {
      this._timeSinceLand = 0;
      if (!this.isRushing) this._slideJumpBoostTimer = 0;
    }

    // AIR SLAM DUNK IMPACT!
    if (this.isSlamming && landed) {
      this.isSlamming = false;
      this._cameraDip = -0.35;
      this._shakeAmount = Math.max(this._shakeAmount, 0.35);
      if (this.hasTomato) {
        // Held-tomato Slam Dunk legitimately resets SHIFT cooldown!
        this._dashCooldown = 0;
        const slammedKind = this.consumeHeldTomato();
        if (hooks.onSlamDunk) hooks.onSlamDunk(x, feetY, z, slammedKind);
      } else {
        // Empty-handed Air Slam: NO free speed-boosted slide & NO cooldown refund!
        // Clamp landing speed smoothly back down to normal run speed.
        this._slideJumpBoostTimer = 0;
        const curH = Math.hypot(this.velocity.x, this.velocity.z);
        if (curH > PLAYER.WALK_SPEED) {
          const clampScale = PLAYER.WALK_SPEED / curH;
          this.velocity.x *= clampScale;
          this.velocity.z *= clampScale;
        }
        if (hooks.onCartSlamCheck) hooks.onCartSlamCheck(x, z);
      }
    } else if (!wasOnGround && landed && preLandVelY < -8.0) {
      const impact = Math.min(1, (-preLandVelY - 8.0) / 16.0);
      this._cameraDip = Math.min(this._cameraDip, -impact * PLAYER.LAND_DIP_MAX);
    }

    this.onGround = landed;

    const targetSlideEye = this.isDashing ? -PLAYER.SLIDE_EYE_DIP : 0;
    this._slideEyeOffset += (targetSlideEye - this._slideEyeOffset) * (1 - Math.exp(-(this.isDashing ? 16 : 12) * rawDelta));
    if (this._throwCameraKick > 0) { this._cameraDip = Math.min(this._cameraDip, -this._throwCameraKick); this._throwCameraKick = 0; }
    this._cameraDipVel += (-this._cameraDip * 155 - this._cameraDipVel * 19) * rawDelta;
    this._cameraDip += this._cameraDipVel * rawDelta;

    // 0.14s damped directional throw recoil + roll jitter
    let recoilX = 0, recoilY = 0, recoilZ = 0, recoilRoll = 0;
    if (this._throwRecoilTimer > 0) {
      this._throwRecoilTimer = Math.max(0, this._throwRecoilTimer - rawDelta);
      const u = this._throwRecoilTimer / 0.14;
      const damp = u * u * this._throwRecoilStrength;
      recoilX = -this._forward.x * 0.18 * damp + (Math.random() - 0.5) * 0.08 * damp;
      recoilZ = -this._forward.z * 0.18 * damp + (Math.random() - 0.5) * 0.08 * damp;
      recoilY = (Math.sin(u * Math.PI) * 0.08 - 0.04 * u) * this._throwRecoilStrength;
      recoilRoll = THREE.MathUtils.degToRad(2.2 * damp) * this._throwRecoilRollSign;
    }

    // Snappy rhythmic sprint camera bob when auto-sprinting!
    let sprintBobY = 0;
    if (this.onGround && !this.isDashing && horizSpeed > 2.2) {
      const freq = Math.min(16.0, 9.5 + horizSpeed * 0.28);
      this._sprintBobPhase += rawDelta * freq;
      sprintBobY = Math.sin(this._sprintBobPhase) * Math.min(0.055, horizSpeed * 0.0036);
    }

    const minZ = typeof hooks.minPlayableZ === 'number' ? hooks.minPlayableZ : ARENA.MIN_PLAYABLE_Z;
    // FINAL POST-PHYSICS HARD LOCK (runs strictly LAST, AFTER all movement, prop/bus push, vault & knockback!)
    if (x <= ARENA.MIN_PLAYABLE_X) {
      x = ARENA.MIN_PLAYABLE_X;
      if (this.velocity.x < 0) this.velocity.x = 0;
    } else if (x >= ARENA.MAX_PLAYABLE_X) {
      x = ARENA.MAX_PLAYABLE_X;
      if (this.velocity.x > 0) this.velocity.x = 0;
    }
    if (z <= minZ) {
      z = minZ;
      if (this.velocity.z < 0) this.velocity.z = 0;
    } else if (z >= ARENA.MAX_PLAYABLE_Z) {
      z = ARENA.MAX_PLAYABLE_Z;
      if (this.velocity.z > 0) this.velocity.z = 0;
    }

    const sx = (Math.random() - 0.5) * this._shakeAmount;
    const sy = (Math.random() - 0.5) * this._shakeAmount;
    // Clamp final camera position (including shake + throw recoil!) so near-clip plane can NEVER peek inside a wall!
    const finalCamX = Math.max(ARENA.MIN_PLAYABLE_X, Math.min(ARENA.MAX_PLAYABLE_X, x + sx + recoilX));
    const finalCamZ = Math.max(minZ, Math.min(ARENA.MAX_PLAYABLE_Z, z + recoilZ));
    pos.set(finalCamX, feetY + PLAYER.EYE_HEIGHT + this._slideEyeOffset + this._cameraDip + sy + recoilY + sprintBobY, finalCamZ);

    // Dynamic Velocity FOV: 64 Slow-Mo, 78 Idle -> 85 Default Run -> 93 Red Paint -> 99 TOMA-RUSH!!
    this._throwFovPunch = Math.max(0, this._throwFovPunch - rawDelta * 18.0);
    let targetFov = PLAYER.FOV;
    if (inSlowMo) {
      targetFov = PLAYER.SLOWMO_FOV;
    } else if (this.isRushing) {
      targetFov = PLAYER.RUSH_FOV;
    } else if (this._slideJumpBoostTimer > 0) {
      targetFov = PLAYER.SLIDE_JUMP_FOV;
    } else if (this.isDashing) {
      targetFov = PLAYER.DASH_FOV;
    } else if (onRedStreet && horizSpeed > 2.0) {
      targetFov = PLAYER.SURF_FOV;
    } else if (horizSpeed > 1.5) {
      const runRatio = Math.min(1, horizSpeed / PLAYER.WALK_SPEED);
      targetFov = THREE.MathUtils.lerp(PLAYER.FOV, PLAYER.RUN_FOV, runRatio);
    }
    targetFov += this._throwFovPunch;
    this._currentFov += (targetFov - this._currentFov) * (1 - Math.exp(-PLAYER.FOV_LERP_SPEED * rawDelta));
    if (Math.abs(this.cameraObject.fov - this._currentFov) > 0.02) {
      this.cameraObject.fov = this._currentFov;
      this.cameraObject.updateProjectionMatrix();
    }

    const targetRoll = this.isDashing
      ? this._slideRollSign * THREE.MathUtils.degToRad(PLAYER.SLIDE_ROLL_DEG)
      : -moveInput.right * THREE.MathUtils.degToRad(PLAYER.STRAFE_ROLL_DEG);
    this._currentRoll += (targetRoll - this._currentRoll) * (1 - Math.exp(-(this.isDashing ? 13 : 12) * rawDelta));
    this.cameraObject.rotation.z = this._currentRoll + recoilRoll;

    this._updateFirstPersonHand(rawDelta, horizSpeed);
  }

  getPosition() { return this.cameraObject.position; }
  getVelocity() { return this.velocity; }
  getSurface() { return this.currentSurface; }
  getDashReadyRatio() {
    if (this._dashCooldown <= 0) return 1;
    const maxCd = this.isRushing ? PLAYER.RUSH_DASH_COOLDOWN : PLAYER.DASH_COOLDOWN;
    return Math.max(0, Math.min(1, 1 - this._dashCooldown / maxCd));
  }
  getDashCooldownRemaining() { return this._dashCooldown; }
}
