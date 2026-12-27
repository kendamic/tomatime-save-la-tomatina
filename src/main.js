import { GAME_STATE } from './config/constants.js';
import { SceneManager } from './engine/SceneManager.js';
import { GameLoop } from './engine/GameLoop.js';
import { InputManager } from './engine/InputManager.js';
import { Arena } from './entities/Arena.js';
import { Player } from './entities/Player.js';
import { HUDManager } from './ui/HUDManager.js';

/**
 * Application entry point & top-level game state coordinator.
 * Phase 1 (Upgraded): Megabonk-style retro pixelated 32x170 Buñol festival street,
 * parkour verticality, kickable street props, and responsive FPS jumping.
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
    this.input = new InputManager(
      this.sceneManager.getCamera(),
      this.sceneManager.getDomElement()
    );
    this.player = new Player(this.input, this.arena);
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
      this.hud.setLocked(false, this.hasEntered);
    });

    this.input.onLockError(() => {
      this.hud.showError('Pointer lock was blocked by the browser. Click again to enter.');
    });
  }

  _update(delta, elapsed) {
    if (this.state === GAME_STATE.PLAYING) {
      this.player.update(delta);
    }

    // Keep sky clouds, shadows, bunting sway, motes, awning bounce & loose props lively!
    this.sceneManager.update(delta, this.player.getPosition().z);
    this.arena.update(delta, elapsed, this.player.getPosition(), this.player.getVelocity());
  }

  dispose() {
    this.loop.stop();
    this.hud.dispose();
    this.input.dispose();
    this.arena.dispose();
    this.sceneManager.dispose();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const game = new Game();
  window.addEventListener('beforeunload', () => game.dispose(), { once: true });
});
