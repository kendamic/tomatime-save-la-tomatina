import { BOSS, GAME_STATE, PLAYER, PROJECTILES, SLOWMO, THUG } from './config/constants.js';
import { SceneManager } from './engine/SceneManager.js';
import { GameLoop } from './engine/GameLoop.js';
import { InputManager } from './engine/InputManager.js';
import { Arena } from './entities/Arena.js';
import { Player } from './entities/Player.js';
import { Thug } from './entities/Thug.js';
import { Civilian } from './entities/Civilian.js';
import { MayorBoss } from './entities/MayorBoss.js';
import { TurfSystem } from './systems/TurfSystem.js';
import { ProjectileSystem } from './systems/ProjectileSystem.js';
import { HUDManager } from './ui/HUDManager.js';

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
 * Application entry point — Phase 4 Complete:
 * 750-unit street, 5-tile TurfSystem, 44 active sidewalk Civilians, 26 smart
 * predictive Street Thugs + 3-4 Bus Bodyguards, Corrupt Mayor's Water-Sweeper Bus,
 * usable-anytime Slow-Mo w/ +45% kill refills, NO Spider-Sense, Victory/Next Stage/Defeat!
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
    this.runTime = 0;
    this.thugsKo = 0;
    this._victoryDelay = 0;

    this.sceneManager = new SceneManager(container);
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
    this.hud.setLocked(false, false);

    this.loop.setUpdateHandler(({ delta, rawDelta, elapsed }) => this._update(delta, rawDelta, elapsed));
    this.loop.setRenderHandler(() => this.sceneManager.render());
    this.loop.start();
  }

  _bindEvents() {
    this.hud.onEnterClick(() => this.input.lock());
    this.hud.onRetryStage(() => this._startStage(this.state === GAME_STATE.VICTORY ? 1 : this.stageLevel));

    this.input.onLock(() => {
      if (this.state === GAME_STATE.VICTORY || this.state === GAME_STATE.DEFEAT) return;
      this.hasEntered = true;
      this.state = GAME_STATE.PLAYING;
      this.hud.clearError();
      this.hud.setLocked(true, true);
    });
    this.input.onUnlock(() => {
      if (this.state === GAME_STATE.VICTORY || this.state === GAME_STATE.DEFEAT) return;
      this.state = this.hasEntered ? GAME_STATE.PAUSED : GAME_STATE.MENU;
      this.inSlowMo = false;
      this.loop.setTimeScale(1.0);
      this.arena.setHighlightedTomato(null);
      this.hud.setLocked(false, this.hasEntered);
    });
    this.input.onLockError(() => {
      this.hud.showError('Pointer lock was blocked by the browser. Click again to enter.');
    });
  }

  _startStage(level) {
    this.stageLevel = level;
    this.hud.hideEndScreen();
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
    this.styleScore = 0;
    this.runTime = 0;
    this.thugsKo = 0;
    this._victoryDelay = 0;
    this.state = GAME_STATE.PLAYING;
    this.loop.setTimeScale(1.0);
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
    this.mayor.advanceToStage2(); // Preserves exact Mayor HP!
    this.player.repositionForStage2(); // Preserves Player HP, Rush, held tomato!
    this.player.addShake(0.45);
    for (const thug of this.thugs) thug.reset();
    this.hud.showCallout('STAGE 2 — FINAL STRETCH!!', 2.2, '#ff6b4a');
  }

  _addStyle(points) { this.styleScore = Math.min(150, this.styleScore + points); }

  _refillSlowMo(amount, flash = false) {
    this.stamina = Math.min(SLOWMO.STAMINA_MAX, this.stamina + amount);
    if (flash) this.hud.flashSlowMoRefill();
  }

  _registerThugElim(thug, dirX, dirZ) {
    if (thug.isEliminated()) return;
    thug.eliminate({ x: dirX, z: dirZ });
    this.thugsKo++;
    this._refillSlowMo(SLOWMO.KILL_REFILL, true); // Big +45% kill recovery + bright pulse!
    this._addStyle(25);
  }

  _triggerCartBlast(pos, radius, isChain) {
    this.turf.paintSplat(pos.x, pos.z, radius);
    this.turf.spawnDroplets(pos.x, pos.y + 0.5, pos.z, 26, 11.0, 'red');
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
    // Cart blast also damages Mayor if nearby!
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
        thug.stun();
        this.thugsKo++;
        this._refillSlowMo(SLOWMO.KILL_REFILL, true);
        this._addStyle(16);
      }
    }
    const cart = this.arena.findCartNear(x, z, radius * 0.72);
    if (cart) this.arena.detonateCart(cart, (p, r, ch) => this._triggerCartBlast(p, r, ch));
  }

  _damageMayor(amount, stagger = false) {
    if (this.mayor.defeated || this._victoryDelay > 0) return;
    const killed = this.mayor.takeDamage(amount, stagger);
    this._addStyle(amount >= 50 ? 35 : 18);
    this.loop.triggerHitStop(amount >= 50 ? 0.055 : 0.03);
    this.player.addShake(amount >= 50 ? 0.34 : 0.16);
    if (killed) {
      // Dramatic 1.2s slow-motion crimson victory explosion!
      this._victoryDelay = 1.2;
      this.loop.setTimeScale(0.2);
      this.hud.showCallout('EL ALCALDE DRENCHED!!', 1.2, '#ffe66d');
    }
  }

  _finishDefeat(reason) {
    this.state = GAME_STATE.DEFEAT;
    this.inSlowMo = false;
    this.loop.setTimeScale(1.0);
    this.input.unlock();
    this.hud.showDefeat(reason, { timeSec: this.runTime, rankId: this.hud.getRankId(), kos: this.thugsKo });
  }

  _updateSlowMo(rawDelta) {
    if (this._slowMoLockout > 0) this._slowMoLockout = Math.max(0, this._slowMoLockout - rawDelta);
    const held = this.state === GAME_STATE.PLAYING && !this.player.isDead && this.input.isSlowMoHeld();
    const justPressed = held && !this._wasSlowMoHeld;
    const justReleased = !held && this._wasSlowMoHeld;
    this._wasSlowMoHeld = held;

    // Usable ANYTIME stamina >= 6% with tiny 5% tap cost & 0.15s anti-bounce!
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
        this._refillSlowMo(PLAYER.RUSH_STAMINA_REFILL, true);
        this._addStyle(res === 'chili' ? 36 : 26);
        this.hud.showCallout(res === 'chili' ? 'CHILI TOMA-RUSH!!' : 'TOMA-RUSH!!', 1.4, res === 'chili' ? '#ffcf33' : '#ff4742');
      } else if (res === 'not_hard') {
        this.hud.showCallout('NEED HARD TOMATO!', 0.9, '#ffd670');
      }
    }

    if (this.player.hasTomato) {
      this.arena.setHighlightedTomato(null);
      if (clicked) {
        const { origin, velocity } = this.player.getThrowParams();
        const kind = this.player.consumeHeldTomato();
        if (kind) this.projectiles.spawnPlayerTomato(origin, velocity, kind);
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
            this.stamina = 0; this.inSlowMo = false;
            this.turf.spawnDroplets(caught.pos.x, caught.pos.y, caught.pos.z, 20, 8.0, 'wet');
            this.hud.showCallout('SOAP BOMB!', 1.2, '#00f0ff');
          } else {
            const isCrit = this.player.catchHardTomato(caught.type === 'chili_hard');
            this.loop.triggerHitStop(0.035);
            this._refillSlowMo(SLOWMO.CATCH_REFILL, true);
            this._addStyle(isCrit ? 30 : 18);
            if (isCrit) this.hud.showCallout('CRIT CATCH!', 1.0, '#ffe66d');
          }
          return 'none';
        }
      }
      return catchTarget.type === 'bomb' ? 'dodge' : 'catch';
    }

    const cartTarget = this.arena.findNearestPickableTomato(camera, PLAYER.GRAB_DISTANCE);
    if ((clicked || pressedGrab) && cartTarget) {
      const kind = this.arena.pickTomato(cartTarget);
      if (kind) { this.player.grabTomato(kind); this.arena.setHighlightedTomato(null); return 'none'; }
    }

    if (clicked && this.player.canWhiff()) this.player.triggerWhiff();
    return cartTarget ? 'grab' : 'none';
  }

  _update(worldDelta, rawDelta, elapsed) {
    // Allow R quick retry on end screens
    if (this.input.consumeRespawn() && (this.state === GAME_STATE.VICTORY || this.state === GAME_STATE.DEFEAT || this.player.isDead)) {
      this._startStage(this.state === GAME_STATE.VICTORY ? 1 : this.stageLevel);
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
        this.input.unlock();
        this.hud.showVictory({ timeSec: this.runTime, rankId: this.hud.getRankId(), kos: this.thugsKo });
      }
      return;
    }

    // Build merged collider & thug arrays (reuses array instances for zero GC!)
    this._allColliders.length = 0;
    for (const c of this.arena.getColliders()) this._allColliders.push(c);
    for (const c of this.mayor.colliders) this._allColliders.push(c);

    this._allThugs.length = 0;
    for (const t of this.thugs) this._allThugs.push(t);
    for (const g of this.mayor.guards) this._allThugs.push(g);

    if (this.state === GAME_STATE.PLAYING) {
      this.runTime += rawDelta;
      this._updateSlowMo(rawDelta);

      this.player.update(rawDelta, this.inSlowMo, {
        allColliders: this._allColliders,
        onSlamDunk: (x, y, z, kind) => {
          this.turf.paintSplat(x, z, PLAYER.SLAM_SPLAT_RADIUS);
          this.turf.spawnDroplets(x, y + 0.3, z, 28, 10.0, 'red');
          this.loop.triggerHitStop(PLAYER.SLAM_HITSTOP);
          this._refillSlowMo(SLOWMO.DUNK_REFILL, true);
          this._addStyle(kind?.includes('chili') ? 40 : 32);
          this.hud.showCallout('TOMATO DUNK!!', 1.25, '#ffe66d');
          this._triggerAoEStun(x, z, PLAYER.SLAM_STUN_RADIUS);
          // Slam dunk on the bus roof near Mayor deals 65 DMG + 2s stagger!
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

      // TOMA-RUSH!! contact elimination against Thugs AND Mayor (55 DMG)!
      if (this.player.isRushing && !this.player.isDead) {
        const pPos = this.player.getPosition();
        for (const thug of this._allThugs) {
          if (thug.isEliminated()) continue;
          const dx = thug.root.position.x - pPos.x, dz = thug.root.position.z - pPos.z;
          if (dx * dx + dz * dz < 2.2 * 2.2 && Math.abs(pPos.y - 1.72 - thug.root.position.y) < 2.4) {
            const len = Math.max(0.1, Math.hypot(dx, dz));
            this._registerThugElim(thug, dx / len, dz / len);
            this.turf.paintSplat(thug.root.position.x, thug.root.position.z, 4.6);
            this.turf.spawnDroplets(thug.root.position.x, 1.4, thug.root.position.z, 26, 10.5, 'red');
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

      // Active sidewalk Festival Civilians within 85u toss helpful normal tomatoes!
      for (const civ of this.civilians) civ.update(worldDelta, this.player.getPosition(), this.projectiles);

      // Smart Predictive Street Thugs within 70u (with free street movement & obstacle steering)
      for (const thug of this.thugs) {
        thug.update(worldDelta, this.player.getPosition(), this.player.getVelocity(), this.projectiles, this.stageLevel, null, this._allColliders);
      }

      // Corrupt Mayor & Water-Sweeper Bus march down the 750-unit street!
      this.mayor.update(worldDelta, rawDelta, this.player.getPosition(), this.player.getVelocity(), this.stageLevel, this._allColliders, (mPos) => {
        // Water-Cannon Sweep Wave knocks player back!
        const dx = this.player.getPosition().x - mPos.x;
        const dz = this.player.getPosition().z - mPos.z;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        this.player.velocity.x += (dx / len) * 14;
        this.player.velocity.z += (dz / len) * 14;
        this.player.velocity.y = 6;
        this.player.addShake(0.2);
      });

      this.projectiles.update(worldDelta, {
        allColliders: this._allColliders,
        playerPos: this.player.getPosition(),
        playerDashing: this.player.isDashing,
        thugs: this._allThugs,
        mayor: this.mayor,
        camera: this.sceneManager.getCamera(),
        onHitPlayer: (dmg) => this.player.takeDamage(dmg),
        onBombHitPlayer: (pos) => {
          this.player.takeDamage(PROJECTILES.BOMB_DAMAGE, true);
          this.stamina = 0; this.inSlowMo = false;
          this.turf.spawnDroplets(pos.x, pos.y, pos.z, 18, 7.6, 'wet');
          this.hud.showCallout('SOAP BOMB!', 1.2, '#00f0ff');
        },
        onHitThug: (thug, wasHard, wasChili) => {
          thug.stun();
          this.thugsKo++;
          this.loop.triggerHitStop(THUG.HIT_STOP_DURATION);
          this._addStyle(wasChili ? 28 : wasHard ? 22 : 16);
          this._refillSlowMo(SLOWMO.KILL_REFILL, true); // +45% Slow-Mo on KO!
        },
        onHitMayor: (kind) => {
          const dmg = kind === 'chili' ? BOSS.DMG_CHILI : (kind === 'hard' ? BOSS.DMG_HARD : BOSS.DMG_NORMAL);
          this._damageMayor(dmg, kind === 'chili');
        },
        onChiliBlast: (x, z, r) => {
          this._triggerAoEStun(x, z, r);
          this.player.addShake(0.28);
          this.loop.triggerHitStop(0.045);
          this.hud.showCallout('SPICY BLAST!!', 1.0, '#ff9d1c');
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
      // Lively sidewalk civilians toss soft red tomatoes & water streams scroll behind the entry screen!
      for (const civ of this.civilians) civ.update(worldDelta * 0.65, this.player.getPosition(), this.projectiles);
      this.mayor.update(0, rawDelta, this.player.getPosition(), this.player.getVelocity(), this.stageLevel, this._allColliders, null);
      this.projectiles.update(worldDelta * 0.65, { allColliders: this._allColliders, camera: this.sceneManager.getCamera() });
    }

    this.turf.update(worldDelta);
    this.sceneManager.update(worldDelta, this.player.getPosition().z);
    this.arena.update(worldDelta, elapsed, this.player.getPosition(), this.player.getVelocity());
  }

  dispose() {
    this.loop.stop();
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
