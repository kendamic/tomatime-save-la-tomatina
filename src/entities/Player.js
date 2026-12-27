import * as THREE from 'three';
import { ARENA, PLAYER } from '../config/constants.js';

/** Wrap angle difference cleanly to [-PI, PI] for smooth mouse-look sway. */
function angleDelta(current, previous) {
  let diff = current - previous;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Balanced FPS controller (Phase 2 Surgical Fix):
 * - Tight instant WASD acceleration & crisp stopping + SPACE jump + 120ms coyote time
 * - Red tomato paint boost: controllable 1.3x speed boost + trailing splash droplets
 * - Quick 0.14s SHIFT crouch-slide (drops eye-height 0.75u with crisp 6deg roll tilt,
 *   rapid ease-out deceleration, 1.2s cooldown, +15% slicker glide on red paint,
 *   instant SPACE slide-hop jump cancel!)
 * - Anatomically correct, relaxed Far Cry-style Megabonk faceted low-poly RIGHT HAND
 *   (thumb on inner-left -X, pinky on outer-right +X, 2-segment relaxed curved fingers,
 *   rolled cream festival sleeve, red & gold wristband, NearestFilter pixel textures).
 */
export class Player {
  /**
   * @param {import('../engine/InputManager.js').InputManager} input
   * @param {import('./Arena.js').Arena} arena
   * @param {import('../systems/TurfSystem.js').TurfSystem | null} [turf=null]
   * @param {import('../graphics/PixelTextures.js').PixelTextures | null} [textures=null]
   */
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

    // Turf-surfing & quick 0.14s Shift crouch-slide state
    this.currentSurface = 'clean';
    this.isSurfing = false;
    this.isDashing = false; // true while actively crouch-sliding
    this._dashTimer = 0;
    this._dashCooldown = 0;
    this._dashDir = new THREE.Vector3();
    this._dashPeakSpeed = PLAYER.DASH_SPEED;
    this._slideRollSign = 1;
    this._slideEyeOffset = 0;
    this._surfDropletTimer = 0;

    // Interactive tomato holding & Megabonk stepped 11 FPS viewmodel animation state
    this.hasTomato = false;
    this._bobPhase = 0;
    this._idleTime = 0;
    this._animTickAccum = 0; // Quantizes hand motion to ~11 FPS while camera stays 60 FPS
    this._throwFrame = -1; // 0..3 stepped throw frames (-1 = inactive)
    this._grabFrame = -1; // 0..2 stepped pickup frames (-1 = inactive)
    this._throwFovPunch = 0;
    this._throwCameraKick = 0;

    // Mouse-look inertia sway tracking
    this._prevYaw = 0;
    this._prevPitch = 0;
    this._swayX = 0;
    this._swayY = 0;
    this._swayVelX = 0;
    this._swayVelY = 0;
    this._hasPrevAngles = false;

    // Dynamic camera feel
    this._currentFov = PLAYER.FOV;
    this._currentRoll = 0;
    this._cameraDip = 0;
    this._cameraDipVel = 0;

    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._wishDir = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);

    // First-person viewmodel nodes
    this._handGroup = null;
    this._wristPivot = null;
    this._fingerNodes = [];
    this._thumbNode = null;
    this._heldTomato = null;
    // Classic Far Cry bottom-right diagonal entry pose
    this._handBasePos = new THREE.Vector3(0.45, -0.25, -0.52);
    this._buildFirstPersonHand();

    this.reset();
  }

  _buildFirstPersonHand() {
    if (!this.textures) return;

    const handRoot = new THREE.Group();
    handRoot.name = 'FarCryMegabonkRightHand';
    handRoot.position.copy(this._handBasePos);

    // Faceted Megabonk low-poly materials receiving warm Mediterranean sunlight
    const skinMat = new THREE.MeshStandardMaterial({
      map: this.textures.handSkin,
      flatShading: true,
      roughness: 0.78,
      metalness: 0.0,
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      map: this.textures.sleeveWhite,
      flatShading: true,
      roughness: 0.88,
      metalness: 0.0,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      map: this.textures.wristbandRed,
      flatShading: true,
      roughness: 0.72,
      metalness: 0.04,
    });
    const tomatoMat = new THREE.MeshStandardMaterial({
      map: this.textures.tomatoSkin,
      flatShading: true,
      roughness: 0.42,
    });
    const stemMat = new THREE.MeshStandardMaterial({
      color: 0x3b8f34,
      flatShading: true,
      roughness: 0.85,
    });

    // Forearm enters diagonally from bottom-right (+X, -Y, +Z) toward lower-center-left (-X, -Z)
    const arm = new THREE.Group();
    arm.position.set(0.01, -0.02, -0.01);
    // +Y aims fingertips LEFT toward screen center; +X tilts broad back of hand up cleanly; subtle inward roll
    arm.rotation.set(0.28, 0.42, 0.12);

    // Rolled cream festival linen sleeve (6-sided faceted tapered cylinder + low-poly cuff)
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.074, 0.088, 0.2, 6),
      sleeveMat
    );
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, -0.01, 0.215);
    arm.add(sleeve);

    const cuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.078, 0.056, 6),
      sleeveMat
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.008, 0.115);
    arm.add(cuff);

    // Tapered 6-sided faceted forearm
    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.062, 0.165, 6),
      skinMat
    );
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, -0.004, 0.036);
    arm.add(forearm);

    // Vibrant red & gold festival wristband seated proudly outside the tapered wrist
    const wristband = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.062, 0.046, 6),
      bandMat
    );
    wristband.rotation.x = Math.PI / 2;
    wristband.position.set(0, -0.003, -0.012);
    arm.add(wristband);

    // Wrist pivot tilts softly inward/upward when cradling a tomato
    const wristPivot = new THREE.Group();
    wristPivot.position.set(0, 0, -0.032);
    arm.add(wristPivot);
    this._wristPivot = wristPivot;

    // Low-poly beveled palm (flattened 6-sided prism wedge, tapering slightly toward wrist)
    const palmGeo = new THREE.CylinderGeometry(0.062, 0.05, 0.115, 6);
    palmGeo.rotateX(Math.PI / 2);
    palmGeo.scale(1.02, 0.44, 1.0);
    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.position.set(0, 0, -0.055);
    wristPivot.add(palm);

    // ANATOMICALLY CORRECT RIGHT HAND:
    // +Y = back of hand (up/inward), -Y = palm underside (downward)
    // -X = INNER-LEFT side -> THUMB (facing screen center!)
    // +X = OUTER-RIGHT side -> PINKY
    // Note: Negative X-rotation curls fingers naturally DOWNWARD toward the palm (-Y)!

    // Jointed Thumb (2 segments) on INNER-LEFT (-X) side of palm
    const thumbBase = new THREE.Group();
    thumbBase.position.set(-0.052, -0.008, -0.042);
    thumbBase.rotation.set(-0.24, 0.56, 0.36);

    const t1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.018, 0.046, 6),
      skinMat
    );
    t1.rotation.x = Math.PI / 2;
    t1.position.set(0, 0, -0.02);
    thumbBase.add(t1);

    const thumbTipPivot = new THREE.Group();
    thumbTipPivot.position.set(0, 0, -0.042);
    thumbTipPivot.rotation.set(-0.34, 0.16, 0);
    const t2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.014, 0.036, 6),
      skinMat
    );
    t2.rotation.x = Math.PI / 2;
    t2.position.set(0, 0, -0.016);
    thumbTipPivot.add(t2);
    thumbBase.add(thumbTipPivot);
    wristPivot.add(thumbBase);

    this._thumbNode = {
      base: thumbBase,
      tip: thumbTipPivot,
      restBaseX: -0.24,
      restBaseY: 0.56,
      restTipX: -0.34,
      holdBaseX: -0.32,
      holdBaseY: 0.72,
      holdTipX: -0.45,
    };

    // 4 jointed fingers (2 faceted 6-sided segments each), staggered relaxed curve
    // Progressively curled gently inward from Index (-X) -> Pinky (+X)
    const fingerSpecs = [
      {
        x: -0.036,
        z: -0.106,
        splayY: 0.08,
        l1: 0.042,
        l2: 0.034,
        r: 0.013,
        restX1: -0.26, // index: lightly relaxed
        restX2: -0.34,
        holdX1: -0.42, // gently cradles tomato
        holdX2: -0.62,
      },
      {
        x: -0.011,
        z: -0.112,
        splayY: 0.01,
        l1: 0.047,
        l2: 0.037,
        r: 0.0135,
        restX1: -0.38, // middle: slightly more curled
        restX2: -0.48,
        holdX1: -0.48,
        holdX2: -0.68,
      },
      {
        x: 0.015,
        z: -0.108,
        splayY: -0.05,
        l1: 0.044,
        l2: 0.034,
        r: 0.0125,
        restX1: -0.52, // ring: gently curled inward
        restX2: -0.6,
        holdX1: -0.55,
        holdX2: -0.74,
      },
      {
        x: 0.04,
        z: -0.098,
        splayY: -0.12,
        l1: 0.034,
        l2: 0.028,
        r: 0.011,
        restX1: -0.66, // pinky: outer-right (+X), softly curled deepest
        restX2: -0.72,
        holdX1: -0.64,
        holdX2: -0.8,
      },
    ];

    for (const spec of fingerSpecs) {
      const knuckle = new THREE.Group();
      knuckle.position.set(spec.x, 0.002, spec.z);
      knuckle.rotation.set(spec.restX1, spec.splayY, 0);

      const seg1 = new THREE.Mesh(
        new THREE.CylinderGeometry(spec.r * 0.88, spec.r, spec.l1, 6),
        skinMat
      );
      seg1.rotation.x = Math.PI / 2;
      seg1.position.set(0, 0, -spec.l1 * 0.46);
      knuckle.add(seg1);

      const tipPivot = new THREE.Group();
      tipPivot.position.set(0, 0, -spec.l1 * 0.92);
      tipPivot.rotation.set(spec.restX2, 0, 0);

      const seg2 = new THREE.Mesh(
        new THREE.CylinderGeometry(spec.r * 0.68, spec.r * 0.88, spec.l2, 6),
        skinMat
      );
      seg2.rotation.x = Math.PI / 2;
      seg2.position.set(0, 0, -spec.l2 * 0.46);
      tipPivot.add(seg2);

      knuckle.add(tipPivot);
      wristPivot.add(knuckle);

      this._fingerNodes.push({
        knuckle,
        tipPivot,
        spec,
      });
    }

    // Pixel-art low-poly crimson tomato cradled softly underneath the curved fingers & inner-left thumb
    const held = new THREE.Group();
    held.position.set(-0.006, -0.052, -0.088);
    const tomSphere = new THREE.Mesh(new THREE.SphereGeometry(0.086, 8, 6), tomatoMat);
    tomSphere.scale.set(1.06, 0.92, 1.06);
    held.add(tomSphere);
    const tomStem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.03), stemMat);
    tomStem.position.y = 0.08;
    held.add(tomStem);
    held.visible = false;
    wristPivot.add(held);

    handRoot.add(arm);

    this._handGroup = handRoot;
    this._heldTomato = held;
    this.cameraObject.add(handRoot);
  }

  /** Equips a grabbed cart tomato and starts the 3-frame stepped Megabonk pickup animation. */
  grabTomato() {
    this.hasTomato = true;
    this._grabFrame = 0;
    this._throwFrame = -1;
    this._animTickAccum = 1; // Trigger Frame 0 immediately on next update
    if (this._heldTomato) {
      this._heldTomato.visible = true;
      this._heldTomato.scale.set(1.24, 0.74, 1.24);
    }
  }

  /** Consumes held tomato, kicks micro camera punch, and starts 4-frame stepped throw. */
  consumeHeldTomato() {
    if (!this.hasTomato) return false;
    this.hasTomato = false;
    this._throwFrame = 0;
    this._grabFrame = -1;
    this._animTickAccum = 1; // Snap immediately into Frame 0 wind-up
    this._throwFovPunch = PLAYER.THROW_FOV_PUNCH;
    this._throwCameraKick = 0.09; // Brief tactile backward camera dip/kick
    if (this._heldTomato) this._heldTomato.visible = false;
    return true;
  }

  /** Computes clean forward throw origin & ballistic velocity vector from camera aim. */
  getThrowParams() {
    const dir = new THREE.Vector3();
    this.cameraObject.getWorldDirection(dir).normalize();

    const right = new THREE.Vector3().crossVectors(dir, this._up).normalize();
    const origin = this.cameraObject.position
      .clone()
      .addScaledVector(dir, 0.72)
      .addScaledVector(right, 0.28);
    origin.y -= 0.14;

    const velocity = dir.multiplyScalar(PLAYER.THROW_SPEED);
    velocity.y += PLAYER.THROW_UP_BOOST;

    return { origin, velocity };
  }

  /** Resets player to the festive wooden start archway looking down Buñol street. */
  reset() {
    this.cameraObject.position.set(PLAYER.SPAWN.x, PLAYER.SPAWN.y, PLAYER.SPAWN.z);
    this.cameraObject.lookAt(
      PLAYER.LOOK_TARGET.x,
      PLAYER.LOOK_TARGET.y,
      PLAYER.LOOK_TARGET.z
    );
    this.cameraObject.rotation.z = 0;
    this.cameraObject.fov = PLAYER.FOV;
    this.cameraObject.updateProjectionMatrix();

    this.velocity.set(0, 0, 0);
    this.onGround = true;
    this._coyoteTimer = PLAYER.COYOTE_TIME;
    this._jumpBufferTimer = 0;

    this.currentSurface = 'clean';
    this.isSurfing = false;
    this.isDashing = false;
    this._dashTimer = 0;
    this._dashCooldown = 0;
    this._slideRollSign = 1;
    this._slideEyeOffset = 0;
    this._surfDropletTimer = 0;

    this.hasTomato = false;
    this._animTickAccum = 0;
    this._throwFrame = -1;
    this._grabFrame = -1;
    this._throwFovPunch = 0;
    this._throwCameraKick = 0;
    if (this._heldTomato) {
      this._heldTomato.visible = false;
      this._heldTomato.scale.set(1, 1, 1);
    }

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

  _overlapsVertical(feetY, col) {
    const headY = feetY + PLAYER.HEIGHT;
    return feetY < col.maxY - 0.02 && headY > col.minY + 0.02;
  }

  _overlapsZ(z, col) {
    const hw = PLAYER.HALF_WIDTH;
    return z + hw > col.minZ && z - hw < col.maxZ;
  }

  _overlapsX(x, col) {
    const hw = PLAYER.HALF_WIDTH;
    return x + hw > col.minX && x - hw < col.maxX;
  }

  _triggerCrouchSlide(moveInput, x, feetY, z) {
    this.isDashing = true;
    this._dashTimer = PLAYER.DASH_DURATION;
    this._dashCooldown = PLAYER.DASH_COOLDOWN;

    if (this._wishDir.lengthSq() > 0.001) {
      this._dashDir.copy(this._wishDir).normalize();
    } else {
      this._dashDir.copy(this._forward).normalize();
    }

    // Lean crisp 6-degree roll opposite strafe direction (or gentle right lean straight ahead)
    this._slideRollSign = moveInput.right !== 0 ? -Math.sign(moveInput.right) : 1;

    const onRedStreet = this.onGround && feetY <= 0.14 && this.currentSurface === 'red';
    // Quick snappy burst + subtle 15% slicker glide on red tomato paint
    this._dashPeakSpeed = PLAYER.DASH_SPEED * (onRedStreet ? PLAYER.DASH_RED_BOOST : 1.0);

    if (onRedStreet && this.turf) {
      // Quick spray of bright crimson pixel droplets behind slide start
      this.turf.spawnDroplets(
        x - this._dashDir.x * 0.35,
        0.16,
        z - this._dashDir.z * 0.35,
        10,
        5.8,
        'red'
      );
    }
  }

  _updateFirstPersonHand(delta, horizSpeed) {
    if (!this._handGroup) return;

    // Accumulate mouse-look delta smoothly every frame, then snap poses on 11 FPS stepped ticks
    const yaw = this.cameraObject.rotation.y;
    const pitch = this.cameraObject.rotation.x;
    if (!this._hasPrevAngles) {
      this._prevYaw = yaw;
      this._prevPitch = pitch;
      this._hasPrevAngles = true;
    }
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
    const moveRatio = this.onGround ? Math.min(1.2, horizSpeed / PLAYER.WALK_SPEED) : 0.1;
    this._bobPhase += delta * (1.8 + moveRatio * 8.0);

    // Megabonk-style stepped 11 FPS frame quantifier (keeps camera & player buttery 60 FPS!)
    const STEP_INTERVAL = 1 / 11;
    this._animTickAccum += delta;
    if (this._animTickAccum < STEP_INTERVAL) return;
    this._animTickAccum %= STEP_INTERVAL;

    // Stepped rhythmic idle / walk bob ticks
    const bobX = Math.round(Math.sin(this._bobPhase * 0.5) * (0.005 + moveRatio * 0.024) * 100) / 100;
    const bobY = Math.round(Math.sin(this._bobPhase) * (0.005 + moveRatio * 0.018) * 100) / 100;
    const breathY = Math.round(Math.sin(this._idleTime * 2.1) * 0.008 * 100) / 100;

    // Slide tuck pose snapped on tick
    const slideTuckY = this.isDashing ? -0.075 : 0;
    const slideTuckZ = this.isDashing ? 0.045 : 0;
    const slideTiltZ = this.isDashing ? 0.18 : 0;

    let animOffX = 0;
    let animOffY = 0;
    let animOffZ = 0;
    let animRotX = 0;
    let animRotZ = 0;
    let openWide = false;

    // 4-frame crisp stepped Throw animation:
    // Frame 0 cock-back -> Frame 1 explosive forward snap -> Frame 2 open follow-through -> Frame 3 return
    if (this._throwFrame >= 0) {
      if (this._throwFrame === 0) {
        animOffZ = 0.14;
        animOffY = 0.07;
        animRotX = 0.52;
      } else if (this._throwFrame === 1) {
        animOffZ = -0.26;
        animOffY = -0.02;
        animOffX = -0.06;
        animRotX = -0.82;
        animRotZ = -0.22;
        openWide = true;
      } else if (this._throwFrame === 2) {
        animOffZ = -0.18;
        animOffY = -0.08;
        animOffX = -0.04;
        animRotX = -0.58;
        animRotZ = -0.14;
        openWide = true;
      } else if (this._throwFrame === 3) {
        animOffZ = -0.05;
        animOffY = -0.02;
        animRotX = -0.16;
      }
      this._throwFrame++;
      if (this._throwFrame > 3) {
        this._throwFrame = -1;
      }
    } else if (this._grabFrame >= 0) {
      // 3-frame crisp stepped Pickup animation:
      // Frame 0 reach -> Frame 1 grab & squash -> Frame 2 settle into holding pose
      if (this._grabFrame === 0) {
        animOffZ = -0.14;
        animOffY = -0.08;
        animRotX = -0.28;
        if (this._heldTomato) this._heldTomato.scale.set(0.85, 0.85, 0.85);
      } else if (this._grabFrame === 1) {
        animOffZ = -0.04;
        animOffY = -0.11;
        animRotX = -0.12;
        if (this._heldTomato) this._heldTomato.scale.set(1.26, 0.72, 1.26);
      } else {
        animOffY = -0.02;
        if (this._heldTomato) this._heldTomato.scale.set(1.0, 1.0, 1.0);
      }
      this._grabFrame++;
      if (this._grabFrame > 2) {
        this._grabFrame = -1;
      }
    } else if (this._heldTomato && this.hasTomato) {
      this._heldTomato.scale.set(1.0, 1.0, 1.0);
    }

    // Snap viewmodel cleanly onto keyframe pose (zero 60 FPS mush!)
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

    // Snap jointed fingers crisply into relaxed / hold / wide-throw poses
    for (let i = 0; i < this._fingerNodes.length; i++) {
      const { knuckle, tipPivot, spec } = this._fingerNodes[i];
      if (openWide) {
        knuckle.rotation.x = 0.08;
        tipPivot.rotation.x = 0.04;
      } else {
        knuckle.rotation.x = this.hasTomato ? spec.holdX1 : spec.restX1;
        tipPivot.rotation.x = this.hasTomato ? spec.holdX2 : spec.restX2;
      }
    }

    if (this._thumbNode) {
      const t = this._thumbNode;
      if (openWide) {
        t.base.rotation.x = 0.05;
        t.base.rotation.y = 0.35;
        t.tip.rotation.x = 0.0;
      } else {
        t.base.rotation.x = this.hasTomato ? t.holdBaseX : t.restBaseX;
        t.base.rotation.y = this.hasTomato ? t.holdBaseY : t.restBaseY;
        t.tip.rotation.x = this.hasTomato ? t.holdTipX : t.restTipX;
      }
    }
  }

  /** @param {number} delta */
  update(delta) {
    if (delta <= 0) return;

    const colliders = this.arena.getColliders();
    const moveInput = this.input.getMoveInput();
    const pos = this.cameraObject.position;
    let x = pos.x;
    let z = pos.z;
    // Strip visual eye offsets so physics feetY stays rock-solid
    let feetY = pos.y - this._slideEyeOffset - this._cameraDip - PLAYER.EYE_HEIGHT;

    if (this.turf && this.onGround && feetY <= 0.14) {
      this.currentSurface = this.turf.getSurfaceAt(x, z);
    } else {
      this.currentSurface = 'clean';
    }

    // Timers
    if (this.onGround) {
      this._coyoteTimer = PLAYER.COYOTE_TIME;
    } else {
      this._coyoteTimer = Math.max(0, this._coyoteTimer - delta);
    }

    if (this.input.consumeJump()) {
      this._jumpBufferTimer = PLAYER.JUMP_BUFFER;
    } else {
      this._jumpBufferTimer = Math.max(0, this._jumpBufferTimer - delta);
    }

    if (this._dashCooldown > 0) {
      this._dashCooldown = Math.max(0, this._dashCooldown - delta);
    }

    // Camera-yaw horizontal basis vectors
    this.cameraObject.getWorldDirection(this._forward);
    this._forward.y = 0;
    if (this._forward.lengthSq() > 0.0001) {
      this._forward.normalize();
    } else {
      this._forward.set(0, 0, -1);
    }
    this._right.crossVectors(this._forward, this._up).normalize();

    this._wishDir
      .set(0, 0, 0)
      .addScaledVector(this._forward, moveInput.forward)
      .addScaledVector(this._right, moveInput.right);

    // Quick 0.14s Shift crouch-slide trigger
    if (this.input.consumeDash() && !this.isDashing && this._dashCooldown <= 0) {
      this._triggerCrouchSlide(moveInput, x, feetY, z);
    }

    const onRedStreet = this.onGround && feetY <= 0.14 && this.currentSurface === 'red';
    const maxSpeed = onRedStreet
      ? PLAYER.WALK_SPEED * PLAYER.SURF_SPEED_MULTIPLIER
      : PLAYER.WALK_SPEED;

    if (this.isDashing) {
      this._dashTimer = Math.max(0, this._dashTimer - delta);
      const progress = 1 - this._dashTimer / PLAYER.DASH_DURATION; // 0 -> 1
      // Silky flowing ease-out curve decelerating organically into normal walking speed
      const easeOut = Math.pow(1 - progress, 1.65);
      const curSpeed = maxSpeed + (this._dashPeakSpeed - maxSpeed) * easeOut;
      this.velocity.x = this._dashDir.x * curSpeed;
      this.velocity.z = this._dashDir.z * curSpeed;

      // Continuous trail of crimson pixel droplets behind the player when sliding on red paint
      if (onRedStreet && this.turf) {
        this._surfDropletTimer -= delta;
        if (this._surfDropletTimer <= 0) {
          this._surfDropletTimer = 0.024;
          this.turf.spawnDroplets(
            x - this._dashDir.x * 0.38,
            feetY + 0.1,
            z - this._dashDir.z * 0.38,
            3,
            4.8,
            'red'
          );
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
        const targetVx = this._wishDir.x * maxSpeed;
        const targetVz = this._wishDir.z * maxSpeed;
        const blend = 1 - Math.exp((-accel * delta) / maxSpeed);
        this.velocity.x += (targetVx - this.velocity.x) * blend;
        this.velocity.z += (targetVz - this.velocity.z) * blend;
      } else if (this.onGround) {
        const damping = Math.exp(-PLAYER.DAMPING * delta);
        this.velocity.x *= damping;
        this.velocity.z *= damping;
        if (Math.hypot(this.velocity.x, this.velocity.z) < 0.03) {
          this.velocity.x = 0;
          this.velocity.z = 0;
        }
      }
    }

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    this.isSurfing = onRedStreet && horizSpeed > 1.0;

    // Kick up crimson pixel splash droplets behind player on red tomato paint
    if (this.isSurfing && this.turf) {
      this._surfDropletTimer -= delta;
      if (this._surfDropletTimer <= 0) {
        this._surfDropletTimer = this.isDashing ? 0.025 : 0.048;
        const inv = 1 / Math.max(0.01, horizSpeed);
        this.turf.spawnDroplets(
          x - this.velocity.x * inv * 0.36,
          feetY + 0.1,
          z - this.velocity.z * inv * 0.36,
          this.isDashing ? 4 : 2,
          this.isDashing ? 5.2 : 3.4,
          'red'
        );
      }
    }

    // SPACE jump cleanly cancels crouch-slide for slick slide-hop parkour!
    if (this._jumpBufferTimer > 0 && (this._coyoteTimer > 0 || this.isDashing && this.onGround)) {
      this.velocity.y = PLAYER.JUMP_VELOCITY;
      this.onGround = false;
      this.isDashing = false;
      this._dashTimer = 0;
      this._coyoteTimer = 0;
      this._jumpBufferTimer = 0;
    }

    this.velocity.y -= PLAYER.GRAVITY * delta;

    // Axis-separated AABB resolution
    const hw = PLAYER.HALF_WIDTH;

    x += this.velocity.x * delta;
    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (col.type === 'bouncy') continue;
      if (!this._overlapsZ(z, col) || !this._overlapsVertical(feetY, col)) continue;
      if (!this._overlapsX(x, col)) continue;

      const stepDelta = col.maxY - feetY;
      if (this.onGround && stepDelta > 0 && stepDelta <= PLAYER.STEP_HEIGHT) {
        feetY = col.maxY;
        continue;
      }

      if (this.velocity.x > 0) x = col.minX - hw;
      else if (this.velocity.x < 0) x = col.maxX + hw;
      this.velocity.x = 0;
    }

    z += this.velocity.z * delta;
    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (col.type === 'bouncy') continue;
      if (!this._overlapsX(x, col) || !this._overlapsVertical(feetY, col)) continue;
      if (!this._overlapsZ(z, col)) continue;

      const stepDelta = col.maxY - feetY;
      if (this.onGround && stepDelta > 0 && stepDelta <= PLAYER.STEP_HEIGHT) {
        feetY = col.maxY;
        continue;
      }

      if (this.velocity.z > 0) z = col.minZ - hw;
      else if (this.velocity.z < 0) z = col.maxZ + hw;
      this.velocity.z = 0;
    }

    const wasOnGround = this.onGround;
    const preLandVelY = this.velocity.y;
    const prevFeetY = feetY;
    feetY += this.velocity.y * delta;
    let landed = false;

    if (feetY <= 0) {
      feetY = 0;
      this.velocity.y = 0;
      landed = true;
    }

    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (!this._overlapsX(x, col) || !this._overlapsZ(z, col)) continue;

      const landTolerance = col.type === 'bouncy' ? 0.55 : 0.35;
      if (
        this.velocity.y <= 0 &&
        prevFeetY >= col.maxY - landTolerance &&
        feetY <= col.maxY
      ) {
        feetY = col.maxY;
        if (col.type === 'bouncy') {
          this.velocity.y = PLAYER.BOUNCE_VELOCITY;
          this.onGround = false;
          this._coyoteTimer = 0;
          landed = false;
          if (col.onBounce) col.onBounce();
        } else {
          this.velocity.y = 0;
          landed = true;
        }
      } else if (
        col.type !== 'bouncy' &&
        this.velocity.y > 0 &&
        prevFeetY + PLAYER.HEIGHT <= col.minY + 0.3 &&
        feetY + PLAYER.HEIGHT >= col.minY
      ) {
        feetY = col.minY - PLAYER.HEIGHT;
        this.velocity.y = 0;
      }
    }

    if (!wasOnGround && landed && preLandVelY < -6.5) {
      const impact = Math.min(1, (-preLandVelY - 6.5) / 14.0);
      this._cameraDip = Math.min(this._cameraDip, -impact * PLAYER.LAND_DIP_MAX);
    }

    this.onGround = landed;

    const maxW = ARENA.PLAZA_HALF_WIDTH - hw;
    x = Math.max(-maxW, Math.min(maxW, x));
    z = Math.max(ARENA.Z_MIN + hw + 1.0, Math.min(ARENA.Z_MAX - hw - 0.5, z));

    // Smooth camera crouch-slide drop (~0.80u down) & organic ease back up to standing
    const targetSlideEye = this.isDashing ? -PLAYER.SLIDE_EYE_DIP : 0;
    const eyeLerpSpeed = this.isDashing ? 16.0 : 12.0;
    this._slideEyeOffset +=
      (targetSlideEye - this._slideEyeOffset) * (1 - Math.exp(-eyeLerpSpeed * delta));
    if (Math.abs(this._slideEyeOffset) < 0.002 && !this.isDashing) {
      this._slideEyeOffset = 0;
    }

    // Quick micro camera kick decay on power-throw release
    if (this._throwCameraKick > 0) {
      this._cameraDip = Math.min(this._cameraDip, -this._throwCameraKick);
      this._throwCameraKick = 0;
    }

    // Smooth landing dip spring recovery
    const springF = -this._cameraDip * 155;
    const dampF = -this._cameraDipVel * 19;
    this._cameraDipVel += (springF + dampF) * delta;
    this._cameraDip += this._cameraDipVel * delta;
    if (Math.abs(this._cameraDip) < 0.002 && Math.abs(this._cameraDipVel) < 0.002) {
      this._cameraDip = 0;
      this._cameraDipVel = 0;
    }

    pos.set(x, feetY + PLAYER.EYE_HEIGHT + this._slideEyeOffset + this._cameraDip, z);

    // Subtle dynamic FOV: 75 normal -> 81 red pulp -> 86 slide + brief throw FOV punch
    this._throwFovPunch = Math.max(0, this._throwFovPunch - delta * 18.0);
    const targetFov =
      (this.isDashing
        ? PLAYER.DASH_FOV
        : this.isSurfing
          ? PLAYER.SURF_FOV
          : PLAYER.FOV) + this._throwFovPunch;
    const fovBlend = 1 - Math.exp(-PLAYER.FOV_LERP_SPEED * delta);
    this._currentFov += (targetFov - this._currentFov) * fovBlend;
    if (Math.abs(this.cameraObject.fov - this._currentFov) > 0.02) {
      this.cameraObject.fov = this._currentFov;
      this.cameraObject.updateProjectionMatrix();
    }

    // Fluid 5-degree roll tilt during crouch-slide, subtle 2-degree tilt while strafing
    const targetRoll = this.isDashing
      ? this._slideRollSign * THREE.MathUtils.degToRad(PLAYER.SLIDE_ROLL_DEG)
      : -moveInput.right * THREE.MathUtils.degToRad(PLAYER.STRAFE_ROLL_DEG);
    const rollSpeed = this.isDashing ? 13.0 : 12.0;
    this._currentRoll += (targetRoll - this._currentRoll) * (1 - Math.exp(-rollSpeed * delta));
    this.cameraObject.rotation.z = this._currentRoll;

    this._updateFirstPersonHand(delta, horizSpeed);
  }

  /** @returns {import('three').Vector3} */
  getPosition() {
    return this.cameraObject.position;
  }

  /** @returns {import('three').Vector3} */
  getVelocity() {
    return this.velocity;
  }

  /** @returns {'red' | 'wet' | 'clean'} */
  getSurface() {
    return this.currentSurface;
  }

  /** @returns {number} 0 (cooling down) -> 1 (ready) */
  getDashReadyRatio() {
    if (this._dashCooldown <= 0) return 1;
    return Math.max(0, Math.min(1, 1 - this._dashCooldown / PLAYER.DASH_COOLDOWN));
  }

  /** @returns {number} */
  getDashCooldownRemaining() {
    return this._dashCooldown;
  }
}
