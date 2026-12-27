import * as THREE from 'three';
import { ARENA, PROJECTILES } from '../config/constants.js';

/**
 * Visible Sidewalk Festival Civilian NPC (Phase 4):
 * 44+ revelers lining BOTH left & right sidewalks down the 750-unit street.
 * Every civilian within 85 units of the player actively lobs harmless
 * NORMAL SQUEEZED TOMATOES onto the street every 2.0-4.0s (radius = 2.8).
 */
export class Civilian {
  constructor(scene, textures, pos, index = 0) {
    this.scene = scene;
    this.textures = textures;
    this.index = index;
    const clampedX = Math.max(ARENA.MIN_PLAYABLE_X + 0.3, Math.min(ARENA.MAX_PLAYABLE_X - 0.3, pos.x));
    const clampedZ = Math.max(ARENA.MIN_PLAYABLE_Z + 2.0, Math.min(ARENA.MAX_PLAYABLE_Z - 2.0, pos.z));
    this.basePos = new THREE.Vector3(clampedX, pos.y, clampedZ);

    this.root = new THREE.Group();
    this.root.name = `FestivalCivilian_${index}`;
    this.root.position.copy(this.basePos);
    this.root.rotation.y = pos.x >= 0 ? -Math.PI / 2 : Math.PI / 2;

    this._bodyPivot = new THREE.Group();
    this.root.add(this._bodyPivot);

    this._stepTime = index * 1.37;
    this._animAccum = 0;
    this._throwTimer = 0.8 + (index % 5) * 0.55 + Math.random() * 1.6;
    this._throwPoseTimer = 0;

    this._buildModel();
    this.scene.add(this.root);
  }

  _buildModel() {
    const shirtMat = new THREE.MeshStandardMaterial({ map: this.textures.civShirt, flatShading: true, roughness: 0.85 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: this.index % 2 === 0 ? 0x3b66a8 : 0x5c4738, flatShading: true, roughness: 0.9 });
    const skinMat = new THREE.MeshStandardMaterial({ map: this.textures.handSkin, flatShading: true, roughness: 0.78 });
    const bandanaMat = new THREE.MeshStandardMaterial({ map: this.textures.bandanaRed, flatShading: true, roughness: 0.72 });

    const legGeo = new THREE.BoxGeometry(0.28, 0.8, 0.28);
    for (const lx of [-0.17, 0.17]) {
      const leg = new THREE.Mesh(legGeo, pantsMat);
      leg.position.set(lx, 0.4, 0);
      this._bodyPivot.add(leg);
    }

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.92, 0.46), shirtMat);
    torso.position.set(0, 1.24, 0);
    this._bodyPivot.add(torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.48), skinMat);
    head.position.set(0, 1.96, 0);
    this._bodyPivot.add(head);

    const bandana = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.17, 0.54), bandanaMat);
    bandana.position.set(0, 2.13, 0);
    this._bodyPivot.add(bandana);

    // Bright red neck scarf for instant readability along sidewalks
    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.52), bandanaMat);
    scarf.position.set(0, 1.72, 0);
    this._bodyPivot.add(scarf);

    this._leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.76, 0.22), shirtMat);
    this._leftArm.position.set(-0.54, 1.44, 0);
    this._leftArm.rotation.x = -2.2;
    this._bodyPivot.add(this._leftArm);

    this._rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.76, 0.22), shirtMat);
    this._rightArm.position.set(0.54, 1.44, 0);
    this._bodyPivot.add(this._rightArm);
  }

  update(worldDelta, playerPos, projectiles) {
    if (worldDelta <= 0) return;
    if (playerPos) {
      const dz = Math.abs(playerPos.z - this.basePos.z);
      if (dz > 95) return; // Cull distant animations for crisp 60 FPS!
      if (dz <= 85) {
        this._throwTimer -= worldDelta;
        if (this._throwTimer <= 0) {
          this._throwTimer = 2.0 + Math.random() * 2.0; // Active street painting every 2-4s!
          this._throwPoseTimer = 0.42;
          this._lobNormalTomato(projectiles);
        }
      }
    }

    this._stepTime += worldDelta;
    if (this._throwPoseTimer > 0) this._throwPoseTimer = Math.max(0, this._throwPoseTimer - worldDelta);

    this._animAccum += worldDelta;
    if (this._animAccum >= 1 / 9) {
      this._animAccum %= 1 / 9;
      const cheer = Math.sin(this._stepTime * 5.6) > 0;
      this._bodyPivot.position.y = cheer ? 0.18 : 0.0;
      this._leftArm.rotation.x = cheer ? -2.75 : -2.0;
      this._rightArm.rotation.x = this._throwPoseTimer > 0 ? -1.05 : cheer ? -2.55 : -0.35;
    }
  }

  _lobNormalTomato(projectiles) {
    const origin = new THREE.Vector3(this.root.position.x, this.root.position.y + 1.95, this.root.position.z);
    // Aim directly onto playable street lanes X in [-9.5, +9.5]
    const targetX = (Math.random() - 0.5) * 19.0;
    const targetZ = this.root.position.z + (Math.random() - 0.5) * 20.0;
    const flightTime = 0.85 + Math.random() * 0.45;
    const vx = (targetX - origin.x) / flightTime;
    const vz = (targetZ - origin.z) / flightTime;
    const vy = (0.0 - origin.y + 0.5 * PROJECTILES.CIV_GRAVITY * flightTime * flightTime) / flightTime;
    projectiles.spawnCivilianTomato(origin, new THREE.Vector3(vx, vy, vz));
  }

  dispose() {
    this.scene.remove(this.root);
  }
}
