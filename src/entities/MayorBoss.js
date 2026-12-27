import * as THREE from 'three';
import { BOSS } from '../config/constants.js';
import { Thug } from './Thug.js';

/**
 * Corrupt Mayor Boss: EL ALCALDE LIMPIO in his faster Water-Sweeper Bus (Phase 4 Surgical):
 * - Speed: 6.2 u/s (Stage 1) -> 8.0 u/s (Stage 2)!
 * - Seamless advanceToStage2() preserves Mayor's EXACT remaining HP from Stage 1!
 * - Smooth Megabonk pixel-art WATER ANIMATION:
 *   * Scrolling 32x32 NearestFilter water jet ribbons from front nozzles & rooftop cannon
 *   * High-RPM front cyan sweeper rollers
 *   * Lush continuous parabolic spray of smooth-scaling pixel water cubes & foam puffs
 *   * Bright scrolling cyan-white WET FOAM SCRUB LINE skimming right along the road edge!
 */
export class MayorBoss {
  constructor(scene, textures, turf, projectiles, stageLevel = 1) {
    this.scene = scene;
    this.textures = textures;
    this.turf = turf;
    this.projectiles = projectiles;

    this.stageLevel = stageLevel;
    this.maxHp = BOSS.BASE_HP;
    this.hp = this.maxHp;
    this.speed = stageLevel >= 2 ? BOSS.SPEED_STAGE_2 : BOSS.SPEED_STAGE_1;
    this.pos = new THREE.Vector3(0, 0, BOSS.START_Z);
    this.defeated = false;
    this.escaped = false;
    this._staggerTimer = 0;
    this._hitFlashTimer = 0;
    this._telegraphTimer = 0;
    this._mayorAnimAccum = 0;
    this._mayorAnimTime = 0;
    this._pendingAttackKind = 'none';
    this._attackTimer = 2.4;
    this._spawnedReinforcements = false;
    this._sprayTimer = 0;
    this._waveTime = 0;

    this.root = new THREE.Group();
    this.root.name = 'MayorWaterSweeperBus';
    this.root.position.copy(this.pos);

    this._brushMeshes = [];
    this._sirenLights = [];
    this._splatterDots = [];
    this._waterJets = [];
    this._sprayParticles = [];
    this.guards = [];
    this.colliders = [];

    this._sprayGroup = new THREE.Group();
    this._sprayGroup.name = 'BusWaterSpray';
    this._sprayGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    this._sprayCyanMat = new THREE.MeshBasicMaterial({ color: 0x2ce8f5, transparent: true, opacity: 0.9 });
    this._sprayWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
    this.scene.add(this._sprayGroup);

    this._buildBusModel();
    this._buildAnimatedWater();
    this._buildMayorModel();
    this._buildMovingColliders();
    this._spawnGuards(3);

    this.scene.add(this.root);
  }

  _buildBusModel() {
    const whiteMat = new THREE.MeshStandardMaterial({ map: this.textures.busWhite, flatShading: true, roughness: 0.55 });
    const navyMat = new THREE.MeshStandardMaterial({ map: this.textures.busNavy, flatShading: true, roughness: 0.6 });
    const cyanMat = new THREE.MeshStandardMaterial({ map: this.textures.busBrushCyan, flatShading: true, roughness: 0.4 });
    const glassMat = new THREE.MeshBasicMaterial({ color: 0x62d0ff });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e1d24, flatShading: true, roughness: 0.9 });
    const goldMat = new THREE.MeshStandardMaterial({ map: this.textures.goldTrim, flatShading: true, roughness: 0.35 });
    const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff7b8 });

    const lower = new THREE.Mesh(new THREE.BoxGeometry(9.0, 2.0, 16.0), navyMat);
    lower.position.set(0, 1.5, 0);
    lower.castShadow = true;
    lower.receiveShadow = true;
    this.root.add(lower);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.2, 15.2), whiteMat);
    cabin.position.set(0, 3.9, 0.2);
    cabin.castShadow = true;
    cabin.receiveShadow = true;
    this.root.add(cabin);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.7, 0.25), glassMat);
    windshield.position.set(0, 4.15, -7.42);
    this.root.add(windshield);

    for (const sx of [-4.45, 4.45]) {
      for (const wz of [-4.2, -0.8, 2.6, 5.4]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.3, 2.2), glassMat);
        win.position.set(sx, 4.05, wz);
        this.root.add(win);
      }
    }

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(9.06, 0.35, 15.4), goldMat);
    stripe.position.set(0, 2.55, 0.2);
    this.root.add(stripe);

    for (const hx of [-3.1, 3.1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 0.2), headlightMat);
      hl.position.set(hx, 1.55, -8.05);
      this.root.add(hl);
    }

    // Rear climbable step, red brake lights & bold golden climb ladder!
    const rearStep = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.45, 1.8), navyMat);
    rearStep.position.set(0, 2.1, 8.7);
    this.root.add(rearStep);
    for (const rx of [-3.3, 3.3]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.22), new THREE.MeshBasicMaterial({ color: 0xff2a2a }));
      tail.position.set(rx, 1.6, 8.05);
      this.root.add(tail);
    }
    for (const lx of [-0.95, 0.95]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.8, 0.2), goldMat);
      rail.position.set(lx, 3.85, 7.92);
      this.root.add(rail);
    }
    for (let ly = 2.6; ly <= 5.2; ly += 0.65) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.18), goldMat);
      rung.position.set(0, ly, 7.92);
      this.root.add(rung);
    }

    // 6 rubber wheels
    const wheelGeo = new THREE.CylinderGeometry(1.05, 1.05, 0.9, 8);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const sx of [-4.5, 4.5]) {
      for (const wz of [-5.2, 0.6, 5.4]) {
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.position.set(sx, 1.05, wz);
        this.root.add(w);
      }
    }

    // Giant HIGH-RPM rotating cyan cylindrical front sweeper brushes
    const brushGeo = new THREE.CylinderGeometry(0.98, 0.98, 4.8, 10);
    brushGeo.rotateZ(Math.PI / 2);
    for (const bx of [-2.8, 2.8]) {
      const brush = new THREE.Mesh(brushGeo, cyanMat);
      brush.position.set(bx, 0.98, -8.55);
      this.root.add(brush);
      this._brushMeshes.push(brush);
    }

    // Roof railing & sirens
    const railMat = new THREE.MeshStandardMaterial({ color: 0xf6c445, flatShading: true });
    for (const rx of [-4.2, 4.2]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9, 14.4), railMat);
      sideRail.position.set(rx, 5.95, 0.2);
      this.root.add(sideRail);
    }
    for (const sx of [-3.4, 3.4]) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x00e1ff });
      const siren = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.7), mat);
      siren.position.set(sx, 5.95, -6.4);
      this.root.add(siren);
      this._sirenLights.push(mat);
    }

    const podium = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.25, 1.1), navyMat);
    podium.position.set(0, 6.12, -3.5);
    this.root.add(podium);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 0.2), goldMat);
    crest.position.set(0, 6.2, -4.1);
    this.root.add(crest);
  }

  _buildAnimatedWater() {
    // 1. Scrolling 32x32 NearestFilter pixel water stream texture (UV scrolled at 60 FPS!)
    this._streamTex = this.textures.repeat(this.textures.waterStream, 2, 3);
    this._streamMat = new THREE.MeshBasicMaterial({
      map: this._streamTex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Wide front sweeper nozzle water jet sheets pouring forward onto road
    for (const jx of [-3.2, 0, 3.2]) {
      const jetGeo = new THREE.PlaneGeometry(2.9, 5.6);
      const jet = new THREE.Mesh(jetGeo, this._streamMat);
      jet.position.set(jx, 0.68, -10.8);
      jet.rotation.x = -Math.PI / 2 + 0.24;
      this.root.add(jet);
      this._waterJets.push({ mesh: jet, baseW: 1.0, phase: jx });
    }

    // Twin angled side water curtain jets flanking front bumper
    for (const sx of [-1, 1]) {
      const sideJet = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.6), this._streamMat);
      sideJet.position.set(sx * 5.2, 0.8, -9.8);
      sideJet.rotation.set(-Math.PI / 2 + 0.2, sx * 0.4, 0);
      this.root.add(sideJet);
      this._waterJets.push({ mesh: sideJet, baseW: 1.0, phase: sx * 2.1 });
    }

    // 2. Rooftop Water Cannon jet ribbon arcing from Mayor's front podium!
    this._cannonJet = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.72, 6.5, 6, 1, true), this._streamMat);
    this._cannonJet.rotation.x = Math.PI / 2 - 0.35;
    this._cannonJet.position.set(0, 5.1, -7.2);
    this.root.add(this._cannonJet);

    // 3. Wet Foam Scrub Line skimming smoothly right across road at front sweeper edge (y = 0.06)!
    this._foamTex = this.textures.repeat(this.textures.waterFoam, 4, 1);
    this._foamMat = new THREE.MeshBasicMaterial({
      map: this._foamTex,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });
    this._foamRibbon = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 2.8), this._foamMat);
    this._foamRibbon.rotation.x = -Math.PI / 2;
    this._foamRibbon.position.set(0, 0.065, -9.6);
    this.root.add(this._foamRibbon);
  }

  _buildMayorModel() {
    this._mayorGroup = new THREE.Group();
    this._mayorGroup.position.set(0, 5.5, -2.0);
    // Start facing +Z (toward the player behind the bus!) so face, mustache & suit show on frame 1!
    this._mayorGroup.rotation.y = Math.PI;

    // Crisp 32x32 NearestFilter Megabonk Mayor Boss materials
    this._mayorSuitMat = new THREE.MeshStandardMaterial({ map: this.textures.mayorSuit, flatShading: true, roughness: 0.62 });
    this._mayorWhitePlainMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, flatShading: true, roughness: 0.68 });
    const sleeveMat = new THREE.MeshStandardMaterial({ map: this.textures.mayorSleeve, flatShading: true, roughness: 0.64 });
    const sashMat = new THREE.MeshStandardMaterial({ map: this.textures.mayorSash, flatShading: true, roughness: 0.58 });
    const faceMat = new THREE.MeshStandardMaterial({ map: this.textures.mayorFace, flatShading: true, roughness: 0.72 });
    const skinPlainMat = new THREE.MeshStandardMaterial({ color: 0xf4c7a4, flatShading: true, roughness: 0.74 });
    const hairMat = new THREE.MeshStandardMaterial({ map: this.textures.mayorHair, flatShading: true, roughness: 0.75 });
    const whiteStacheMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, flatShading: true, roughness: 0.8 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, flatShading: true, roughness: 0.45 });
    const goldMat = new THREE.MeshStandardMaterial({ map: this.textures.goldTrim, flatShading: true, roughness: 0.3 });
    const megaphoneMat = new THREE.MeshStandardMaterial({ map: this.textures.mayorMegaphone, flatShading: true, roughness: 0.4 });
    const navyMat = new THREE.MeshStandardMaterial({ map: this.textures.busNavy, flatShading: true, roughness: 0.55 });

    // Hip-pivoted LEFT & RIGHT LEGS with polished dark dress shoes
    this._mayorLeftLeg = new THREE.Group();
    this._mayorLeftLeg.position.set(-0.38, 1.0, 0);
    const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.84, 0.46), this._mayorWhitePlainMat);
    lLeg.position.set(0, -0.42, 0);
    this._mayorLeftLeg.add(lLeg);
    const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.62), shoeMat);
    lShoe.position.set(0, -0.89, -0.08);
    this._mayorLeftLeg.add(lShoe);
    this._mayorGroup.add(this._mayorLeftLeg);

    this._mayorRightLeg = new THREE.Group();
    this._mayorRightLeg.position.set(0.38, 1.0, 0);
    const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.84, 0.46), this._mayorWhitePlainMat);
    rLeg.position.set(0, -0.42, 0);
    this._mayorRightLeg.add(rLeg);
    const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.62), shoeMat);
    rShoe.position.set(0, -0.89, -0.08);
    this._mayorRightLeg.add(rShoe);
    this._mayorGroup.add(this._mayorRightLeg);

    // Articulated TORSO pivot (front face is local -Z -> face index 5!)
    this._mayorTorso = new THREE.Group();
    this._mayorTorso.position.set(0, 1.0, 0);
    this._mayorGroup.add(this._mayorTorso);

    const torsoMats = [
      this._mayorWhitePlainMat, // +X
      this._mayorWhitePlainMat, // -X
      this._mayorWhitePlainMat, // +Y
      this._mayorWhitePlainMat, // -Y
      this._mayorWhitePlainMat, // +Z (back)
      this._mayorSuitMat,       // -Z (front: double-breasted gold buttons + lapels!)
    ];
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.62, 0.9), torsoMats);
    torso.position.y = 0.81;
    torso.castShadow = true;
    this._mayorTorso.add(torso);

    // Broad tailored shoulder epaulets
    for (const sx of [-0.62, 0.62]) {
      const epaulet = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.88), goldMat);
      epaulet.position.set(sx, 1.64, 0);
      this._mayorTorso.add(epaulet);
    }

    // Vibrant crimson-and-gold diagonal municipal sash across chest
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.82, 0.96), sashMat);
    sash.position.set(0, 0.82, 0);
    sash.rotation.z = 0.56;
    this._mayorTorso.add(sash);

    // Articulated HEAD pivot (face strictly on -Z face index 5!)
    this._mayorHead = new THREE.Group();
    this._mayorHead.position.set(0, 1.68, 0);
    const headMats = [skinPlainMat, skinPlainMat, hairMat, skinPlainMat, hairMat, faceMat];
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.94, 0.92), headMats);
    head.position.y = 0.47;
    head.castShadow = true;
    this._mayorHead.add(head);

    // Slicked-back silver-gray pixel pompadour hair
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.36, 1.02), hairMat);
    hairTop.position.set(0, 1.02, 0.04);
    this._mayorHead.add(hairTop);
    const hairWave = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.24, 0.38), hairMat);
    hairWave.position.set(0, 1.12, -0.32);
    this._mayorHead.add(hairWave);

    // Bold 3D white handlebar mustache + curled tips!
    const stacheCenter = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 0.18), whiteStacheMat);
    stacheCenter.position.set(0, 0.28, -0.51);
    this._mayorHead.add(stacheCenter);
    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.16), whiteStacheMat);
      tip.position.set(side * 0.46, 0.34, -0.5);
      tip.rotation.z = side * -0.45;
      this._mayorHead.add(tip);
    }

    // Furrowed angry eyebrows sticking slightly out
    for (const side of [-1, 1]) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.12), hairMat);
      brow.position.set(side * 0.24, 0.72, -0.49);
      brow.rotation.z = side * -0.28;
      this._mayorHead.add(brow);
    }
    this._mayorTorso.add(this._mayorHead);

    // Articulated LEFT ARM (gesturing / flailing)
    this._mayorLeftArm = new THREE.Group();
    this._mayorLeftArm.position.set(-1.02, 1.46, 0);
    const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.04, 0.42), sleeveMat);
    lArm.position.set(0, -0.48, 0);
    this._mayorLeftArm.add(lArm);
    const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.36), skinPlainMat);
    lHand.position.set(0, -1.06, 0);
    this._mayorLeftArm.add(lHand);
    this._mayorTorso.add(this._mayorLeftArm);

    // Articulated RIGHT ARM holding detailed gold-and-navy MEGAPHONE / SOAP-CANNON!
    this._mayorRightArm = new THREE.Group();
    this._mayorRightArm.position.set(1.02, 1.46, 0);
    const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.04, 0.42), sleeveMat);
    rArm.position.set(0, -0.48, 0);
    this._mayorRightArm.add(rArm);
    const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.36), skinPlainMat);
    rHand.position.set(0, -1.06, 0);
    this._mayorRightArm.add(rHand);

    this._megaphone = new THREE.Group();
    this._megaphone.position.set(0.05, -1.16, -0.42);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.16, 0.92, 8), megaphoneMat);
    bell.rotation.x = Math.PI / 2;
    this._megaphone.add(bell);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 5, 8), navyMat);
    rim.position.z = -0.44;
    this._megaphone.add(rim);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.16), navyMat);
    handle.position.set(0, -0.22, 0.12);
    this._megaphone.add(handle);
    this._mayorRightArm.add(this._megaphone);
    this._mayorTorso.add(this._mayorRightArm);

    // Clean transparent pixel-art red tomato splat decals stamped onto the Mayor's white suit!
    const splatMat = new THREE.MeshBasicMaterial({
      map: this.textures.mayorSplatDecal,
      transparent: true,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
    });
    const splatGeo = new THREE.PlaneGeometry(0.68, 0.68);
    for (const [sx, sy, sz, rotZ] of [
      [0.36, 0.95, -0.48, 0.2], [-0.42, 0.62, -0.48, -0.4], [0.1, 1.15, 0.48, 0.6],
      [-0.25, 2.05, -0.48, 0.1], [0.46, 0.55, 0.48, -0.3], [-0.36, 1.0, 0.48, 0.5],
      [0.02, 0.55, -0.48, -0.2], [0.3, 2.02, 0.48, 0.3],
    ]) {
      const decal = new THREE.Mesh(splatGeo, splatMat);
      decal.position.set(sx, sy, sz);
      decal.rotation.z = rotZ;
      decal.visible = false;
      this._mayorTorso.add(decal);
      this._splatterDots.push(decal);
    }

    this.root.add(this._mayorGroup);
  }

  _buildMovingColliders() {
    this._bodyCol = { minX: 0, maxX: 0, minY: 0, maxY: BOSS.BUS_HEIGHT, minZ: 0, maxZ: 0, type: 'solid', active: true, moveDeltaZ: 0 };
    this._stepCol = { minX: 0, maxX: 0, minY: 0, maxY: 2.35, minZ: 0, maxZ: 0, type: 'solid', active: true, moveDeltaZ: 0 };
    this.colliders = [this._bodyCol, this._stepCol];
    this._syncColliders(0);
  }

  _syncColliders(dz) {
    this._bodyCol.minX = this.pos.x - 4.55;
    this._bodyCol.maxX = this.pos.x + 4.55;
    this._bodyCol.minZ = this.pos.z - 7.8;
    this._bodyCol.maxZ = this.pos.z + 7.8;
    this._bodyCol.moveDeltaZ = dz;
    this._stepCol.minX = this.pos.x - 3.6;
    this._stepCol.maxX = this.pos.x + 3.6;
    this._stepCol.minZ = this.pos.z + 7.8;
    this._stepCol.maxZ = this.pos.z + 9.6;
    this._stepCol.moveDeltaZ = dz;
  }

  _spawnGuards(count) {
    const offsets = [
      new THREE.Vector3(-2.8, 5.5, 2.2),
      new THREE.Vector3(2.8, 5.5, 2.2),
      new THREE.Vector3(0.0, 5.5, 5.8),
      new THREE.Vector3(-2.5, 5.5, 5.8),
    ];
    for (let i = 0; i < count; i++) {
      const off = offsets[i % offsets.length];
      this.guards.push(new Thug(this.scene, this.textures, new THREE.Vector3(this.pos.x + off.x, off.y, this.pos.z + off.z), 100 + this.guards.length, { isBodyguard: true, busOffset: off }));
    }
  }

  _emitSmoothWaterSpray(worldDelta) {
    this._sprayTimer -= worldDelta;
    if (this._sprayTimer <= 0) {
      this._sprayTimer = 0.022;
      for (let i = 0; i < 2; i++) {
        if (this._sprayParticles.length >= 90) break;
        const isFoam = Math.random() > 0.45;
        const mesh = new THREE.Mesh(this._sprayGeo, isFoam ? this._sprayWhiteMat : this._sprayCyanMat);
        mesh.position.set(this.pos.x + (Math.random() - 0.5) * 10.2, 0.55 + Math.random() * 0.45, this.pos.z - 8.9);
        const vel = new THREE.Vector3((Math.random() - 0.5) * 4.5, 3.2 + Math.random() * 3.8, -this.speed - 5.0 - Math.random() * 4.0);
        this._sprayGroup.add(mesh);
        this._sprayParticles.push({ mesh, vel, life: 0.42 + Math.random() * 0.24, maxLife: 0.66 });
      }
    }

    // Smooth parabolic arc + smooth scale-up and fade-out (no harsh popping!)
    for (let i = this._sprayParticles.length - 1; i >= 0; i--) {
      const p = this._sprayParticles[i];
      p.life -= worldDelta;
      if (p.life <= 0) {
        this._sprayGroup.remove(p.mesh);
        this._sprayParticles.splice(i, 1);
        continue;
      }
      p.vel.y -= 14.0 * worldDelta;
      p.mesh.position.addScaledVector(p.vel, worldDelta);
      if (p.mesh.position.y < 0.14) { p.mesh.position.y = 0.14; p.vel.y *= -0.2; }
      const u = 1 - p.life / p.maxLife; // 0 -> 1
      const scale = u < 0.35 ? 0.5 + u * 2.8 : Math.max(0.1, 1.48 * (1 - (u - 0.35) / 0.65));
      p.mesh.scale.setScalar(scale);
    }
  }

  getMayorWorldPos(out = new THREE.Vector3()) {
    return out.set(this.pos.x, this.pos.y + 7.5, this.pos.z - 2.0);
  }

  getProgressRatio() {
    return Math.max(0, Math.min(1, (BOSS.START_Z - this.pos.z) / (BOSS.START_Z - BOSS.ESCAPE_Z)));
  }

  takeDamage(amount, stagger = false) {
    if (this.defeated) return false;
    this.hp = Math.max(0, this.hp - amount);
    this._hitFlashTimer = 0.16;
    if (stagger) this._staggerTimer = BOSS.STAGGER_DURATION;
    const targetSplats = Math.floor((1 - this.hp / this.maxHp) * this._splatterDots.length);
    for (let i = 0; i < targetSplats; i++) this._splatterDots[i].visible = true;
    if (!this._spawnedReinforcements && this.hp <= this.maxHp * 0.5 && this.hp > 0) {
      this._spawnedReinforcements = true;
      this._spawnGuards(2);
    }
    if (this.hp <= 0) {
      this.defeated = true;
      this.turf.paintSplat(this.pos.x, this.pos.z, 9.5);
      this.turf.spawnDroplets(this.pos.x, 6.0, this.pos.z, 45, 13.0, 'red');
      for (const g of this.guards) if (!g.isEliminated()) g.eliminate({ x: (Math.random() - 0.5) * 2, z: -1 });
      return true;
    }
    return false;
  }

  /** Seamless Stage 1 -> Stage 2 carryover: PRESERVES exact remaining Mayor HP! */
  advanceToStage2() {
    this.stageLevel = 2;
    this.speed = BOSS.SPEED_STAGE_2;
    this.pos.set(0, 0, BOSS.START_Z);
    this.root.position.copy(this.pos);
    this._mayorGroup.rotation.set(0, Math.PI, 0);
    this.escaped = false;
    this._staggerTimer = 0;
    this._attackTimer = 1.8;
    this._syncColliders(0);
    for (const g of this.guards) g.dispose();
    this.guards.length = 0;
    this._spawnGuards(4); // Fresh full Stage 2 elite rooftop squad!
  }

  update(worldDelta, rawDelta, playerPos, playerVel, stageLevel, allColliders, onWaterWave) {
    // Silky 60 FPS scrolling UV water streams & wet foam scrub line!
    this._waveTime += rawDelta;
    this._streamTex.offset.y -= rawDelta * 3.4;
    this._streamTex.offset.x = Math.sin(this._waveTime * 4.0) * 0.08;
    this._foamTex.offset.x += rawDelta * 1.4;
    this._foamTex.offset.y = Math.sin(this._waveTime * 6.5) * 0.06;
    for (const j of this._waterJets) {
      j.mesh.scale.x = 1 + Math.sin(this._waveTime * 8.5 + j.phase) * 0.08;
    }
    if (this._cannonJet) {
      const s = 0.92 + Math.sin(this._waveTime * 10) * 0.1;
      this._cannonJet.scale.set(s, 1, s);
    }

    if (worldDelta <= 0 || this.defeated || this.escaped) return;

    const moveZ = -this.speed * worldDelta;
    this.pos.z += moveZ;
    this.root.position.copy(this.pos);
    this._syncColliders(moveZ);

    if (this.pos.z <= BOSS.ESCAPE_Z) {
      this.escaped = true;
      return;
    }

    // High-RPM rotating cyan front sweeper rollers + smooth parabolic spray!
    for (const brush of this._brushMeshes) brush.rotation.x += worldDelta * 16.5;
    const blink = Math.sin(performance.now() * 0.015) > 0;
    this._sirenLights[0].color.setHex(blink ? 0x00f0ff : 0x1e3a6e);
    this._sirenLights[1].color.setHex(blink ? 0x1e3a6e : 0x00f0ff);

    this.turf.eraseRect(this.pos.x, this.pos.z - 8.5, 12.6, 5.4);
    this._emitSmoothWaterSpray(worldDelta);

    if (this._hitFlashTimer > 0) {
      this._hitFlashTimer = Math.max(0, this._hitFlashTimer - worldDelta);
      const tint = this._hitFlashTimer > 0 ? 0xff4742 : 0xffffff;
      this._mayorSuitMat.color.setHex(tint);
      this._mayorWhitePlainMat.color.setHex(this._hitFlashTimer > 0 ? 0xff4742 : 0xf4f7fb);
    }

    for (const g of this.guards) {
      g.update(worldDelta, playerPos, playerVel, this.projectiles, stageLevel, this.pos, allColliders);
    }

    // Crisp ~9 FPS stepped Megabonk animations for El Alcalde Limpio!
    this._mayorAnimTime += worldDelta;
    this._mayorAnimAccum += worldDelta;
    const stepReady = this._mayorAnimAccum >= 1 / 9;
    if (stepReady) this._mayorAnimAccum %= 1 / 9;

    if (this._staggerTimer > 0) {
      this._staggerTimer = Math.max(0, this._staggerTimer - worldDelta);
      if (stepReady) {
        // Hilarious arms-flailing stagger when Slam-Dunked!
        const flail = Math.floor(this._mayorAnimTime * 11) % 2 === 0 ? 1 : -1;
        this._mayorGroup.rotation.z = flail * 0.24;
        this._mayorTorso.rotation.set(-0.26, flail * 0.3, 0);
        this._mayorLeftArm.rotation.set(-2.6, 0, flail * 0.55);
        this._mayorRightArm.rotation.set(-2.4, 0, -flail * 0.55);
        this._mayorLeftLeg.rotation.x = flail * 0.45;
        this._mayorRightLeg.rotation.x = -flail * 0.45;
      }
      return;
    }
    this._mayorGroup.rotation.z = 0;

    const mPos = this.getMayorWorldPos();
    const dx = playerPos.x - mPos.x, dz = playerPos.z - mPos.z;
    const dist = Math.hypot(dx, dz);
    this._mayorGroup.rotation.y = Math.atan2(-dx, -dz);

    // Handle dramatic arm-raise telegraph before firing Water Cannon / Tri-Soap-Bombs!
    if (this._telegraphTimer > 0) {
      this._telegraphTimer -= worldDelta;
      if (stepReady) {
        const pulse = Math.floor(this._mayorAnimTime * 12) % 2 === 0;
        this._mayorTorso.rotation.set(pulse ? -0.18 : -0.06, 0, 0);
        this._mayorLeftArm.rotation.set(-2.65, 0, 0.35);
        this._mayorRightArm.rotation.set(-2.75, 0, -0.35);
        this._mayorHead.rotation.x = -0.18;
      }
      if (this._telegraphTimer <= 0) {
        if (this._pendingAttackKind === 'bombs') {
          for (const spreadX of [-5.5, 0, 5.5]) {
            const tx = playerPos.x + spreadX - mPos.x;
            const tz = playerPos.z - mPos.z;
            const t = Math.max(0.45, Math.min(2.4, dist / 32));
            this.projectiles.spawnSoapBomb(mPos, new THREE.Vector3(tx / t, (playerPos.y - mPos.y + 0.5 * 11.2 * t * t) / t, tz / t));
          }
        } else {
          this.turf.eraseRect(this.pos.x, this.pos.z - 14, 18, 12);
          this.turf.spawnDroplets(this.pos.x, 2.8, this.pos.z - 8.5, 22, 10.0, 'wet');
          if (onWaterWave && dist < 24) onWaterWave(mPos);
        }
        this._pendingAttackKind = 'none';
      }
      return;
    }

    // Snappy flinch recoil on hit OR arrogant megaphone-pointing taunt idle!
    if (stepReady) {
      if (this._hitFlashTimer > 0.02) {
        this._mayorTorso.rotation.set(-0.32, 0.25, 0);
        this._mayorHead.rotation.x = -0.25;
        this._mayorLeftArm.rotation.set(-1.1, 0, 0.6);
        this._mayorRightArm.rotation.set(-0.9, 0, -0.5);
      } else {
        const beat = Math.floor(this._mayorAnimTime * 3.0) % 2 === 0;
        this._mayorTorso.rotation.set(beat ? 0.06 : -0.02, beat ? 0.14 : -0.14, 0);
        this._mayorHead.rotation.set(0, beat ? -0.12 : 0.12, 0);
        this._mayorLeftArm.rotation.set(beat ? -0.45 : 0.2, 0, 0.22);
        this._mayorRightArm.rotation.set(beat ? -1.65 : -1.35, 0, -0.1); // Arrogant megaphone point!
        this._mayorLeftLeg.rotation.x = 0;
        this._mayorRightLeg.rotation.x = 0;
      }
    }

    if (dist < 110) {
      this._attackTimer -= worldDelta;
      if (this._attackTimer <= 0) {
        this._attackTimer = stageLevel >= 2 ? 2.2 : 3.1;
        this._pendingAttackKind = Math.random() < 0.55 ? 'bombs' : 'wave';
        this._telegraphTimer = 0.52;
      }
    }
  }

  reset(stageLevel = 1) {
    this.stageLevel = stageLevel;
    this.maxHp = BOSS.BASE_HP;
    this.hp = this.maxHp;
    this.speed = stageLevel >= 2 ? BOSS.SPEED_STAGE_2 : BOSS.SPEED_STAGE_1;
    this.pos.set(0, 0, BOSS.START_Z);
    this.root.position.copy(this.pos);
    this._mayorGroup.rotation.set(0, Math.PI, 0);
    this.defeated = false;
    this.escaped = false;
    this._staggerTimer = 0;
    this._hitFlashTimer = 0;
    this._telegraphTimer = 0;
    this._mayorAnimAccum = 0;
    this._mayorAnimTime = 0;
    this._pendingAttackKind = 'none';
    this._attackTimer = 2.4;
    this._spawnedReinforcements = false;
    for (const d of this._splatterDots) d.visible = false;
    for (const p of this._sprayParticles) this._sprayGroup.remove(p.mesh);
    this._sprayParticles.length = 0;
    this._syncColliders(0);
    for (const g of this.guards) g.dispose();
    this.guards.length = 0;
    this._spawnGuards(3);
  }

  dispose() {
    for (const g of this.guards) g.dispose();
    for (const p of this._sprayParticles) this._sprayGroup.remove(p.mesh);
    this.scene.remove(this._sprayGroup);
    this.scene.remove(this.root);
  }
}
