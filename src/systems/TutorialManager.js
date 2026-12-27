import * as THREE from 'three';
import { PLAYER, PROJECTILES } from '../config/constants.js';
import { Thug } from '../entities/Thug.js';

/** Crisp procedural pixel-art floating tag ("TRAINING THUG") above the Practice Thug. */
function makeTrainingTagTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#1e1b1d';
  ctx.fillRect(6, 4, 180, 30);
  ctx.fillStyle = '#ffe033';
  ctx.fillRect(10, 8, 172, 22);
  ctx.font = '900 16px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1e1b1d';
  ctx.fillText('TRAINING THUG', 96, 19);

  // Crisp downward pointer tip
  ctx.fillStyle = '#ffe033';
  ctx.beginPath();
  ctx.moveTo(86, 34);
  ctx.lineTo(106, 34);
  ctx.lineTo(96, 46);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const TUTORIAL_STEPS = [
  {
    step: 1,
    title: 'SPEED SLIDE',
    prompt: 'Step on red tomato paint & press <kbd>SHIFT</kbd> to SLIDE (or <kbd>SPACE x2</kbd> to Double Jump)',
  },
  {
    step: 2,
    title: 'SLOW-MO CATCH',
    prompt: 'Hold <kbd>R-CLICK / E</kbd> for SLOW-MO &amp; press <kbd>L-CLICK</kbd> to CATCH the glowing <b>HARD TOMATO</b>!',
  },
  {
    step: 3,
    title: 'EAT FOR TOMA-RUSH!!',
    prompt: 'Press <kbd>Q</kbd> to <b>EAT</b> the Hard Tomato and unleash <b>TOMA-RUSH!!</b> <em>(Only Hard Tomatoes are edible!)</em>',
  },
  {
    step: 4,
    title: 'BASH THE THUG',
    prompt: 'DASH into the thug with <kbd>SHIFT</kbd> (or throw with <kbd>L-CLICK</kbd>) to KO him! Avoid cyan <b>SOAP-BOMBS</b>!',
  },
];

/**
 * Fast, crystal-clear 4-step interactive street tutorial (Phase 5):
 * - Spawns 1 highlighted Practice Thug ~18u straight ahead of player spawn (Z = 350,
 *   12 clear units in front of the parked Water-Sweeper Bus!).
 * - Holds off all regular thugs & bus while player learns stress-free.
 * - Zero soft-locks: keeps lobbing forgiving Hard Tomatoes in Step 2 (and refills in Step 4 if needed).
 * - Cleans up Practice Thug & floating tag immediately on completion or [TAB] skip.
 */
export class TutorialManager {
  constructor(scene, textures, hud, sound) {
    this.scene = scene;
    this.textures = textures;
    this.hud = hud;
    this.sound = sound;

    this.active = false;
    this.step = 1;
    this.practiceThug = null;
    this._marker = null;
    this._tagSprite = null;
    this._time = 0;
    this._throwTimer = 0.7;
    this._advanceFlashTimer = 0;
    this._pendingStep = 0;
    this._onComplete = null;
  }

  isActive() {
    return this.active;
  }

  getPracticeThug() {
    return this.practiceThug;
  }

  start(onComplete) {
    this.stop();
    this.active = true;
    this.step = 1;
    this._time = 0;
    this._throwTimer = 0.7;
    this._advanceFlashTimer = 0;
    this._pendingStep = 0;
    this._onComplete = onComplete;

    // Spawn 1 highlighted Practice Thug straight ahead in the center lane (Z = 350)
    const spawnPos = { x: 0, y: 0, z: PLAYER.SPAWN.z - 18 };
    this.practiceThug = new Thug(this.scene, this.textures, spawnPos, 999);
    this.practiceThug.root.name = 'PracticeTrainingThug';
    this.practiceThug.root.rotation.y = 0; // Face +Z directly toward player at Z = 368!

    // Floating golden downward pixel arrow + "TRAINING THUG" sprite tag above head
    const tagTex = makeTrainingTagTexture();
    const tagMat = new THREE.SpriteMaterial({ map: tagTex, transparent: true, depthTest: false });
    this._tagSprite = new THREE.Sprite(tagMat);
    this._tagSprite.scale.set(3.2, 0.8, 1);
    this._tagSprite.position.set(0, 3.65, 0);
    this.practiceThug.root.add(this._tagSprite);

    const arrowMat = new THREE.MeshBasicMaterial({ color: 0xffe033 });
    this._marker = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.65, 4), arrowMat);
    this._marker.rotation.x = Math.PI;
    this._marker.position.set(0, 2.95, 0);
    this.practiceThug.root.add(this._marker);

    this.hud.setTutorialVisible(true);
    this._pushStepUI(1);
  }

  _pushStepUI(stepNum) {
    const def = TUTORIAL_STEPS[Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, stepNum - 1))];
    this.hud.setTutorialStep(def.step, def.title, def.prompt);
  }

  _advanceTo(nextStep) {
    if (!this.active || this._pendingStep > 0) return;
    if (this.sound) this.sound.playBandanaChime();
    this.hud.flashTutorialComplete();
    this._advanceFlashTimer = 0.42;
    this._pendingStep = nextStep;
  }

  notifySlideOrDoubleJump() {
    if (this.active && this.step === 1 && this._pendingStep === 0) {
      this._advanceTo(2);
    }
  }

  notifyHardTomatoCaught() {
    if (this.active && this.step === 2 && this._pendingStep === 0) {
      this._advanceTo(3);
    }
  }

  notifyRushActivated() {
    if (this.active && this.step === 3 && this._pendingStep === 0) {
      this._advanceTo(4);
    }
  }

  notifyPracticeThugDefeated() {
    if (this.active && this.step === 4 && this._pendingStep === 0) {
      this._advanceTo(5); // Complete tutorial!
    }
  }

  skip() {
    if (!this.active) return;
    this._finish(true);
  }

  _finish(skipped = false) {
    this.stop();
    if (this._onComplete) {
      const cb = this._onComplete;
      this._onComplete = null;
      cb(skipped);
    }
  }

  stop() {
    this.active = false;
    this._pendingStep = 0;
    this._advanceFlashTimer = 0;
    if (this.practiceThug) {
      if (this._tagSprite) {
        this._tagSprite.material.map?.dispose();
        this._tagSprite.material.dispose();
        this._tagSprite = null;
      }
      if (this._marker) {
        this._marker.geometry.dispose();
        this._marker.material.dispose();
        this._marker = null;
      }
      this.practiceThug.dispose();
      this.practiceThug = null;
    }
    this.hud.setTutorialVisible(false);
  }

  update(rawDelta, { player, projectiles }) {
    if (!this.active) return;
    this._time += rawDelta;

    // Smooth step checkmark flash delay before switching card text
    if (this._pendingStep > 0) {
      this._advanceFlashTimer -= rawDelta;
      if (this._advanceFlashTimer <= 0) {
        const next = this._pendingStep;
        this._pendingStep = 0;
        if (next > 4) {
          this._finish(false);
          return;
        }
        this.step = next;
        this._throwTimer = 0.55;
        this._pushStepUI(this.step);
      }
    }

    if (!this.practiceThug) return;

    // Animate floating golden arrow & TRAINING THUG tag
    const bob = Math.sin(this._time * 5.2) * 0.16;
    if (this._marker) {
      this._marker.position.y = 2.95 + bob;
      this._marker.rotation.y += rawDelta * 2.5;
    }
    if (this._tagSprite) {
      this._tagSprite.position.y = 3.65 + bob;
    }

    // Keep Practice Thug facing player cleanly
    const pPos = player.getPosition();
    const tPos = this.practiceThug.root.position;
    if (!this.practiceThug.isEliminated() && !this.practiceThug.isStunned()) {
      this.practiceThug.root.rotation.y = Math.atan2(pPos.x - tPos.x, pPos.z - tPos.z);
    }

    // If Practice Thug got KO'd or stunned in Step 4, finish tutorial immediately!
    if (this.step === 4 && (this.practiceThug.isEliminated() || this.practiceThug.isStunned())) {
      this.notifyPracticeThugDefeated();
      return;
    }

    // Step 2: Practice Thug gently lobs a forgiving, readable HARD TOMATO every 2.6s!
    // Step 4 anti-softlock: if player isn't rushing and has no tomato, lob another Hard Tomato!
    const shouldLob =
      (this.step === 2 && !player.hasTomato) ||
      (this.step === 4 && !player.isRushing && !player.hasTomato);

    if (shouldLob && !this.practiceThug.isEliminated() && !this.practiceThug.isStunned()) {
      this._throwTimer -= rawDelta;
      if (this._throwTimer <= 0) {
        this._throwTimer = 2.6;
        const origin = new THREE.Vector3(tPos.x, 2.3, tPos.z);
        const dist = origin.distanceTo(pPos);
        const flightTime = Math.max(0.55, Math.min(1.6, dist / 18.0)); // Forgiving slow arc!
        const vx = (pPos.x - origin.x) / flightTime;
        const vz = (pPos.z - origin.z) / flightTime;
        const vy = (pPos.y - 0.1 - origin.y + 0.5 * PROJECTILES.NPC_GRAVITY * flightTime * flightTime) / flightTime;
        projectiles.spawnHardTomato(origin, new THREE.Vector3(vx, vy, vz), false);
      }
    }
  }

  dispose() {
    this.stop();
  }
}
