/**
 * Minimal HUD & overlay controller.
 * Displays the click-to-enter / pause overlay and the active center crosshair.
 */
export class HUDManager {
  constructor() {
    this.overlay = document.getElementById('hud-overlay');
    this.enterButton = document.getElementById('hud-enter-btn');
    this.errorEl = document.getElementById('hud-error');
    this.crosshair = document.getElementById('crosshair');

    this._onEnterCallback = null;
    this._handleEnterClick = this._handleEnterClick.bind(this);

    if (this.overlay) {
      this.overlay.addEventListener('click', this._handleEnterClick);
    }
  }

  /** @param {() => void} callback */
  onEnterClick(callback) {
    this._onEnterCallback = callback;
  }

  _handleEnterClick(event) {
    // Prevent double-triggering if user clicks directly on button vs backdrop
    if (event.target === this.enterButton) {
      event.stopPropagation();
    }
    this.clearError();
    if (this._onEnterCallback) {
      this._onEnterCallback();
    }
  }

  /**
   * Updates overlay visibility and crosshair state.
   * @param {boolean} locked
   * @param {boolean} [hasEntered=false]
   */
  setLocked(locked, hasEntered = false) {
    if (this.overlay) {
      this.overlay.classList.toggle('is-hidden', locked);
    }
    if (this.crosshair) {
      this.crosshair.classList.toggle('is-visible', locked);
    }
    if (this.enterButton && !locked) {
      this.enterButton.textContent = hasEntered
        ? 'Click to Resume Plaza'
        : 'Click to Enter Plaza';
    }
  }

  /** @param {string} message */
  showError(message) {
    if (this.errorEl) {
      this.errorEl.textContent = message;
    }
  }

  clearError() {
    if (this.errorEl) {
      this.errorEl.textContent = '';
    }
  }

  dispose() {
    if (this.overlay) {
      this.overlay.removeEventListener('click', this._handleEnterClick);
    }
  }
}
