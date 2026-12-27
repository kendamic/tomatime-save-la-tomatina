import { BOSS, GAME_STATE, PLAYER, PROJECTILES, SLOWMO, STYLE_RANKS, THUG } from './config/constants.js';
import { SceneManager } from './engine/SceneManager.js';
import { GameLoop } from './engine/GameLoop.js';
import { InputManager } from './engine/InputManager.js';
import { SoundManager } from './audio/SoundManager.js';
import { Arena } from './entities/Arena.js';
import { Player } from './entities/Player.js';
import { Thug } from './entities/Thug.js';
import { Civilian } from './entities/Civilian.js';
import { MayorBoss } from './entities/MayorBoss.js';
import { TurfSystem } from './systems/TurfSystem.js';
import { ProjectileSystem } from './systems/ProjectileSystem.js';
import { TutorialManager } from './systems/TutorialManager.js';
import { HUDManager } from './ui/HUDManager.js';
import { IntroCutscene } from './ui/IntroCutscene.js';

/** Generates 26 tactical street thugs spaced cleanly in squads down the 750-unit street. */
function buildThugSpawns() {
  const spawns = [];
  for (let z = 320; z >= -320; z -= 52) {
    spawns.push({ x: -6.2, y: 0.0, z });
    spawns.push({ x: 6.4, y: 0.0, z: z - 16 });
  }
  return spawns;
}

/** Generates 46 visible cheering Festival Civilians lining BOTH sidewalks down the 750-unit street! */
function buildCivilianSpawns() {
  const spawns = [
    // Foreground cheering revelers clearly framing the start archway!
    { x: -12.0, y: 0.22, z: 353 },
    { x: 12.0, y: 0.22, z: 352 },
  ];
  for (let z = 344; z >= -332; z -= 32) {
    spawns.push({ x: -13.8, y: 0.22, z });
    spawns.push({ x: 13.8, y: 0.22, z: z - 12 });
  }
  return spawns;
}

/**
 * Application entry point — Phase 5 Final Polish:
 * Zero-dependency Web Audio SFX + dynamic Spanish Phrygian chiptune beat,
 * live-3D-camera title screen with 4-badge Tomato Legend, clean ESC Pause Menu,
 * rock-solid zero-leak restart, and full seamless 2-stage chase vs El Alcalde Limpio!
 */
class Game {
  constructor() {
    const container = document.getElementById('game-container');
    if (!container) throw new Error('Missing #game-container element');

    this.state = GAME_STATE.MENU;
    this.hasEntered = false;
    this.stageLevel = 1;
    this.stamina = SLOWMO.STAMINA_MAX;
    this.inSlowMo = false;
    this._wasSlowMoHeld = false;
    this._slowMoLockout = 0;
    this.styleScore = 0;
    this._peakRankIdx = 0;
    this._peakRankId = 'D';
    this.runTime = 0;
    this.thugsKo = 0;
    this._victoryDelay = 0;
    this._menuTime = 0;
    this.tutorialActive = false;
    this.tutorialSeen = false;
    this.combatGraceTimer = 0;

    this.sceneManager = new SceneManager(container);
    this.sound = new SoundManager();
    this.arena = new Arena(this.sceneManager.getScene(), this.sceneManager.getTextures());
    this.turf = new TurfSystem(this.sceneManager.getScene());
    this.projectiles = new ProjectileSystem(
      this.sceneManager.getScene(),
      this.sceneManager.getTextures(),
      this.turf,
      this.arena
    );
    this.input = new InputManager(this.sceneManager.getCamera(), this.sceneManager.getDomElement());
    this.player = new Player(this.input, this.arena, this.turf, this.sceneManager.getTextures());
    this.mayor = new MayorBoss(
      this.sceneManager.getScene(),
      this.sceneManager.getTextures(),
      this.turf,
      this.projectiles,
      1
    );
    this.hud = new HUDManager();
    this.tutorial = new TutorialManager(
      this.sceneManager.getScene(),
      this.sceneManager.getTextures(),
      this.hud,
      this.sound
    );
    this.cutscene = new IntroCutscene(
      this.sceneManager.renderer,
      this.sceneManager.getTextures(),
      this.sound
    );
    this.loop = new GameLoop();

    this.thugs = buildThugSpawns().map(
      (pos, idx) => new Thug(this.sceneManager.getScene(), this.sceneManager.getTextures(), pos, idx)
    );
    this.civilians = buildCivilianSpawns().map(
      (pos, idx) => new Civilian(this.sceneManager.getScene(), this.sceneManager.getTextures(), pos, idx)
    );

    this._allThugs = [];
    this._allColliders = [];

    this._bindEvents();
    this.hud.setMuted(this.sound.isMuted());
    this.hud.setLocked(false, false);

    this.loop.setUpdateHandler(({ delta, rawDelta, elapsed }) => this._update(delta, rawDelta, elapsed));
    this.loop.setRenderHandler(() => {
      // During the 3D Intro Cutscene, IntroCutscene owns the WebGLRenderer dual-pass render!
      if (this.state === 'CUTSCENE') return;
      this.sceneManager.render();
    });
    this.loop.start();
  }

  _bindEvents() {
    this.hud.onEnterClick(() => {
      this.sound.unlock();
      if (!this.hasEntered) {
        // Hide Title Screen and launch the emotional 16-bit Stardew Valley intro cutscene!
        this.state = 'CUTSCENE';
        if (this.hud.overlay) this.hud.overlay.classList.add('is-hidden');
        this.sound.startCutsceneMusic();
        this.cutscene.start(() => {
          // Runs synchronously inside the user's final click / keydown gesture for Pointer Lock safety!
          this.hasEntered = true;
          this.sound.stopCutsceneMusic();
          this.sound.startMusic();
          this.sound.setPaused(false);
          this.player.reset();
          this.turf.reset();
          this.projectiles.reset();
          // Pre-paint a bright unmistakable strip of red tomato puddles ahead of spawn (Case 4!)
          this.turf.paintSplat(0, PLAYER.SPAWN.z - 3.5, 3.6);
          this.turf.paintSplat(0, PLAYER.SPAWN.z - 7.5, 3.8);
          this.turf.paintSplat(-1.8, PLAYER.SPAWN.z - 11.0, 3.2);
          this.turf.paintSplat(1.8, PLAYER.SPAWN.z - 10.5, 3.0);
          this.state = GAME_STATE.PLAYING;
          this.hud.setLocked(true, true);
          if (!this.tutorialSeen) {
            this.tutorialSeen = true;
            this.tutorialActive = true;
            this.combatGraceTimer = 2.5;
            this.tutorial.start(() => this._onTutorialFinished());
          } else {
            this.combatGraceTimer = 2.5;
          }
          this.input.lock();
        });
        return;
      }
      this.sound.startMusic();
      this.sound.setPaused(false);
      this.input.lock();
    });

    this.hud.onResumeClick(() => {
      this.sound.unlock();
      this.sound.setPaused(false);
      this.input.lock();
    });

    this.hud.onRestartClick(() => {
      this.sound.unlock();
      this.sound.startMusic();
      this._startStage(1);
    });

    this.hud.onMuteToggle(() => {
      this.sound.unlock();
      const muted = this.sound.toggleMute();
      this.hud.setMuted(muted);
    });

    this.hud.onRetryStage(() => {
      this.sound.unlock();
      this.sound.startMusic();
      this._startStage(1);
    });

    this.input.onLock(() => {
      if (this.state === GAME_STATE.VICTORY || this.state === GAME_STATE.DEFEAT) return;
      this.hasEntered = true;
      this.state = GAME_STATE.PLAYING;
      this.sound.setPaused(false);
      this.hud.clearError();
      this.hud.setLocked(true, true);
    });

    this.input.onUnlock(() => {
      if (this.state === 'CUTSCENE' || this.state === GAME_STATE.VICTORY || this.state === GAME_STATE.DEFEAT) return;
      this.state = this.hasEntered ? GAME_STATE.PAUSED : GAME_STATE.MENU;
      this.inSlowMo = false;
      this.loop.setTimeScale(1.0);
      this.sound.setPaused(this.state === GAME_STATE.PAUSED);
      this.sound.setDynamics({ inSlowMo: false, highEnergy: this.stageLevel >= 2 });
      this.arena.setHighlightedTomato(null);
      this.hud.setLocked(false, this.hasEntered);
    });

    this.input.onLockError(() => {
      this.hud.showError('Pointer lock was blocked by the browser. Click again to enter.');
    });
  }

  _onTutorialFinished() {
    this.tutorialActive = false;
    this.combatGraceTimer = 1.5; // Smooth 1.5s ramp-up before thugs start throwing!
    // Reset Rush duration to a clean normal 3.5s so live Stage 1 decays normally (Case 6!)
    if (this.player.isRushing) {
      this.player.rushTimer = 3.5;
    }
    this.hud.setTutorialVisible(false);
    this.sound.playDistantBusHorn();
    this.hud.showCallout("GO!! STOP THE MAYOR'S BUS!!", 2.0, '#ffe66d');
  }

  _startStage(level = 1) {
    this.stageLevel = level;
    this.hasEntered = true;
    this.tutorial.stop();
    this.tutorialActive = false;
    this.combatGraceTimer = 2.5; // Clean 2.5s spawn grace period on every restart!
    this.hud.hideEndScreen();
    this.hud.setTutorialVisible(false);
    this.arena.buildStage(level);
    this.sceneManager.setStageLighting(level);
    this.turf.reset();
    this.projectiles.reset();
    this.player.reset();
    this.mayor.reset(level);
    for (const thug of this.thugs) thug.reset();
    this.stamina = SLOWMO.STAMINA_MAX;
    this._slowMoLockout = 0;
    this.inSlowMo = false;
    this._wasSlowMoHeld = false;
    this.styleScore = 0;
    this._peakRankIdx = 0;
    this._peakRankId = 'D';
    this.runTime = 0;
    this.thugsKo = 0;
    this._victoryDelay = 0;
    this.state = GAME_STATE.PLAYING;
    this.loop.setTimeScale(1.0);
    this.sound.setPaused(false);
    this.sound.setDynamics({ inSlowMo: false, highEnergy: level >= 2 });
    this.hud.showCallout(level >= 2 ? 'STAGE 2 — FINAL STRETCH!!' : 'STAGE 1!', 1.4, level >= 2 ? '#ff6b4a' : '#ffe66d');
    this.hud.setLocked(true, true);
    this.input.lock();
  }

  /** Seamless Stage 1 -> Stage 2 carryover: preserves exact remaining Mayor HP & player state! */
  _transitionToStage2() {
    this.stageLevel = 2;
    this.arena.buildStage(2);
    this.sceneManager.setStageLighting(2);
    this.turf.reset();
    this.projectiles.reset();
    this.mayor.advanceToStage2();
    this.player.repositionForStage2();
    this.player.addShake(0.45);
    for (const thug of this.thugs) thug.reset();
    this.sound.playStageTransition();
    this.sound.setDynamics({ inSlowMo: this.inSlowMo, highEnergy: true });
    this.hud.showCallout('STAGE 2 — FINAL STRETCH!!', 2.2, '#ff6b4a');
  }

  _addStyle(points) {
    this.styleScore = Math.min(150, this.styleScore + points);
    for (let i = STYLE_RANKS.length - 1; i >= 0; i--) {
      if (this.styleScore >= STYLE_RANKS[i].min) {
        if (i > this._peakRankIdx) {
          this._peakRankIdx = i;
          this._peakRankId = STYLE_RANKS[i].id;
        }
        break;
      }
    }
  }

  _refillSlowMo(amount, flash = false) {
    this.stamina = Math.min(SLOWMO.STAMINA_MAX, this.stamina + amount);
    if (flash) this.hud.flashSlowMoRefill();
  }

  _registerThugElim(thug, dirX, dirZ) {
    if (thug.isEliminated()) return;
    if (thug.tutorialProtected) { thug.triggerFlinch(); return; }
    thug.eliminate({ x: dirX, z: dirZ });
    this.thugsKo++;
    this._refillSlowMo(SLOWMO.KILL_REFILL, true);
    this._addStyle(25);
    this.sound.playThugEliminate(this.hud.getRankIndex());
  }

  _triggerCartBlast(pos, radius, isChain) {
    this.turf.paintSplat(pos.x, pos.z, radius);
    this.turf.spawnDroplets(pos.x, pos.y + 0.5, pos.z, 26, 11.0, 'red');
    this.sound.playSplat(radius);
    this.player.addShake(isChain ? 0.34 : 0.28);
    this.loop.triggerHitStop(0.045);
    this._addStyle(isChain ? 28 : 20);
    if (isChain) this.hud.showCallout('CHAIN BLAST!!', 1.1, '#ff9d1c');

    const rSq = (radius + 1.5) * (radius + 1.5);
    for (const thug of this._allThugs) {
      if (thug.isEliminated()) continue;
      const dx = thug.root.position.x - pos.x, dz = thug.root.position.z - pos.z;
      if (dx * dx + dz * dz <= rSq) {
        const len = Math.max(0.1, Math.hypot(dx, dz));
        this._registerThugElim(thug, dx / len, dz / len);
      }
    }
    if (this.mayor.pos.distanceToSquared(pos) <= (radius + 6) * (radius + 6)) {
      this._damageMayor(BOSS.DMG_CHILI, true);
    }
  }

  _triggerAoEStun(x, z, radius) {
    const rSq = radius * radius;
    for (const thug of this._allThugs) {
      if (thug.isEliminated()) continue;
      const dx = thug.root.position.x - x, dz = thug.root.position.z - z;
      if (dx * dx + dz * dz <= rSq) {
        if (thug.tutorialProtected) { thug.triggerFlinch(); continue; }
        thug.stun();
        this.thugsKo++;
        this._refillSlowMo(SLOWMO.KILL_REFILL, true);
        this._addStyle(16);
        this.sound.playThugEliminate(this.hud.getRankIndex());
      }
    }
    const cart = this.arena.findCartNear(x, z, radius * 0.72);
    if (cart) this.arena.detonateCart(cart, (p, r, ch) => this._triggerCartBlast(p, r, ch));
  }

  _damageMayor(amount, stagger = false) {
    if (this.mayor.defeated || this._victoryDelay > 0) return;
    const killed = this.mayor.takeDamage(amount, stagger);
    this.sound.playMayorHit();
    this._addStyle(amount >= 50 ? 35 : 18);
    this.loop.triggerHitStop(amount >= 50 ? 0.055 : 0.03);
    this.player.addShake(amount >= 50 ? 0.34 : 0.16);
    if (killed) {
      this._victoryDelay = 1.2;
      this.loop.setTimeScale(0.2);
      this.sound.playVictory();
      this.hud.showCallout('EL ALCALDE DRENCHED!!', 1.2, '#ffe66d');
    }
  }

  _finishDefeat(reason) {
    this.state = GAME_STATE.DEFEAT;
    this.inSlowMo = false;
    this.loop.setTimeScale(1.0);
    this.sound.setPaused(true);
    this.sound.setDynamics({ inSlowMo: false, highEnergy: false });
    this.sound.playDefeat();
    this.input.unlock();
    this.hud.showDefeat(reason, {
      timeSec: this.runTime,
      mayorHpPct: (this.mayor.hp / this.mayor.maxHp) * 100,
      kos: this.thugsKo,
    });
  }

  _updateSlowMo(rawDelta) {
    if (this._slowMoLockout > 0) this._slowMoLockout = Math.max(0, this._slowMoLockout - rawDelta);
    const held = this.state === GAME_STATE.PLAYING && !this.player.isDead && this.input.isSlowMoHeld();
    const justPressed = held && !this._wasSlowMoHeld;
    const justReleased = !held && this._wasSlowMoHeld;
    this._wasSlowMoHeld = held;

    if (justPressed && this._slowMoLockout <= 0 && this.stamina >= SLOWMO.MIN_TO_ACTIVATE) {
      this.inSlowMo = true;
      this.stamina = Math.max(0, this.stamina - SLOWMO.ENTRY_COST);
    } else if (justReleased && this.inSlowMo) {
      this.inSlowMo = false;
      this._slowMoLockout = SLOWMO.RELEASE_LOCKOUT;
    }

    if (this.inSlowMo && held) {
      this.stamina = Math.max(0, this.stamina - SLOWMO.DRAIN_RATE * rawDelta);
      if (this.stamina <= 0.5) { this.inSlowMo = false; this._slowMoLockout = SLOWMO.RELEASE_LOCKOUT; }
    } else {
      this.inSlowMo = false;
      const movingOnRed = this.player.getSurface() === 'red' && Math.hypot(this.player.velocity.x, this.player.velocity.z) > 1.2;
      this._refillSlowMo((movingOnRed ? SLOWMO.RED_MOVE_RECHARGE_RATE : SLOWMO.IDLE_RECHARGE_RATE) * rawDelta);
    }

    const target = this.inSlowMo ? SLOWMO.MIN_TIME_SCALE : 1.0;
    const ramp = this.inSlowMo ? SLOWMO.RAMP_DOWN_SPEED : SLOWMO.RAMP_UP_SPEED;
    this.loop.setTimeScale(this.loop.getTimeScale() + (target - this.loop.getTimeScale()) * (1 - Math.exp(-ramp * rawDelta)));
  }

  _handleTomatoCombat() {
    const clicked = this.input.consumeLeftClick();
    const pressedGrab = this.input.consumeGrab();
    const pressedEat = this.input.consumeEat();
    const camera = this.sceneManager.getCamera();

    if (pressedEat) {
      const res = this.player.eatHeldTomato();
      if (res === 'ok' || res === 'chili') {
        this.sound.playChomp(res === 'chili');
        this._refillSlowMo(PLAYER.RUSH_STAMINA_REFILL, true);
        this._addStyle(res === 'chili' ? 36 : 26);
        this.hud.showCallout(res === 'chili' ? 'CHILI TOMA-RUSH!!' : 'TOMA-RUSH!!', 1.4, res === 'chili' ? '#ffcf33' : '#ff4742');
        if (this.tutorialActive) this.tutorial.notifyRushActivated();
      } else if (res === 'not_hard') {
        this.hud.showCallout('NEED HARD TOMATO!', 0.9, '#ffd670');
        if (this.tutorialActive) this.tutorial.showSoftTomatoEatWarning();
      }
    }

    // Case 2: During tutorial, allow catching an incoming Hard Tomato EVEN IF holding a soft cart tomato!
    const holdingSoft = this.player.hasTomato && !this.player.isHoldingHardTomato();
    if (this.tutorialActive && holdingSoft) {
      const catchTarget = this.projectiles.findCatchableProjectile(camera, PROJECTILES.CATCH_DISTANCE);
      if (catchTarget && catchTarget.type !== 'bomb') {
        this.arena.setHighlightedTomato(null);
        if (clicked && this.player.canWhiff()) {
          const caught = this.projectiles.consumeProjectile(catchTarget);
          if (caught) {
            const isCrit = this.player.catchHardTomato(caught.type === 'chili_hard');
            this.sound.playCatch(isCrit);
            this.loop.triggerHitStop(0.035);
            this._refillSlowMo(SLOWMO.CATCH_REFILL, true);
            this._addStyle(isCrit ? 30 : 18);
            this.tutorial.notifyHardTomatoCaught();
            return 'none';
          }
        }
        return 'catch';
      }
    }

    if (this.player.hasTomato) {
      this.arena.setHighlightedTomato(null);
      if (clicked) {
        const { origin, velocity } = this.player.getThrowParams();
        const kind = this.player.consumeHeldTomato();
        if (kind) {
          this.sound.playThrow(kind === 'hard', kind === 'chili_soft' || kind === 'chili_hard');
          this.projectiles.spawnPlayerTomato(origin, velocity, kind);
        }
      }
      return 'none';
    }

    const catchTarget = this.projectiles.findCatchableProjectile(camera, PROJECTILES.CATCH_DISTANCE);
    if (catchTarget) {
      this.arena.setHighlightedTomato(null);
      if (clicked && this.player.canWhiff()) {
        const caught = this.projectiles.consumeProjectile(catchTarget);
        if (caught) {
          if (caught.type === 'bomb') {
            this.player.takeDamage(PROJECTILES.BOMB_DAMAGE, true);
            this.sound.playSoapBomb();
            this.sound.playDamage();
            this.stamina = 0; this.inSlowMo = false;
            this.turf.spawnDroplets(caught.pos.x, caught.pos.y, caught.pos.z, 20, 8.0, 'wet');
            this.hud.showCallout('SOAP BOMB!', 1.2, '#00f0ff');
          } else {
            const isCrit = this.player.catchHardTomato(caught.type === 'chili_hard');
            this.sound.playCatch(isCrit);
            this.loop.triggerHitStop(0.035);
            this._refillSlowMo(SLOWMO.CATCH_REFILL, true);
            this._addStyle(isCrit ? 30 : 18);
            if (isCrit) this.hud.showCallout('CRIT CATCH!', 1.0, '#ffe66d');
            if (this.tutorialActive) this.tutorial.notifyHardTomatoCaught();
          }
          return 'none';
        }
      }
      return catchTarget.type === 'bomb' ? 'dodge' : 'catch';
    }

    const cartTarget = this.arena.findNearestPickableTomato(camera, PLAYER.GRAB_DISTANCE);
    if ((clicked || pressedGrab) && cartTarget) {
      const kind = this.arena.pickTomato(cartTarget);
      if (kind) {
        this.sound.playCatch(false);
        this.player.grabTomato(kind);
        this.arena.setHighlightedTomato(null);
        return 'none';
      }
    }

    if (clicked && this.player.canWhiff()) this.player.triggerWhiff();
    return cartTarget ? 'grab' : 'none';
  }

  _update(worldDelta, rawDelta, elapsed) {
    // Global M mute toggle (works in Menu, Pause, Gameplay, Victory & Defeat!)
    if (this.input.consumeMute()) {
      this.sound.unlock();
      const muted = this.sound.toggleMute();
      this.hud.setMuted(muted);
    }

    // Allow R quick clean restart on end screens (skips cutscene!)
    if (this.state !== 'CUTSCENE' && this.input.consumeRespawn() && (this.state === GAME_STATE.VICTORY || this.state === GAME_STATE.DEFEAT || this.player.isDead)) {
      this.sound.unlock();
      this.sound.startMusic();
      this._startStage(1);
      return;
    }

    // Drive 16-bit Stardew Valley intro cutscene while active (freeze gameplay behind it)
    if (this.state === 'CUTSCENE') {
      this.cutscene.update(rawDelta);
      return;
    }

    // Dramatic 1.2s slow-motion Victory celebration!
    if (this._victoryDelay > 0) {
      this._victoryDelay -= rawDelta;
      this.turf.update(worldDelta);
      this.sceneManager.update(worldDelta, this.player.getPosition().z);
      if (this._victoryDelay <= 0) {
        this.state = GAME_STATE.VICTORY;
        this.loop.setTimeScale(1.0);
        this.sound.setPaused(true);
        this.sound.setDynamics({ inSlowMo: false, highEnergy: false });
        this.input.unlock();
        this.hud.showVictory({
          timeSec: this.runTime,
          peakRankId: this._peakRankId,
          kos: this.thugsKo,
          stageCleared: this.stageLevel,
        });
      }
      return;
    }

    this._allColliders.length = 0;
    for (const c of this.arena.getColliders()) this._allColliders.push(c);
    for (const c of this.mayor.colliders) this._allColliders.push(c);

    this._allThugs.length = 0;
    for (const t of this.thugs) this._allThugs.push(t);
    for (const g of this.mayor.guards) this._allThugs.push(g);
    const practiceThug = this.tutorial.getPracticeThug();
    if (practiceThug) this._allThugs.push(practiceThug);

    if (this.state === GAME_STATE.PLAYING) {
      // [TAB] instantly skips the interactive tutorial!
      if (this.tutorialActive && this.input.consumeSkipTutorial()) {
        this.tutorial.skip();
      } else {
        this.input.consumeSkipTutorial();
      }

      if (!this.tutorialActive && this.combatGraceTimer > 0) {
        this.combatGraceTimer = Math.max(0, this.combatGraceTimer - rawDelta);
      }

      this.runTime += rawDelta;
      this._updateSlowMo(rawDelta);

      // Case 5: Keep Slow-Mo topped up at 100% during Tutorial Steps 1–3!
      if (this.tutorialActive && this.tutorial.step <= 3) {
        this.stamina = SLOWMO.STAMINA_MAX;
      }

      // Reactive audio: Slow-Mo filter sweep + Stage 2 / TOMA-RUSH!! energy tempo boost
      this.sound.setDynamics({
        inSlowMo: this.inSlowMo,
        highEnergy: this.stageLevel >= 2 || this.player.isRushing,
      });

      this.player.update(rawDelta, this.inSlowMo, {
        allColliders: this._allColliders,
        minPlayableZ: this.tutorial.getMinPlayableZ(),
        freezeRushTimer: this.tutorialActive && this.tutorial.step === 4,
        onJump: (isDouble, isAwning) => {
          this.sound.playJump(isDouble, isAwning);
          if (isDouble && this.tutorialActive) this.tutorial.notifySlideOrDoubleJump();
        },
        onSlide: (onRed) => {
          this.sound.playSlide(onRed);
          if (this.tutorialActive) this.tutorial.notifySlideOrDoubleJump();
        },
        onSlamDunk: (x, y, z, kind) => {
          this.turf.paintSplat(x, z, PLAYER.SLAM_SPLAT_RADIUS);
          this.turf.spawnDroplets(x, y + 0.3, z, 28, 10.0, 'red');
          this.sound.playSplat(PLAYER.SLAM_SPLAT_RADIUS);
          this.loop.triggerHitStop(PLAYER.SLAM_HITSTOP);
          this._refillSlowMo(SLOWMO.DUNK_REFILL, true);
          this._addStyle(kind?.includes('chili') ? 40 : 32);
          this.hud.showCallout('TOMATO DUNK!!', 1.25, '#ffe66d');
          this._triggerAoEStun(x, z, PLAYER.SLAM_STUN_RADIUS);
          const mPos = this.mayor.getMayorWorldPos();
          if (Math.hypot(x - mPos.x, z - mPos.z) < 7.5 && Math.abs(y - 5.5) < 3.5) {
            this._damageMayor(BOSS.DMG_SLAM_DUNK, true);
          }
        },
        onCartSlamCheck: (x, z) => {
          const cart = this.arena.findCartNear(x, z, 3.6);
          if (cart) this.arena.detonateCart(cart, (p, r, ch) => this._triggerCartBlast(p, r, ch));
        },
      });

      if (this.player.isRushing && !this.player.isDead) {
        const pPos = this.player.getPosition();
        for (const thug of this._allThugs) {
          if (thug.isEliminated()) continue;
          const dx = thug.root.position.x - pPos.x, dz = thug.root.position.z - pPos.z;
          if (dx * dx + dz * dz < 2.2 * 2.2 && Math.abs(pPos.y - 1.72 - thug.root.position.y) < 2.4) {
            if (thug.tutorialProtected) {
              thug.triggerFlinch();
              this.turf.spawnDroplets(thug.root.position.x, 1.4, thug.root.position.z, 10, 5.5, 'red');
              continue;
            }
            const len = Math.max(0.1, Math.hypot(dx, dz));
            this._registerThugElim(thug, dx / len, dz / len);
            this.turf.paintSplat(thug.root.position.x, thug.root.position.z, 4.6);
            this.turf.spawnDroplets(thug.root.position.x, 1.4, thug.root.position.z, 26, 10.5, 'red');
            this.sound.playSplat(4.6);
            this.loop.triggerHitStop(PLAYER.RUSH_HITSTOP);
            this.player.addShake(0.3);
            this.hud.showCallout('OBLITERATED!!', 1.0, '#ff4742');
          }
        }
        const mPos = this.mayor.getMayorWorldPos();
        if (Math.hypot(mPos.x - pPos.x, mPos.z - pPos.z) < 2.8 && Math.abs(pPos.y - mPos.y) < 2.6 && !this.mayor.defeated) {
          this._damageMayor(BOSS.DMG_RUSH_RAM, true);
          this.player.rushTimer = Math.min(this.player.rushTimer, 0.35);
          this.hud.showCallout('RUSH SLAM!!', 1.1, '#ffcf33');
        }
      }

      const promptMode = !this.player.isDead ? this._handleTomatoCombat() : 'none';

      for (const civ of this.civilians) civ.update(worldDelta, this.player.getPosition(), this.projectiles);

      if (this.tutorialActive) {
        // Hold off all regular thugs & Mayor's Bus during tutorial; update Practice Thug!
        this.tutorial.update(rawDelta, { player: this.player, projectiles: this.projectiles });
        this.mayor.update(0, rawDelta, this.player.getPosition(), this.player.getVelocity(), this.stageLevel, this._allColliders, null);
      } else {
        const allowThrow = this.combatGraceTimer <= 0;
        for (const thug of this.thugs) {
          thug.update(worldDelta, this.player.getPosition(), this.player.getVelocity(), this.projectiles, this.stageLevel, null, this._allColliders, allowThrow);
        }

        this.mayor.update(worldDelta, rawDelta, this.player.getPosition(), this.player.getVelocity(), this.stageLevel, this._allColliders, (mPos) => {
          const dx = this.player.getPosition().x - mPos.x;
          const dz = this.player.getPosition().z - mPos.z;
          const len = Math.max(0.1, Math.hypot(dx, dz));
          this.player.velocity.x += (dx / len) * 14;
          this.player.velocity.z += (dz / len) * 14;
          this.player.velocity.y = 6;
          this.player.addShake(0.2);
          this.sound.playSoapBomb();
        });
      }

      this.projectiles.update(worldDelta, {
        allColliders: this._allColliders,
        playerPos: this.player.getPosition(),
        playerDashing: this.player.isDashing,
        thugs: this._allThugs,
        mayor: this.mayor,
        camera: this.sceneManager.getCamera(),
        onHitPlayer: (dmg) => {
          if (this.tutorialActive) return; // Player invulnerable during tutorial!
          if (this.player.takeDamage(dmg)) this.sound.playDamage();
        },
        onBombHitPlayer: (pos) => {
          if (this.tutorialActive) return;
          this.player.takeDamage(PROJECTILES.BOMB_DAMAGE, true);
          this.sound.playSoapBomb();
          this.sound.playDamage();
          this.stamina = 0; this.inSlowMo = false;
          this.turf.spawnDroplets(pos.x, pos.y, pos.z, 18, 7.6, 'wet');
          this.hud.showCallout('SOAP BOMB!', 1.2, '#00f0ff');
        },
        onHitThug: (thug, wasHard, wasChili) => {
          if (thug.tutorialProtected) {
            thug.triggerFlinch();
            this.sound.playSplat(1.0);
            return;
          }
          thug.stun();
          this.thugsKo++;
          this.loop.triggerHitStop(THUG.HIT_STOP_DURATION);
          this._addStyle(wasChili ? 28 : wasHard ? 22 : 16);
          this._refillSlowMo(SLOWMO.KILL_REFILL, true);
          this.sound.playSplat(wasChili ? 5.2 : 3.2);
          this.sound.playThugEliminate(this.hud.getRankIndex());
          if (this.tutorialActive && thug === this.tutorial.getPracticeThug()) {
            this.tutorial.notifyPracticeThugDefeated();
          }
        },
        onHitMayor: (kind) => {
          const dmg = kind === 'chili' ? BOSS.DMG_CHILI : (kind === 'hard' ? BOSS.DMG_HARD : BOSS.DMG_NORMAL);
          this._damageMayor(dmg, kind === 'chili');
        },
        onChiliBlast: (x, z, r) => {
          this.sound.playSplat(1.9, false, 1.0);
          this._triggerAoEStun(x, z, r);
          this.player.addShake(0.28);
          this.loop.triggerHitStop(0.045);
          this.hud.showCallout('SPICY BLAST!!', 1.0, '#ff9d1c');
        },
        onSplatImpact: (x, y, z, radius, isAmbient) => {
          const pPos = this.player.getPosition();
          const dist = Math.hypot(x - pPos.x, z - pPos.z);
          if (dist > 60) return;
          const atten = Math.max(0.1, 1 - dist / 60);
          this.sound.playSplat(isAmbient ? 0.85 : radius, isAmbient, atten);
        },
        onBombImpact: (x, y, z) => {
          const pPos = this.player.getPosition();
          if (Math.hypot(x - pPos.x, z - pPos.z) < 55) this.sound.playSoapBomb();
        },
        onCartCheck: (x, z) => {
          const cart = this.arena.findCartNear(x, z, 3.2);
          if (cart) this.arena.detonateCart(cart, (p, r, ch) => this._triggerCartBlast(p, r, ch));
        },
      });

      if (this.player.isDead) this._finishDefeat('ko');
      else if (this.mayor.escaped) {
        if (this.stageLevel === 1) this._transitionToStage2();
        else this._finishDefeat('escaped');
      }

      this.styleScore = Math.max(0, this.styleScore - rawDelta * 6.5);

      this.sceneManager.updateWindStreaks(rawDelta, this.player.horizSpeed, {
        onRedPaint: this.player.getSurface() === 'red',
        isRushing: this.player.isRushing,
        isChiliRush: this.player.isChiliRush,
      });

      this.hud.updateGameplayHUD({
        delta: rawDelta,
        stageLevel: this.stageLevel,
        bossHp: this.mayor.hp,
        bossMaxHp: this.mayor.maxHp,
        busProgress: this.mayor.getProgressRatio(),
        hp: this.player.hp,
        maxHp: this.player.maxHp,
        damageFlash: this.player.damageFlash,
        stamina: this.stamina,
        maxStamina: SLOWMO.STAMINA_MAX,
        inSlowMo: this.inSlowMo,
        onRedPaint: this.player.getSurface() === 'red',
        isRushing: this.player.isRushing,
        isChiliRush: this.player.isChiliRush,
        horizSpeed: this.player.horizSpeed,
        holdingHard: this.player.isHoldingHardTomato(),
        isDashing: this.player.isDashing,
        dashReadyRatio: this.player.getDashReadyRatio(),
        dashRemaining: this.player.getDashCooldownRemaining(),
        promptMode,
        styleScore: this.styleScore,
      });
    } else if (this.state === GAME_STATE.MENU) {
      // Gentle live-3D camera glide along the bustling Spanish street on the Title Screen!
      this._menuTime += rawDelta;
      const cam = this.sceneManager.getCamera();
      const swayX = Math.sin(this._menuTime * 0.42) * 1.45;
      const swayY = 1.9 + Math.sin(this._menuTime * 0.65) * 0.16;
      const swayZ = 368.0 - (Math.sin(this._menuTime * 0.25) * 0.5 + 0.5) * 5.0;
      cam.position.set(swayX, swayY, swayZ);
      cam.lookAt(Math.sin(this._menuTime * 0.28) * 1.6, 3.8, 310);

      for (const civ of this.civilians) civ.update(worldDelta * 0.65, this.player.getPosition(), this.projectiles);
      this.mayor.update(0, rawDelta, this.player.getPosition(), this.player.getVelocity(), this.stageLevel, this._allColliders, null);
      this.projectiles.update(worldDelta * 0.65, { allColliders: this._allColliders, camera: cam });
    } else if (this.state === GAME_STATE.PAUSED) {
      // Freeze physics/AI cleanly while paused — just keep idle render alive
      return;
    }

    this.turf.update(worldDelta);
    this.sceneManager.update(worldDelta, this.player.getPosition().z);
    this.arena.update(worldDelta, elapsed, this.player.getPosition(), this.player.getVelocity());
  }

  dispose() {
    this.loop.stop();
    this.tutorial.dispose();
    this.cutscene.dispose();
    this.sound.dispose();
    this.hud.dispose();
    this.input.dispose();
    this.mayor.dispose();
    for (const c of this.civilians) c.dispose();
    for (const t of this.thugs) t.dispose();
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
