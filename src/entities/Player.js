import * as THREE from 'three';
import { ARENA, PLAYER } from '../config/constants.js';

/**
 * Responsive first-person platforming controller:
 * - WASD movement + Shift sprint + Space jump
 * - Coyote time (120ms grace window after walking off a ledge)
 * - Jump buffering (110ms pre-landing queue)
 * - Axis-separated AABB collision against street walls, crates, carts,
 *   balconies, fountain tiers, and bouncy market stall awnings.
 */
export class Player {
  /**
   * @param {import('../engine/InputManager.js').InputManager} input
   * @param {import('./Arena.js').Arena} arena
   */
  constructor(input, arena) {
    this.input = input;
    this.arena = arena;
    this.cameraObject = input.getObject();

    this.velocity = new THREE.Vector3();
    this.onGround = true;
    this._coyoteTimer = 0;
    this._jumpBufferTimer = 0;

    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._wishDir = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);

    this.reset();
  }

  /** Resets player to the festive wooden start archway looking down Buñol street. */
  reset() {
    this.cameraObject.position.set(PLAYER.SPAWN.x, PLAYER.SPAWN.y, PLAYER.SPAWN.z);
    this.cameraObject.lookAt(
      PLAYER.LOOK_TARGET.x,
      PLAYER.LOOK_TARGET.y,
      PLAYER.LOOK_TARGET.z
    );
    this.velocity.set(0, 0, 0);
    this.onGround = true;
    this._coyoteTimer = PLAYER.COYOTE_TIME;
    this._jumpBufferTimer = 0;
  }

  /**
   * Checks horizontal overlap between player AABB (at given X, Z, feetY) and a collider.
   */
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

  /**
   * @param {number} delta
   */
  update(delta) {
    if (delta <= 0) return;

    const colliders = this.arena.getColliders();
    const moveInput = this.input.getMoveInput();
    const maxSpeed = this.input.isSprinting() ? PLAYER.SPRINT_SPEED : PLAYER.WALK_SPEED;

    // Update coyote time & jump buffer timers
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

    // Horizontal movement in camera yaw plane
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
      if (Math.hypot(this.velocity.x, this.velocity.z) < 0.02) {
        this.velocity.x = 0;
        this.velocity.z = 0;
      }
    }

    // Execute buffered jump if grounded or inside coyote grace window
    if (this._jumpBufferTimer > 0 && this._coyoteTimer > 0) {
      this.velocity.y = PLAYER.JUMP_VELOCITY;
      this.onGround = false;
      this._coyoteTimer = 0;
      this._jumpBufferTimer = 0;
    }

    // Apply gravity
    this.velocity.y -= PLAYER.GRAVITY * delta;

    // Axis-separated AABB resolution (player feetY is camera.y - EYE_HEIGHT)
    const pos = this.cameraObject.position;
    let x = pos.x;
    let z = pos.z;
    let feetY = pos.y - PLAYER.EYE_HEIGHT;
    const hw = PLAYER.HALF_WIDTH;

    // --- X axis ---
    x += this.velocity.x * delta;
    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (col.type === 'bouncy') continue; // Allow smooth jumping up onto spring awnings
      if (!this._overlapsZ(z, col) || !this._overlapsVertical(feetY, col)) continue;
      if (!this._overlapsX(x, col)) continue;

      // Smooth step-up onto sidewalks & low edges when grounded
      const stepDelta = col.maxY - feetY;
      if (this.onGround && stepDelta > 0 && stepDelta <= PLAYER.STEP_HEIGHT) {
        feetY = col.maxY;
        continue;
      }

      if (this.velocity.x > 0) x = col.minX - hw;
      else if (this.velocity.x < 0) x = col.maxX + hw;
      this.velocity.x = 0;
    }

    // --- Z axis ---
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

    // --- Y axis ---
    const prevFeetY = feetY;
    feetY += this.velocity.y * delta;
    let landed = false;

    // Ground plane
    if (feetY <= 0) {
      feetY = 0;
      this.velocity.y = 0;
      landed = true;
    }

    for (let i = 0; i < colliders.length; i++) {
      const col = colliders[i];
      if (!this._overlapsX(x, col) || !this._overlapsZ(z, col)) continue;

      // Landing on top of collider (or bouncy market awning)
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
        // Hitting head on underside of elevated solid platform/balcony
        col.type !== 'bouncy' &&
        this.velocity.y > 0 &&
        prevFeetY + PLAYER.HEIGHT <= col.minY + 0.3 &&
        feetY + PLAYER.HEIGHT >= col.minY
      ) {
        feetY = col.minY - PLAYER.HEIGHT;
        this.velocity.y = 0;
      }
    }

    this.onGround = landed;

    // Absolute outer safety bounds so player can never leave the street
    const maxW = ARENA.PLAZA_HALF_WIDTH - hw;
    x = Math.max(-maxW, Math.min(maxW, x));
    z = Math.max(ARENA.Z_MIN + hw + 1.0, Math.min(ARENA.Z_MAX - hw - 0.5, z));

    pos.set(x, feetY + PLAYER.EYE_HEIGHT, z);
  }

  /** @returns {import('three').Vector3} */
  getPosition() {
    return this.cameraObject.position;
  }

  /** @returns {import('three').Vector3} */
  getVelocity() {
    return this.velocity;
  }

  /** @returns {boolean} */
  isOnGround() {
    return this.onGround;
  }
}
