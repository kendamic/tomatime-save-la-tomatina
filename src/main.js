import { GAME_STATE, PLAYER, PROJECTILES } from './config/constants.js';
import { SceneManager } from './engine/SceneManager.js';
import { GameLoop } from './engine/GameLoop.js';
import { InputManager } from './engine/InputManager.js';
import { Arena } from './entities/Arena.js';
import { Player } from './entities/Player.js';
import { TurfSystem } from './systems/TurfSystem.js';
import { ProjectileSystem } from './systems/ProjectileSystem.js';
import { HUDManager } from './ui/HUDManager.js';

/**
 * Application entry point & top-level game state coordinator.
 * Phase 2 (Refined):
 * - Clean minimal HUD (bottom-left SHIFT bar turns bright red on tomato paint)
 * - Balanced Roblox Rivals-style movement & short punchy Shift slide-dash
 * - Interactive pickable cart tomatoes + first-person pixel hand + throw-to-paint loop
 */
class Game {
  constructor() {
    const container = document.getElementById('game-container');
    if (!container) {
      throw new Error('Missing #game-container element in index.html');
    }

    this.state = GAME_STATE.MENU;
    this.hasEntered = false;

    this.sceneManager = new SceneManager(container);
    this.arena = new Arena(this.sceneManager.getScene(), this.sceneManager.getTextures());
    this.turf = new TurfSystem(this.sceneManager.getScene());
    this.projectiles = new ProjectileSystem(
      this.sceneManager.getScene(),
      this.sceneManager.getTextures(),
      this.turf,
      this.arena
    );
    this.input = new InputManager(
      this.sceneManager.getCamera(),
      this.sceneManager.getDomElement()
    );
    this.player = new Player(
      this.input,
      this.arena,
      this.turf,
      this.sceneManager.getTextures()
    );
    this.hud = new HUDManager();
    this.loop = new GameLoop();

    this._bindEvents();
    this.hud.setLocked(false, false);

    this.loop.setUpdateHandler(({ delta, elapsed }) => this._update(delta, elapsed));
    this.loop.setRenderHandler(() => this.sceneManager.render());
    this.loop.start();
  }

  _bindEvents() {
    this.hud.onEnterClick(() => {
      this.input.lock();
    });

    this.input.onLock(() => {
      this.hasEntered = true;
      this.state = GAME_STATE.PLAYING;
      this.hud.clearError();
      this.hud.setLocked(true, true);
    });

    this.input.onUnlock(() => {
      this.state = this.hasEntered ? GAME_STATE.PAUSED : GAME_STATE.MENU;
      this.arena.setHighlightedTomato(null);
      this.hud.setLocked(false, this.hasEntered);
    });

    this.input.onLockError(() => {
      this.hud.showError('Pointer lock was blocked by the browser. Click again to enter.');
    });
  }

  _handleTomatoInteraction() {
    const clicked = this.input.consumeLeftClick();
    const pressedGrab = this.input.consumeGrab();
    const camera = this.sceneManager.getCamera();

    if (!this.player.hasTomato) {
      // Highlight nearest pickable tomato within reach while empty-handed
      const target = this.arena.findNearestPickableTomato(camera, PLAYER.GRAB_DISTANCE);
      if ((clicked || pressedGrab) && target) {
        if (this.arena.pickTomato(target)) {
          this.player.grabTomato();
          this.arena.setHighlightedTomato(null);
          return false;
        }
      }
      // Empty-handed left-click anywhere else intentionally does NOTHING
      return Boolean(target);
    }

    // Holding a tomato: clear cart highlight and throw forward on Left-Click
    this.arena.setHighlightedTomato(null);
    if (clicked) {
      const { origin, velocity } = this.player.getThrowParams();
      if (this.player.consumeHeldTomato()) {
        this.projectiles.spawnTomato(origin, velocity, PROJECTILES.SPLAT_RADIUS, 'player');
      }
    }
    return false;
  }

  _update(delta, elapsed) {
    let canGrabTomato = false;

    if (this.state === GAME_STATE.PLAYING) {
      this.player.update(delta);
      canGrabTomato = this._handleTomatoInteraction();

      // Update strictly minimal HUD
      this.hud.updateGameplayHUD({
        onRedPaint: this.player.getSurface() === 'red',
        isDashing: this.player.isDashing,
        dashReadyRatio: this.player.getDashReadyRatio(),
        dashRemaining: this.player.getDashCooldownRemaining(),
        canGrabTomato,
      });
    }

    this.projectiles.update(delta);
    this.turf.update(delta);
    this.sceneManager.update(delta, this.player.getPosition().z);
    this.arena.update(delta, elapsed, this.player.getPosition(), this.player.getVelocity());
  }

  dispose() {
    this.loop.stop();
    this.hud.dispose();
    this.input.dispose();
    this.projectiles.dispose();
    this.turf.dispose();
    this.arena.dispose();
    this.sceneManager.dispose();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const game = new Game();
  window.addEventListener('beforeunload', () => game.dispose(), { once: true });
});
