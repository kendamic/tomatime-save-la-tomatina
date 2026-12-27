import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';

/**
 * Handles keyboard input (WASD/Arrows, Shift, Space = Jump),
 * mouse buttons, and Three.js PointerLockControls with safe rejection handling.
 */
export class InputManager {
  /**
   * @param {import('three').PerspectiveCamera} camera
   * @param {HTMLElement} domElement
   */
  constructor(camera, domElement) {
    this._domElement = domElement;
    this.controls = new PointerLockControls(camera, domElement);

    this._keys = new Set();
    this._jumpQueued = false;
    this._dashQueued = false;
    this._leftClickQueued = false;
    this._grabQueued = false;
    this._eatQueued = false;
    this._respawnQueued = false;
    this._muteQueued = false;
    this._skipTutorialQueued = false;
    this.mouseDown = { left: false, right: false };

    this._lockListeners = new Set();
    this._unlockListeners = new Set();
    this._errorListeners = new Set();

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onMouseDown = this._handleMouseDown.bind(this);
    this._onMouseUp = this._handleMouseUp.bind(this);
    this._onContextMenu = (e) => e.preventDefault();
    this._onBlur = this._handleBlur.bind(this);
    this._onControlsLock = () => this._lockListeners.forEach((cb) => cb());
    this._onControlsUnlock = () => {
      this._clearInputs();
      this._unlockListeners.forEach((cb) => cb());
    };
    this._onControlsError = () => this._errorListeners.forEach((cb) => cb());

    this.controls.addEventListener('lock', this._onControlsLock);
    this.controls.addEventListener('unlock', this._onControlsUnlock);
    // PointerLockControls logs pointerlockerror instead of dispatching it,
    // so listen directly on the document to surface clean UI feedback.
    domElement.ownerDocument.addEventListener('pointerlockerror', this._onControlsError);

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('contextmenu', this._onContextMenu);
    window.addEventListener('blur', this._onBlur);
  }

  _handleKeyDown(event) {
    const code = event.code;

    if (
      this.controls.isLocked &&
      (code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight')
    ) {
      event.preventDefault();
    }

    if (code === 'Space' && !event.repeat && this.controls.isLocked) {
      this._jumpQueued = true;
    }

    if (
      (code === 'ShiftLeft' || code === 'ShiftRight') &&
      !event.repeat &&
      this.controls.isLocked
    ) {
      this._dashQueued = true;
    }

    if (code === 'KeyF' && !event.repeat && this.controls.isLocked) {
      this._grabQueued = true;
    }

    if (code === 'KeyQ' && !event.repeat && this.controls.isLocked) {
      this._eatQueued = true;
    }

    if (code === 'KeyR' && !event.repeat) {
      this._respawnQueued = true;
    }

    if (code === 'KeyM' && !event.repeat) {
      this._muteQueued = true;
    }

    if (code === 'Tab' && this.controls.isLocked) {
      event.preventDefault(); // Prevent browser focus jump during tutorial skip!
      if (!event.repeat) this._skipTutorialQueued = true;
    } else if (code === 'Tab' && !event.repeat) {
      event.preventDefault();
      this._skipTutorialQueued = true;
    }

    this._keys.add(code);
  }

  _handleKeyUp(event) {
    this._keys.delete(event.code);
  }

  _handleMouseDown(event) {
    if (!this.controls.isLocked) return;
    if (event.button === 0) {
      this.mouseDown.left = true;
      this._leftClickQueued = true;
    }
    if (event.button === 2) this.mouseDown.right = true;
  }

  _handleMouseUp(event) {
    if (event.button === 0) this.mouseDown.left = false;
    if (event.button === 2) this.mouseDown.right = false;
  }

  _handleBlur() {
    this._clearInputs();
  }

  _clearInputs() {
    this._keys.clear();
    this._jumpQueued = false;
    this._dashQueued = false;
    this._leftClickQueued = false;
    this._grabQueued = false;
    this._eatQueued = false;
    this._respawnQueued = false;
    this._muteQueued = false;
    this._skipTutorialQueued = false;
    this.mouseDown.left = false;
    this.mouseDown.right = false;
  }

  /**
   * Returns normalized horizontal input vector relative to the camera facing.
   * @returns {{ forward: number, right: number }}
   */
  getMoveInput() {
    let forward = 0;
    let right = 0;

    if (this._keys.has('KeyW') || this._keys.has('ArrowUp')) forward += 1;
    if (this._keys.has('KeyS') || this._keys.has('ArrowDown')) forward -= 1;
    if (this._keys.has('KeyD') || this._keys.has('ArrowRight')) right += 1;
    if (this._keys.has('KeyA') || this._keys.has('ArrowLeft')) right -= 1;

    const length = Math.hypot(forward, right);
    if (length > 1) {
      forward /= length;
      right /= length;
    }

    return { forward, right };
  }

  /** @returns {boolean} */
  isSprinting() {
    return this._keys.has('ShiftLeft') || this._keys.has('ShiftRight');
  }

  /** @returns {boolean} */
  consumeJump() {
    if (!this._jumpQueued) return false;
    this._jumpQueued = false;
    return true;
  }

  /** @returns {boolean} */
  consumeDash() {
    if (!this._dashQueued) return false;
    this._dashQueued = false;
    return true;
  }

  /** @returns {boolean} */
  consumeLeftClick() {
    if (!this._leftClickQueued) return false;
    this._leftClickQueued = false;
    return true;
  }

  /** @returns {boolean} */
  consumeGrab() {
    if (!this._grabQueued) return false;
    this._grabQueued = false;
    return true;
  }

  /** @returns {boolean} */
  consumeEat() {
    if (!this._eatQueued) return false;
    this._eatQueued = false;
    return true;
  }

  /** @returns {boolean} */
  consumeRespawn() {
    if (!this._respawnQueued) return false;
    this._respawnQueued = false;
    return true;
  }

  /** @returns {boolean} Toggle audio mute (M key). */
  consumeMute() {
    if (!this._muteQueued) return false;
    this._muteQueued = false;
    return true;
  }

  /** @returns {boolean} Skip interactive tutorial (TAB key). */
  consumeSkipTutorial() {
    if (!this._skipTutorialQueued) return false;
    this._skipTutorialQueued = false;
    return true;
  }

  /** @returns {boolean} Hold Right-Click or Hold E for Manual Slow-Mo */
  isSlowMoHeld() {
    if (!this.controls.isLocked) return false;
    return this.mouseDown.right || this._keys.has('KeyE');
  }

  lock() {
    if (this.controls.isLocked) return;
    try {
      const result = this._domElement.requestPointerLock();
      if (result && typeof result.catch === 'function') {
        result.catch(() => this._onControlsError());
      }
    } catch {
      this._onControlsError();
    }
  }

  unlock() {
    if (this.controls.isLocked) {
      this.controls.unlock();
    }
  }

  /** @returns {boolean} */
  isLocked() {
    return this.controls.isLocked;
  }

  /** @returns {import('three').Object3D} */
  getObject() {
    return this.controls.object;
  }

  /** @param {() => void} cb */
  onLock(cb) {
    this._lockListeners.add(cb);
  }

  /** @param {() => void} cb */
  onUnlock(cb) {
    this._unlockListeners.add(cb);
  }

  /** @param {() => void} cb */
  onLockError(cb) {
    this._errorListeners.add(cb);
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('contextmenu', this._onContextMenu);
    window.removeEventListener('blur', this._onBlur);

    this.controls.removeEventListener('lock', this._onControlsLock);
    this.controls.removeEventListener('unlock', this._onControlsUnlock);
    this._domElement.ownerDocument.removeEventListener('pointerlockerror', this._onControlsError);
    this.controls.dispose();
  }
}
