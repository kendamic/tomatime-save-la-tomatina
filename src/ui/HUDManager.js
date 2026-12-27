/**
 * Minimal retro HUD & overlay controller.
 * Active gameplay UI is strictly minimal:
 * - Bottom-left SHIFT boost/dash cooldown bar (white/neutral on clean stone,
 *   bright crimson red #E62E2D with glow/border on red tomato paint).
 * - Contextual crosshair prompt ("CLICK TO GRAB TOMATO") only when aiming at
 *   a pickable cart tomato while empty-handed.
 */
export class HUDManager {
  constructor() {
    this.overlay = document.getElementById('hud-overlay');
    this.enterButton = document.getElementById('hud-enter-btn');
    this.errorEl = document.getElementById('hud-error');
    this.crosshair = document.getElementById('crosshair');

    // Minimal active HUD elements
    this.gameHud = document.getElementById('game-hud');
    this.dashPanel = document.getElementById('hud-dash-panel');
    this.dashTextEl = document.getElementById('hud-dash-text');
    this.dashFill = document.getElementById('hud-dash-fill');
    this.grabPrompt = document.getElementById('hud-grab-prompt');
    this.speedAura = document.getElementById('speed-aura');

    this._lastOnRed = null;
    this._lastDashText = '';
    this._lastCanGrab = false;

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
    if (event.target === this.enterButton) {
      event.stopPropagation();
    }
    this.clearError();
    if (this._onEnterCallback) {
      this._onEnterCallback();
    }
  }

  /**
   * Updates overlay visibility, crosshair, and active HUD visibility.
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
    if (this.gameHud) {
      this.gameHud.classList.toggle('is-visible', locked);
    }
    if (!locked && this.grabPrompt) {
      this.grabPrompt.classList.remove('is-visible');
      this._lastCanGrab = false;
    }
    if (!locked && this.speedAura) {
      this.speedAura.classList.remove('is-active');
      this._lastOnRed = null;
    }
    if (this.enterButton && !locked) {
      this.enterButton.textContent = hasEntered
        ? 'Click to Resume Plaza'
        : 'Click to Enter Plaza';
    }
  }

  /**
   * Updates minimal active HUD state cleanly without redundant DOM writes.
   * @param {{
   *   onRedPaint: boolean,
   *   isDashing: boolean,
   *   dashReadyRatio: number,
   *   dashRemaining: number,
   *   canGrabTomato: boolean,
   * }} state
   */
  updateGameplayHUD({ onRedPaint, isDashing, dashReadyRatio, dashRemaining, canGrabTomato }) {
    // SHIFT Boost/Dash ignition + screen-edge red speed aura on red tomato paint
    if (onRedPaint !== this._lastOnRed) {
      this._lastOnRed = onRedPaint;
      if (this.dashPanel) {
        this.dashPanel.classList.toggle('is-red-boost', onRedPaint);
      }
      if (this.speedAura) {
        this.speedAura.classList.toggle('is-active', onRedPaint);
      }
    }

    if (this.dashFill && this.dashTextEl) {
      const clamped = Math.max(0, Math.min(1, dashReadyRatio));
      this.dashFill.style.width = `${(clamped * 100).toFixed(0)}%`;

      const isReady = clamped >= 0.999 && !isDashing;
      const label = isDashing ? 'Slide!' : isReady ? 'Ready' : `${dashRemaining.toFixed(1)}s`;
      if (label !== this._lastDashText) {
        this._lastDashText = label;
        this.dashTextEl.textContent = label;
      }
    }

    // Contextual crosshair prompt shown strictly when empty-handed & aiming near cart tomato
    if (this.grabPrompt && canGrabTomato !== this._lastCanGrab) {
      this._lastCanGrab = canGrabTomato;
      this.grabPrompt.classList.toggle('is-visible', canGrabTomato);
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
