import * as THREE from 'three';
import { ARENA, COLORS, PLAYER, PROJECTILES } from '../config/constants.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Expanded 3x longer Spanish festival street (32 x 750, Z: +375 -> -375):
 * - Repeating evolving Spanish districts: Market Cart Strips, 3 Fountain Plazas
 *   (Z = +140, 0, -160), Civic Balconies, elevated scaffolding & frequent
 *   bouncy red-and-white awnings to repeatedly launch onto the Mayor's Bus roof!
 * - Carts hold round bright-red Normal Tomatoes + 15% elongated glowing fiery Chili!
 * - Supports dynamic moving colliders (e.g., Mayor's Bus) cleanly via extraColliders.
 */
export class Arena {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.stageLevel = 1;

    this.group = new THREE.Group();
    this.group.name = 'BunolStreet750';
    this.stagePropsGroup = new THREE.Group();
    this.stagePropsGroup.name = 'StageDynamicProps';

    this.colliders = [];
    this._staticColliders = [];
    this._dynamicColliders = [];
    this._floorMesh = null;
    this._buntingStrings = [];
    this._bouncyAwnings = [];
    this._looseProps = [];
    this._pickableTomatoes = [];
    this._carts = [];
    this._highlightedTomato = null;
    this._motes = null;
    this._escapeGlowMat = null;

    this._tmpCamDir = new THREE.Vector3();
    this._tmpToTom = new THREE.Vector3();

    this._initMaterials();
    this._buildGroundAndSidewalks();
    this._buildStartArch();
    this._buildDistrictTownhouses();
    for (const fz of ARENA.FOUNTAIN_ZS) this._buildFountainAt(fz);
    this._buildCityHallEscapeGate();
    this._buildOverheadBunting();
    this._buildLooseStreetProps();
    this._buildFloatingMotes();

    this.group.add(this.stagePropsGroup);
    this.scene.add(this.group);

    this.buildStage(1);
  }

  _initMaterials() {
    const t = this.textures;
    this.mats = {
      cobbleMain: new THREE.MeshStandardMaterial({ map: t.repeat(t.cobblestone, 12, 260), roughness: 0.92 }),
      cobblePlaza: new THREE.MeshStandardMaterial({ map: t.repeat(t.cobblestone, 18, 16), roughness: 0.9 }),
      sidewalkLong: new THREE.MeshStandardMaterial({ map: t.repeat(t.sidewalk, 2, 160), roughness: 0.88 }),
      sidewalkPlaza: new THREE.MeshStandardMaterial({ map: t.repeat(t.sidewalk, 3, 16), roughness: 0.88 }),
      stuccoCream: new THREE.MeshStandardMaterial({ map: t.repeat(t.stuccoCream, 3, 3), roughness: 0.9 }),
      stuccoOchre: new THREE.MeshStandardMaterial({ map: t.repeat(t.stuccoOchre, 3, 3), roughness: 0.9 }),
      stuccoTerracotta: new THREE.MeshStandardMaterial({ map: t.repeat(t.stuccoTerracotta, 3, 3), roughness: 0.9 }),
      stuccoBlue: new THREE.MeshStandardMaterial({ map: t.repeat(t.stuccoBlue, 3, 3), roughness: 0.9 }),
      roof: new THREE.MeshStandardMaterial({ map: t.repeat(t.roofTile, 5, 2), roughness: 0.82 }),
      wood: new THREE.MeshStandardMaterial({ map: t.repeat(t.woodPlank, 2, 1), roughness: 0.88 }),
      woodDark: new THREE.MeshStandardMaterial({ color: COLORS.WOOD_DARK, roughness: 0.9 }),
      crate: new THREE.MeshStandardMaterial({ map: t.crateSide, roughness: 0.86 }),
      cartWheel: new THREE.MeshStandardMaterial({ map: t.cartWheel, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 }),
      awning: new THREE.MeshStandardMaterial({ map: t.repeat(t.awningStripe, 3, 2), roughness: 0.78, side: THREE.DoubleSide }),
      door: new THREE.MeshStandardMaterial({ map: t.archedDoor, roughness: 0.85 }),
      windows: [
        new THREE.MeshStandardMaterial({ map: t.windowTerracotta, roughness: 0.75 }),
        new THREE.MeshStandardMaterial({ map: t.windowTeal, roughness: 0.75 }),
      ],
      ironBars: new THREE.MeshStandardMaterial({ map: t.repeat(t.ironBars, 3, 1), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.6 }),
      iron: new THREE.MeshStandardMaterial({ color: COLORS.IRON, roughness: 0.55, metalness: 0.5 }),
      stone: new THREE.MeshStandardMaterial({ map: t.repeat(t.stoneFountain, 3, 1), roughness: 0.88 }),
      stoneFlat: new THREE.MeshStandardMaterial({ map: t.repeat(t.stoneFountain, 2, 2), roughness: 0.86 }),
      water: new THREE.MeshStandardMaterial({ map: t.repeat(t.water, 3, 3), roughness: 0.18, transparent: true, opacity: 0.88 }),
      tomatoSoft: new THREE.MeshStandardMaterial({ map: t.tomatoSkin, color: 0xff3329, roughness: 0.78 }),
      tomatoChili: new THREE.MeshStandardMaterial({ map: t.chiliTomatoSkin, color: 0xff6a00, emissive: 0xffa800, emissiveIntensity: 1.05, roughness: 0.3 }),
      tomatoHighlight: new THREE.MeshBasicMaterial({ color: 0xffe566, side: THREE.BackSide }),
      leaf: new THREE.MeshStandardMaterial({ color: 0x45c435, roughness: 0.75 }),
      marble: new THREE.MeshStandardMaterial({ map: t.repeat(t.cityHallMarble, 4, 3), roughness: 0.55 }),
      gold: new THREE.MeshStandardMaterial({ map: t.goldTrim, roughness: 0.35, metalness: 0.45 }),
      banner: new THREE.MeshStandardMaterial({ map: t.welcomeBanner, roughness: 0.75, side: THREE.DoubleSide }),
      flags: [
        new THREE.MeshStandardMaterial({ map: t.flagRed, side: THREE.DoubleSide, roughness: 0.8 }),
        new THREE.MeshStandardMaterial({ map: t.flagGold, side: THREE.DoubleSide, roughness: 0.8 }),
        new THREE.MeshStandardMaterial({ map: t.flagWhite, side: THREE.DoubleSide, roughness: 0.8 }),
      ],
      lanternGlass: new THREE.MeshBasicMaterial({ color: COLORS.LANTERN_GLOW }),
      flowerRed: new THREE.MeshStandardMaterial({ color: COLORS.CRIMSON, roughness: 0.7 }),
      terracottaBox: new THREE.MeshStandardMaterial({ color: COLORS.TERRACOTTA, roughness: 0.84 }),
      rope: new THREE.MeshBasicMaterial({ color: 0x3d2c22 }),
      escapeGlow: new THREE.MeshBasicMaterial({ map: t.repeat(t.glowMarker, 6, 1), transparent: true, opacity: 0.92 }),
    };
    this._escapeGlowMat = this.mats.escapeGlow;
  }

  _addBoxCollider(targetList, cx, cy, cz, w, h, d, type = 'solid', onBounce = undefined) {
    const col = { minX: cx - w / 2, maxX: cx + w / 2, minY: cy - h / 2, maxY: cy + h / 2, minZ: cz - d / 2, maxZ: cz + d / 2, type, onBounce, active: true };
    targetList.push(col);
    this.colliders.push(col);
    return col;
  }

  _isInPlaza(z) {
    for (const fz of ARENA.FOUNTAIN_ZS) {
      if (Math.abs(z - fz) <= ARENA.PLAZA_HALF_LENGTH) return true;
    }
    return false;
  }

  _buildGroundAndSidewalks() {
    this._floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.STREET_WIDTH, ARENA.STREET_LENGTH), this.mats.cobbleMain);
    this._floorMesh.rotation.x = -Math.PI / 2;
    this._floorMesh.receiveShadow = true;
    this.group.add(this._floorMesh);

    // 3 Widened Fountain Plaza cobblestone aprons
    for (const fz of ARENA.FOUNTAIN_ZS) {
      const pf = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.PLAZA_HALF_WIDTH * 2, ARENA.PLAZA_HALF_LENGTH * 2), this.mats.cobblePlaza);
      pf.rotation.x = -Math.PI / 2;
      pf.position.set(0, 0.005, fz);
      pf.receiveShadow = true;
      this.group.add(pf);
    }

    // Build contiguous street/plaza segments along Z = +375 -> -375
    const sortedPlazas = [...ARENA.FOUNTAIN_ZS].sort((a, b) => b - a);
    const segments = [];
    let cursor = ARENA.Z_MAX;
    for (const fz of sortedPlazas) {
      const pTop = fz + ARENA.PLAZA_HALF_LENGTH;
      const pBot = fz - ARENA.PLAZA_HALF_LENGTH;
      if (cursor > pTop) segments.push({ zStart: cursor, zEnd: pTop, wide: false });
      segments.push({ zStart: pTop, zEnd: pBot, wide: true });
      cursor = pBot;
    }
    if (cursor > ARENA.Z_MIN) segments.push({ zStart: cursor, zEnd: ARENA.Z_MIN, wide: false });

    const sw = ARENA.SIDEWALK_WIDTH;
    const sh = ARENA.SIDEWALK_HEIGHT;
    const h = ARENA.WALL_HEIGHT + 6;
    this._segments = segments;

    for (const seg of segments) {
      const len = seg.zStart - seg.zEnd;
      const cz = (seg.zStart + seg.zEnd) / 2;
      const wallHalf = seg.wide ? ARENA.PLAZA_HALF_WIDTH : ARENA.HALF_WIDTH;
      for (const side of [-1, 1]) {
        const cx = side * (wallHalf - sw / 2);
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, len), seg.wide ? this.mats.sidewalkPlaza : this.mats.sidewalkLong);
        mesh.position.set(cx, sh / 2, cz);
        mesh.receiveShadow = true;
        this.group.add(mesh);
        this._addBoxCollider(this._staticColliders, cx, sh / 2, cz, sw, sh, len, 'solid');
        // Align solid wall collider flush with inner plinth/lantern face (±15.6) so props/projectiles never clip stucco
        const wallInner = seg.wide ? wallHalf : wallHalf - 0.4;
        this._addBoxCollider(this._staticColliders, side * (wallInner + 1.0), h / 2, cz, 2.0, h, len, 'solid');
      }
    }

    // Rear boundary behind Start Archway at Z = +375
    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(ARENA.STREET_WIDTH + 6, 4.8, 1.4), this.mats.stuccoTerracotta);
    rearWall.position.set(0, 2.4, ARENA.Z_MAX + 0.7);
    this.group.add(rearWall);
    const rearRoof = new THREE.Mesh(new THREE.BoxGeometry(ARENA.STREET_WIDTH + 7, 0.5, 2.2), this.mats.roof);
    rearRoof.position.set(0, 4.9, ARENA.Z_MAX + 0.6);
    this.group.add(rearRoof);
    this._addBoxCollider(this._staticColliders, 0, 4, ARENA.Z_MAX + 0.7, ARENA.STREET_WIDTH + 8, 8, 1.6, 'solid');
  }

  _buildStartArch() {
    const z = ARENA.START_Z; // +360
    const g = new THREE.Group();
    for (const side of [-1, 1]) {
      const px = side * 11.4;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.95, 8.2, 0.95), this.mats.wood);
      post.position.set(px, 4.1, z);
      g.add(post);
      this._addBoxCollider(this._staticColliders, px, 4.1, z, 0.95, 8.2, 0.95, 'solid');
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.4, 0.45), this.mats.woodDark);
      brace.position.set(px - side * 0.9, 6.65, z);
      brace.rotation.z = side * 0.72;
      g.add(brace);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.85, 1.05), this.mats.wood);
    beam.position.set(0, 7.85, z);
    g.add(beam);
    const lowerBeam = new THREE.Mesh(new THREE.BoxGeometry(23.2, 0.42, 0.6), this.mats.woodDark);
    lowerBeam.position.set(0, 4.45, z);
    g.add(lowerBeam);
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(25.4, 0.45, 2.0), this.mats.roof);
    roofCap.position.set(0, 8.45, z);
    g.add(roofCap);
    const banner = new THREE.Mesh(new THREE.BoxGeometry(12.8, 3.2, 0.16), this.mats.banner);
    banner.position.set(0, 6.2, z);
    g.add(banner);
    this.group.add(g);
  }

  _buildDistrictTownhouses() {
    const rand = mulberry32(7500);
    for (const side of [-1, 1]) {
      let lanternIdx = 0;
      for (const seg of this._segments) {
        const wallX = seg.wide ? ARENA.PLAZA_HALF_WIDTH : ARENA.HALF_WIDTH;
        let cursorZ = seg.zStart;
        while (cursorZ > seg.zEnd + 0.5) {
          const rem = cursorZ - seg.zEnd;
          let len = 11 + rand() * 5;
          if (rem < 16) len = rem;
          const cz = cursorZ - len / 2;

          let stuccoMat;
          let stories = rand() > 0.4 ? 3 : 2;
          if (cz > 200) stuccoMat = rand() < 0.65 ? this.mats.stuccoTerracotta : this.mats.stuccoCream;
          else if (cz > 40) stuccoMat = rand() < 0.65 ? this.mats.stuccoOchre : this.mats.stuccoTerracotta;
          else if (cz > -120) stuccoMat = rand() < 0.65 ? this.mats.stuccoOchre : this.mats.stuccoCream;
          else { stuccoMat = rand() < 0.55 ? this.mats.stuccoBlue : this.mats.stuccoCream; stories = 3; }

          const height = stories === 3 ? 11.4 + rand() * 2.2 : 8.0 + rand() * 1.4;
          const depth = 6.5;
          const facadeX = side * (wallX + rand() * 0.6);
          const centerX = facadeX + side * (depth / 2);
          const inward = -side;

          const house = new THREE.Mesh(new THREE.BoxGeometry(depth, height, len - 0.14), stuccoMat);
          house.position.set(centerX, height / 2, cz);
          house.receiveShadow = true;
          this.group.add(house);

          const eave = new THREE.Mesh(new THREE.BoxGeometry(depth + 1.5, 0.48, len + 0.25), this.mats.roof);
          eave.position.set(centerX + inward * 0.55, height + 0.22, cz);
          eave.rotation.z = inward * -0.18;
          this.group.add(eave);

          const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.95, len - 0.15), this.mats.stone);
          plinth.position.set(facadeX + inward * 0.16, 0.475, cz);
          this.group.add(plinth);

          const door = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.7, 1.8), this.mats.door);
          door.position.set(facadeX + inward * 0.11, 1.55, cz);
          this.group.add(door);

          const winMat = cz <= -120 ? this.mats.windows[1] : this.mats.windows[Math.floor(rand() * 2)];
          for (let s = 1; s < stories; s++) {
            const wy = 4.35 + (s - 1) * 3.45;
            const win = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.05, 1.65), winMat);
            win.position.set(facadeX + inward * 0.1, wy + 0.5, cz);
            this.group.add(win);
            if (s === 1 && rand() > 0.32) {
              const slab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.24, 3.0), this.mats.stoneFlat);
              slab.position.set(facadeX + inward * 0.575, wy - 0.65, cz);
              this.group.add(slab);
              this._addBoxCollider(this._staticColliders, facadeX + inward * 0.575, wy - 0.65, cz, 1.15, 0.24, 3.0, 'solid');
              const rail = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.92), this.mats.ironBars);
              rail.position.set(facadeX + inward * 1.1, wy - 0.09, cz);
              rail.rotation.y = inward > 0 ? Math.PI / 2 : -Math.PI / 2;
              this.group.add(rail);
            }
          }

          if (++lanternIdx % 2 === 0 && cz < 350 && cz > -350) {
            const glass = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), this.mats.lanternGlass);
            glass.position.set(facadeX + inward * 0.42, 3.85, cz);
            this.group.add(glass);
          }
          cursorZ -= len;
        }
      }
    }

    // Plaza endcaps
    for (const fz of ARENA.FOUNTAIN_ZS) {
      for (const zCap of [fz + ARENA.PLAZA_HALF_LENGTH, fz - ARENA.PLAZA_HALF_LENGTH]) {
        for (const side of [-1, 1]) {
          const capW = ARENA.PLAZA_HALF_WIDTH - ARENA.HALF_WIDTH + 0.4;
          const cx = side * (ARENA.HALF_WIDTH + capW / 2);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(capW, 10.6, 1.4), this.mats.stuccoOchre);
          cap.position.set(cx, 5.3, zCap);
          this.group.add(cap);
          this._addBoxCollider(this._staticColliders, cx, 5.3, zCap, capW, 10.6, 1.4, 'solid');
        }
      }
    }
  }

  _buildFountainAt(fz) {
    // Place decorative climbable fountain slightly off dead-center so Mayor's Bus drives straight through!
    const fx = fz === 0 ? 13.8 : fz > 0 ? -13.8 : 13.8;
    const g = new THREE.Group();
    g.position.set(fx, 0, fz);

    const t1 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.9, 6.8), this.mats.stone);
    t1.position.y = 0.45;
    g.add(t1);
    this._addBoxCollider(this._staticColliders, fx, 0.45, fz, 6.8, 0.9, 6.8, 'solid');

    const w1 = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.08, 5.8), this.mats.water);
    w1.position.y = 0.92;
    g.add(w1);

    const t2 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 3.4), this.mats.stoneFlat);
    t2.position.y = 1.5;
    g.add(t2);
    this._addBoxCollider(this._staticColliders, fx, 1.5, fz, 3.4, 1.2, 3.4, 'solid');

    const tom = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 6), this.mats.tomatoSoft);
    tom.position.y = 3.05;
    g.add(tom);

    this.group.add(g);
  }

  _buildCityHallEscapeGate() {
    const zGate = ARENA.END_Z; // -365
    const zHall = ARENA.Z_MIN - 2.0; // -377
    const hall = new THREE.Group();

    const marker = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.STREET_WIDTH - 4, 2.2), this._escapeGlowMat);
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(0, 0.04, zGate);
    hall.add(marker);

    for (const side of [-1, 1]) {
      const px = side * 9.5;
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.2, 2.8), this.mats.gold);
      base.position.set(px, 0.6, zGate);
      hall.add(base);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 13.0, 1.9), this.mats.marble);
      pillar.position.set(px, 7.1, zGate);
      hall.add(pillar);
      this._addBoxCollider(this._staticColliders, px, 6.5, zGate, 2.3, 13.0, 2.3, 'solid');
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.9, 2.9), this.mats.gold);
      cap.position.set(px, 13.8, zGate);
      hall.add(cap);
    }
    const frieze = new THREE.Mesh(new THREE.BoxGeometry(22.4, 2.2, 2.4), this.mats.marble);
    frieze.position.set(0, 14.6, zGate);
    hall.add(frieze);
    const facade = new THREE.Mesh(new THREE.BoxGeometry(44, 22, 5), this.mats.marble);
    facade.position.set(0, 11, zHall);
    hall.add(facade);
    this._addBoxCollider(this._staticColliders, 0, 11, ARENA.Z_MIN - 0.5, 44, 22, 1.5, 'solid');
    const pediment = new THREE.Mesh(new THREE.ConeGeometry(16, 6.5, 4), this.mats.marble);
    pediment.position.set(0, 24.8, zHall + 0.5);
    pediment.rotation.y = Math.PI / 4;
    hall.add(pediment);
    this.group.add(hall);
  }

  buildStage(stageLevel = 1) {
    this.stageLevel = stageLevel;
    while (this.stagePropsGroup.children.length > 0) this.stagePropsGroup.remove(this.stagePropsGroup.children[0]);
    this._dynamicColliders.length = 0;
    this._pickableTomatoes.length = 0;
    this._carts.length = 0;
    this._bouncyAwnings.length = 0;
    this._highlightedTomato = null;
    this.colliders = [...this._staticColliders];

    const flip = stageLevel % 2 === 0 ? -1 : 1;

    // Frequent Domino Exploding Tomato Carts flanking the central bus lane (|X| >= 7.6)
    for (let z = 340; z >= -340; z -= 42) {
      const side = ((Math.abs(z) / 42) % 2 === 0 ? 1 : -1) * flip;
      const inPlaza = this._isInPlaza(z);
      const x = side * (inPlaza ? 10.6 : 8.6);
      this._addExplodingTomatoCart(x, z, side);
      // Pair a neighbor cart within 11u every ~2nd stop for juicy domino chain blasts!
      if (z % 84 === 4) {
        this._addExplodingTomatoCart(x, z - 9.6, -side);
      }
    }

    // Frequent Bouncy Red-and-White Market Stall Awnings along BOTH sides to jump onto the Bus Roof!
    for (let z = 325; z >= -335; z -= 36) {
      for (const side of [-1, 1]) {
        const inPlaza = this._isInPlaza(z);
        if (inPlaza && Math.abs(z - 140) < 8 && side === -1) continue;
        if (inPlaza && Math.abs(z - 0) < 8 && side === 1) continue;
        if (inPlaza && Math.abs(z + 160) < 8 && side === 1) continue;
        const x = side * (inPlaza ? 15.8 : 11.4);
        this._addMarketStall(x, z + side * 6, side);
      }
    }

    // Scatter stair-step crate stacks down both flanks
    for (let z = 348; z >= -330; z -= 54) {
      const side = (z % 108 === 0 ? 1 : -1) * flip;
      this._addCrate(side * 10.6, 0, z, 1.3);
      this._addCrate(side * 9.3, 0, z, 1.25);
      this._addCrate(side * 10.6, 1.3, z, 1.15);
    }

    // Stage 2 Finale: denser flanking obstacles & extra domino carts (center 9u bus lane stays clear!)
    if (stageLevel >= 2) {
      for (let z = 315; z >= -315; z -= 56) {
        const side = ((Math.abs(z) / 56) % 2 < 1 ? -1 : 1);
        const inPlaza = this._isInPlaza(z);
        this._addCrate(side * (inPlaza ? 9.8 : 7.6), 0, z, 1.35);
        this._addCrate(side * (inPlaza ? 9.8 : 7.6), 1.35, z, 1.15);
        this._addCrate(-side * (inPlaza ? 10.8 : 8.2), 0, z - 18, 1.25);
      }
      for (let z = 290; z >= -290; z -= 96) {
        const inPlaza = this._isInPlaza(z);
        const side = z % 192 === 0 ? 1 : -1;
        this._addExplodingTomatoCart(side * (inPlaza ? 11.2 : 8.8), z, -side);
      }
    }
  }

  _addCrate(cx, bottomY, cz, size) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), this.mats.crate);
    mesh.position.set(cx, bottomY + size / 2, cz);
    this.stagePropsGroup.add(mesh);
    this._addBoxCollider(this._dynamicColliders, cx, bottomY + size / 2, cz, size, size, size, 'solid');
  }

  _addExplodingTomatoCart(cx, cz, dir = 1) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const bedW = 3.2, bedL = 5.0;
    const bed = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.36, bedL), this.mats.wood);
    bed.position.set(0, 1.3, 0);
    g.add(bed);
    const bedCol = this._addBoxCollider(this._dynamicColliders, cx, 0.74, cz, bedW, 1.48, bedL, 'solid');

    const hitch = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.24, 1.5), this.mats.woodDark);
    hitch.position.set(0, 0.55, dir * (bedL / 2 + 0.65));
    g.add(hitch);
    const hitchCol = this._addBoxCollider(this._dynamicColliders, cx, 0.33, cz + dir * (bedL / 2 + 0.65), 1.8, 0.66, 1.5, 'solid');

    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.78, bedL), this.mats.wood);
      rail.position.set(sx * (bedW / 2 - 0.1), 1.82, 0);
      g.add(rail);
    }
    const wheelGeo = new THREE.PlaneGeometry(1.85, 1.85);
    for (const sx of [-1, 1]) {
      for (const wz of [-1.25, 1.25]) {
        const wheel = new THREE.Mesh(wheelGeo, this.mats.cartWheel);
        wheel.position.set(sx * (bedW / 2 + 0.12), 0.92, wz);
        wheel.rotation.y = Math.PI / 2;
        g.add(wheel);
      }
    }

    const softGeo = new THREE.SphereGeometry(0.35, 8, 6);
    softGeo.scale(1.1, 0.84, 1.1);
    const chiliGeo = new THREE.ConeGeometry(0.24, 0.72, 6); // Distinct elongated fiery chili!
    const highlightGeo = new THREE.SphereGeometry(0.45, 8, 6);
    const stemGeo = new THREE.BoxGeometry(0.11, 0.14, 0.11);
    const cartTomatoes = [];
    const pileOffsets = [
      [-0.72, 1.78, -1.25], [0.0, 1.82, -1.15], [0.72, 1.78, -1.25],
      [-0.75, 1.78, 0.0], [0.0, 1.84, 0.0], [0.75, 1.78, 0.0],
      [-0.7, 1.78, 1.2], [0.08, 1.82, 1.15], [0.72, 1.78, 1.2],
    ];

    for (const [tx, ty, tz] of pileOffsets) {
      const isChili = Math.random() < PROJECTILES.CHILI_CART_CHANCE;
      const tomGroup = new THREE.Group();
      tomGroup.position.set(tx, ty, tz);

      if (isChili) {
        const cone = new THREE.Mesh(chiliGeo, this.mats.tomatoChili);
        cone.rotation.z = -0.38;
        tomGroup.add(cone);
        const stem = new THREE.Mesh(stemGeo, this.mats.leaf);
        stem.position.set(0.15, 0.34, 0);
        tomGroup.add(stem);
      } else {
        tomGroup.add(new THREE.Mesh(softGeo, this.mats.tomatoSoft));
        const stem = new THREE.Mesh(stemGeo, this.mats.leaf);
        stem.position.y = 0.28;
        tomGroup.add(stem);
      }

      const highlight = new THREE.Mesh(highlightGeo, this.mats.tomatoHighlight);
      highlight.visible = false;
      tomGroup.add(highlight);
      g.add(tomGroup);

      const item = { mesh: tomGroup, highlight, worldPos: new THREE.Vector3(cx + tx, ty, cz + tz), kind: isChili ? 'chili_soft' : 'soft', available: true, respawnTimer: 0, popScale: 1, cart: null };
      cartTomatoes.push(item);
      this._pickableTomatoes.push(item);
    }

    const cartRecord = { mesh: g, pos: new THREE.Vector3(cx, 1.3, cz), colliders: [bedCol, hitchCol], tomatoes: cartTomatoes, exploded: false, respawnTimer: 0 };
    for (const item of cartTomatoes) item.cart = cartRecord;
    this._carts.push(cartRecord);
    this.stagePropsGroup.add(g);
  }

  detonateCart(cart, onBlast, _depth = 0) {
    if (!cart || cart.exploded || _depth > 6) return 0;
    cart.exploded = true;
    cart.respawnTimer = ARENA.CART_RESPAWN_TIME;
    cart.mesh.visible = false;
    for (const col of cart.colliders) col.active = false;
    for (const item of cart.tomatoes) {
      item.available = false;
      item.highlight.visible = false;
      item.mesh.visible = false;
      if (this._highlightedTomato === item) this._highlightedTomato = null;
    }
    if (onBlast) onBlast(cart.pos, ARENA.CART_BLAST_RADIUS, _depth > 0);
    let count = 1;
    const chainSq = ARENA.CART_CHAIN_RADIUS * ARENA.CART_CHAIN_RADIUS;
    for (const other of this._carts) {
      if (other !== cart && !other.exploded && cart.pos.distanceToSquared(other.pos) <= chainSq) {
        count += this.detonateCart(other, onBlast, _depth + 1);
      }
    }
    return count;
  }

  findCartNear(x, z, radius = 3.4) {
    const rSq = radius * radius;
    for (const c of this._carts) {
      if (c.exploded) continue;
      const dx = x - c.pos.x, dz = z - c.pos.z;
      if (dx * dx + dz * dz <= rSq) return c;
    }
    return null;
  }

  _addMarketStall(cx, cz, side) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const w = 4.2, l = 6.0, awningY = 2.85;
    const postGeo = new THREE.BoxGeometry(0.24, awningY, 0.24);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p = new THREE.Mesh(postGeo, this.mats.woodDark);
        p.position.set(sx * (w / 2 - 0.16), awningY / 2, sz * (l / 2 - 0.16));
        g.add(p);
      }
    }
    const counter = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 1.05, l - 0.4), this.mats.wood);
    counter.position.y = 0.525;
    g.add(counter);
    this._addBoxCollider(this._dynamicColliders, cx, 0.525, cz, w - 0.4, 1.05, l - 0.4, 'solid');

    const awningMesh = new THREE.Mesh(new THREE.BoxGeometry(w + 0.55, 0.28, l + 0.55), this.mats.awning);
    awningMesh.position.y = awningY + 0.14;
    g.add(awningMesh);
    const springState = { mesh: awningMesh, baseY: awningY + 0.14, offset: 0, vel: 0 };
    this._bouncyAwnings.push(springState);
    this._addBoxCollider(this._dynamicColliders, cx, awningY + 0.14, cz, w + 0.55, 0.34, l + 0.55, 'bouncy', () => {
      springState.offset = -0.34;
      springState.vel = 3.2;
    });
    this.stagePropsGroup.add(g);
  }

  _buildOverheadBunting() {
    const flagGeo = new THREE.BufferGeometry();
    flagGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.42, 0, 0, 0.42, 0, 0, 0, -0.95, 0]), 3));
    flagGeo.computeVertexNormals();
    for (let z = 345; z >= -345; z -= 22) {
      const y = 8.2 + (Math.abs(z) % 3) * 0.45;
      const halfSpan = this._isInPlaza(z) ? ARENA.PLAZA_HALF_WIDTH : ARENA.HALF_WIDTH;
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-halfSpan, y, z), new THREE.Vector3(0, y - 1.2, z), new THREE.Vector3(halfSpan, y + 0.3, z - 4));
      this.group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(14)), this.mats.rope));
      const flags = [];
      for (let i = 1; i < 12; i++) {
        const flag = new THREE.Mesh(flagGeo, this.mats.flags[i % 3]);
        flag.position.copy(curve.getPoint(i / 12));
        flag.userData.phase = i * 0.6 + z * 0.1;
        this.group.add(flag);
        flags.push(flag);
      }
      this._buntingStrings.push({ flags });
    }
  }

  _buildLooseStreetProps() {
    const rand = mulberry32(9900);
    for (let z = 350; z >= -350; z -= 18) {
      const side = rand() > 0.5 ? 1 : -1;
      const x = side * (6.2 + rand() * 3.8);
      const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.56, 8), this.mats.wood);
      const group = new THREE.Group();
      bucket.position.y = 0.28;
      group.add(bucket);
      const tom = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.38), this.mats.tomatoSoft);
      tom.position.y = 0.6;
      group.add(tom);
      group.position.set(x, 0, z);
      this.group.add(group);
      this._looseProps.push({ mesh: group, pos: group.position, vel: new THREE.Vector3(), rotVel: new THREE.Vector3(), radius: 0.4, height: 0.65, floorY: 0 });
    }
  }

  _buildFloatingMotes() {
    const count = 360;
    const rand = mulberry32(777);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const pal = [new THREE.Color(0xfff1c4), new THREE.Color(0xffd268), new THREE.Color(0xec343b), new THREE.Color(0xffffff)];
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rand() - 0.5) * 34;
      positions[i * 3 + 1] = 1.2 + rand() * 11.5;
      positions[i * 3 + 2] = ARENA.Z_MIN + rand() * ARENA.STREET_LENGTH;
      const c = pal[Math.floor(rand() * pal.length)];
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this._motes = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.26, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false }));
    this.group.add(this._motes);
  }

  update(delta, elapsed, playerPos, playerVel) {
    for (const s of this._buntingStrings) {
      for (const f of s.flags) f.rotation.x = Math.sin(elapsed * 2.4 + f.userData.phase) * 0.22;
    }
    for (const a of this._bouncyAwnings) {
      if (Math.abs(a.offset) > 0.001 || Math.abs(a.vel) > 0.001) {
        a.vel += (-a.offset * 140 - a.vel * 11) * delta;
        a.offset += a.vel * delta;
        a.mesh.position.y = a.baseY + a.offset;
        a.mesh.scale.y = 1 + a.offset * 0.8;
      }
    }
    if (this._escapeGlowMat) this._escapeGlowMat.opacity = 0.72 + Math.sin(elapsed * 3.8) * 0.2;

    const pFeetY = playerPos.y - 1.72;
    for (const prop of this._looseProps) {
      if (Math.abs(prop.pos.z - playerPos.z) > 85) continue;
      const dx = prop.pos.x - playerPos.x, dz = prop.pos.z - playerPos.z;
      const hitR = prop.radius + 0.56;
      if (dx * dx + dz * dz < hitR * hitR && pFeetY < prop.pos.y + prop.height) {
        const d = Math.max(0.05, Math.hypot(dx, dz));
        const power = Math.max(6, Math.hypot(playerVel.x, playerVel.z) * 1.45);
        prop.vel.set((dx / d) * power, 3.5, (dz / d) * power);
        prop.rotVel.set(2.5, 1.8, -2.5);
      }
      if (prop.vel.lengthSq() > 0.004 || prop.pos.y > 0.005) {
        prop.vel.y -= 20 * delta;
        prop.pos.addScaledVector(prop.vel, delta);
        prop.mesh.rotation.x += prop.rotVel.x * delta;
        prop.mesh.rotation.z += prop.rotVel.z * delta;
        if (prop.pos.y <= 0) {
          prop.pos.y = 0;
          prop.vel.y = Math.abs(prop.vel.y) > 1.2 ? -prop.vel.y * 0.35 : 0;
          prop.vel.x *= Math.exp(-5 * delta);
          prop.vel.z *= Math.exp(-5 * delta);
          prop.rotVel.multiplyScalar(Math.exp(-5 * delta));
        }
      }
    }

    for (const cart of this._carts) {
      if (!cart.exploded) continue;
      cart.respawnTimer -= delta;
      if (cart.respawnTimer <= 0) {
        cart.exploded = false;
        cart.mesh.visible = true;
        for (const col of cart.colliders) col.active = true;
        for (const item of cart.tomatoes) { item.available = true; item.mesh.visible = true; item.popScale = 0.25; }
      }
    }

    for (const t of this._pickableTomatoes) {
      if (t.cart && t.cart.exploded) continue;
      if (!t.available) {
        t.respawnTimer -= delta;
        if (t.respawnTimer <= 0) { t.available = true; t.mesh.visible = true; t.popScale = 0.2; }
      } else if (t.popScale < 1) {
        t.popScale = Math.min(1, t.popScale + delta * 4.5);
        t.mesh.scale.setScalar(t.popScale);
      }
    }
  }

  findNearestPickableTomato(camera, maxDist = PLAYER.GRAB_DISTANCE) {
    const camPos = camera.position;
    camera.getWorldDirection(this._tmpCamDir);
    let best = null, bestScore = -Infinity;
    const maxDistSq = maxDist * maxDist;
    for (const t of this._pickableTomatoes) {
      if (!t.available) continue;
      const dSq = camPos.distanceToSquared(t.worldPos);
      if (dSq > maxDistSq) continue;
      this._tmpToTom.subVectors(t.worldPos, camPos).normalize();
      const dot = this._tmpCamDir.dot(this._tmpToTom);
      if (dot < 0.85) continue;
      const score = dot * 3.0 - Math.sqrt(dSq) * 0.25;
      if (score > bestScore) { bestScore = score; best = t; }
    }
    this.setHighlightedTomato(best);
    return best;
  }

  setHighlightedTomato(item) {
    if (this._highlightedTomato && this._highlightedTomato !== item) this._highlightedTomato.highlight.visible = false;
    this._highlightedTomato = item;
    if (item && item.available) item.highlight.visible = true;
  }

  pickTomato(item) {
    if (!item || !item.available) return null;
    item.available = false;
    item.respawnTimer = PROJECTILES.RESPAWN_TIME;
    item.highlight.visible = false;
    item.mesh.visible = false;
    if (this._highlightedTomato === item) this._highlightedTomato = null;
    return item.kind;
  }

  getColliders() { return this.colliders; }
  getFloorMesh() { return this._floorMesh; }
  dispose() { this.scene.remove(this.group); }
}
