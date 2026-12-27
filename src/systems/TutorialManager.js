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
    prompt: 'Run on the red paint &amp; press <kbd>SHIFT</kbd> to SLIDE (or <kbd>SPACE x2</kbd> Double Jump)',
    subhint: 'Red tomato paint boosts your speed &amp; slide glide!',
  },
  {
    step: 2,
    title: 'SLOW-MO CATCH',
    prompt: 'Hold <kbd>R-CLICK / E</kbd> for SLOW-MO, then <kbd>L-CLICK</kbd> to CATCH the glowing <b>HARD TOMATO</b>!',
    subhint: 'Slow-Mo stays at 100% during training. Catch works with or without Slow-Mo!',
  },
  {
    step: 3,
    title: 'EAT FOR TOMA-RUSH!!',
    prompt: 'Press <kbd>Q</kbd> to <b>EAT</b> the Hard Tomato -&gt; <b>TOMA-RUSH!!</b>',
    subhint: 'Only glowing spiky Hard Tomatoes can be eaten!',
  },
  {
    step: 4,
    title: 'BASH THE THUG',
    prompt: 'DASH into the Practice Thug with <kbd>SHIFT</kbd> to bash him!',
    subhint: 'Any throw or slam also finishes him. Watch out for cyan SOAP-BOMBS later!',
  },
];

/**
 * Hardened, Soft-Lock-Proof 4-Step Interactive Street Tutorial:
 * - Case 1: Throwing/losing Hard Tomato in Step 3 immediately resumes 2.0s lobs + updates hint!
 * - Case 2: Catching a Hard Tomato auto-replaces any held soft cart tomato; Q on soft shows clear warn hint!
 * - Case 3: Practice Thug is invulnerable to KO/death during Steps 1–3 (comedic flinch only!); 1-hit KO in Step 4!
 * - Case 4: Guaranteed bright red paint strip pre-painted ahead of spawn; any SHIFT slide or Double Jump clears Step 1!
 * - Case 5: Infinite 100% Slow-Mo stamina in Steps 1–3; slow 17 u/s forgiving lobs; catch works w/ or w/o Slow-Mo!
 * - Case 6: TOMA-RUSH!! timer paused in Step 4 until Practice Thug is KO'd, then set cleanly to 3.5s!
 * - Case 7: Temporary Z fence (minZ = 339.5) keeps player in opening training stretch facing Practice Thug;
 *           removed instantly when Step 4 finishes or TAB is pressed!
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
    this._throwTimer = 0.6;
    this._advanceFlashTimer = 0;
    this._pendingStep = 0;
    this._warnHintTimer = 0;
    this._step3MissingHard = false;
    this._onComplete = null;
    this.minPlayableZ = 339.5; // Keeps player cleanly in front of parked bus (Z=338 rear edge)
  }

  isActive() {
    return this.active;
  }

  getPracticeThug() {
    return this.practiceThug;
  }

  getMinPlayableZ() {
    return this.active ? this.minPlayableZ : null;
  }

  start(onComplete) {
    this.stop();
    this.active = true;
    this.step = 1;
    this._time = 0;
    this._throwTimer = 0.6;
    this._advanceFlashTimer = 0;
    this._pendingStep = 0;
    this._warnHintTimer = 0;
    this._step3MissingHard = false;
    this._onComplete = onComplete;

    // Spawn 1 highlighted Practice Thug straight ahead in center lane (Z = 350)
    const spawnPos = { x: 0, y: 0, z: PLAYER.SPAWN.z - 18 };
    this.practiceThug = new Thug(this.scene, this.textures, spawnPos, 999);
    this.practiceThug.root.name = 'PracticeTrainingThug';
    this.practiceThug.root.rotation.y = 0;
    this.practiceThug.tutorialProtected = true; // Invulnerable during Steps 1–3!

    // Floating golden downward pixel arrow + "TRAINING THUG" sprite tag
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
    this.hud.setTutorialStep(def.step, def.title, def.prompt, def.subhint.replace(/&amp;/g, '&'), false);
  }

  showSoftTomatoEatWarning() {
    if (!this.active) return;
    this._warnHintTimer = 2.6;
    this.hud.setTutorialSubhint(
      "Soft tomatoes can't be eaten — catch the glowing spiky HARD TOMATO from the thug!",
      true
    );
  }

  _advanceTo(nextStep) {
    if (!this.active || this._pendingStep > 0) return;
    if (this.sound) this.sound.playBandanaChime();
    this.hud.flashTutorialComplete();
    this._advanceFlashTimer = 0.4;
    this._pendingStep = nextStep;
    this._warnHintTimer = 0;
  }

  notifySlideOrDoubleJump() {
    if (this.active && this.step === 1 && this._pendingStep === 0) {
      this._advanceTo(2);
    }
  }

  notifyHardTomatoCaught() {
    if (this.active && this.step === 2 && this._pendingStep === 0) {
      this._advanceTo(3);
    } else if (this.active && this.step === 3 && this._step3MissingHard) {
      this._step3MissingHard = false;
      this._warnHintTimer = 0;
      this.hud.setTutorialSubhint('Nice catch! Now press [Q] to EAT it for TOMA-RUSH!!', false);
    }
  }

  notifyRushActivated() {
    if (this.active && this.step === 3 && this._pendingStep === 0) {
      this._advanceTo(4);
    }
  }

  notifyPracticeThugDefeated() {
    if (this.active && this.step === 4 && this._pendingStep === 0) {
      this._advanceTo(5);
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
    this._step3MissingHard = false;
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

    if (this._warnHintTimer > 0) {
      this._warnHintTimer = Math.max(0, this._warnHintTimer - rawDelta);
      if (this._warnHintTimer <= 0 && !this._step3MissingHard) {
        const def = TUTORIAL_STEPS[Math.max(0, Math.min(3, this.step - 1))];
        this.hud.setTutorialSubhint(def.subhint.replace(/&amp;/g, '&'), false);
      }
    }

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
        this._throwTimer = this.step === 3 ? 0.8 : 0.45;
        this._step3MissingHard = false;
        // Unlock knockout strictly on Step 4 (invulnerable on Steps 1–3!)
        if (this.practiceThug) {
          this.practiceThug.tutorialProtected = this.step < 4;
        }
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

    // Practice Thug flinch decay & always turns smoothly to face player!
    const pPos = player.getPosition();
    const tPos = this.practiceThug.root.position;
    if (!this.practiceThug.isEliminated() && !this.practiceThug.isStunned()) {
      this.practiceThug.root.rotation.y = Math.atan2(pPos.x - tPos.x, pPos.z - tPos.z);
      if (this.practiceThug._flinchTimer > 0) {
        this.practiceThug._flinchTimer = Math.max(0, this.practiceThug._flinchTimer - rawDelta);
        this.practiceThug._bodyPivot.rotation.x = -0.34 * (this.practiceThug._flinchTimer / 0.3);
        this.practiceThug._flashMat.opacity = (this.practiceThug._flinchTimer / 0.3) * 0.72;
      } else {
        this.practiceThug._bodyPivot.rotation.x = 0;
        this.practiceThug._flashMat.opacity = 0;
      }
    }

    const holdingHard = player.isHoldingHardTomato();

    // Case 1: In Step 3, detect if player threw / dunked / lost the Hard Tomato!
    if (this.step === 3 && this._pendingStep === 0) {
      if (!holdingHard && !this._step3MissingHard) {
        this._step3MissingHard = true;
        this._throwTimer = 0.65;
        this.hud.setTutorialSubhint(
          'You threw it! Catch the next glowing HARD TOMATO [L-CLICK], then press [Q] to EAT!',
          true
        );
      } else if (holdingHard && this._step3MissingHard) {
        this._step3MissingHard = false;
        this.hud.setTutorialSubhint('Got it! Press [Q] to EAT the Hard Tomato -> TOMA-RUSH!!', false);
      }
    }

    // Step 4 completion trigger: any KO or stun on Practice Thug finishes tutorial!
    if (this.step === 4 && (this.practiceThug.isEliminated() || this.practiceThug.isStunned())) {
      this.notifyPracticeThugDefeated();
      return;
    }

    // Lob slow, forgiving Hard Tomatoes (~17 u/s, 0 dmg):
    // - Step 2: every 2.4s whenever not holding a Hard Tomato
    // - Step 3: every 2.0s ONLY if player threw/lost the Hard Tomato!
    // - Step 4: anti-softlock every 2.2s if not rushing & empty-handed
    const shouldLob =
      (this.step === 2 && !holdingHard) ||
      (this.step === 3 && !holdingHard) ||
      (this.step === 4 && !player.isRushing && !player.hasTomato);

    if (shouldLob && !this.practiceThug.isEliminated() && !this.practiceThug.isStunned()) {
      this._throwTimer -= rawDelta;
      if (this._throwTimer <= 0) {
        this._throwTimer = this.step === 3 ? 2.0 : 2.4;
        const origin = new THREE.Vector3(tPos.x, 2.3, tPos.z);
        const dist = origin.distanceTo(pPos);
        const flightTime = Math.max(0.55, Math.min(1.8, dist / 17.0)); // Extra-readable 17 u/s arc!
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
