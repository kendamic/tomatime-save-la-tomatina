import * as THREE from 'three';
import { ARENA, COLORS, PLAYER, PROJECTILES } from '../config/constants.js';

/** Deterministic PRNG so street layout & decorations stay handcrafted and repeatable. */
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
 * Long Buñol La Tomatina festival street arena (32 wide x 170 long, Z: +10 to -160)
 * built completely from crisp procedural pixel-art textures & low-poly geometry.
 */
export class Arena {
  /**
   * @param {THREE.Scene} scene
   * @param {import('../graphics/PixelTextures.js').PixelTextures} textures
   */
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.group = new THREE.Group();
    this.group.name = 'BunolFestivalStreet';

    /** @type {Array<{ minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, type: 'solid' | 'bouncy', onBounce?: () => void }>} */
    this.colliders = [];
    this._floorMesh = null;
    this._buntingStrings = [];
    this._bouncyAwnings = [];
    this._looseProps = [];
    this._pickableTomatoes = [];
    this._highlightedTomato = null;
    this._motes = null;
    this._escapeGlowMat = null;
    this._lanternGlows = [];

    this._initMaterials();
    this._buildGroundAndSidewalks();
    this._buildStartArch();
    this._buildTownhouses();
    this._buildMidPlazaFountain();
    this._buildCityHallEscapeGate();
    this._buildParkourProps();
    this._buildOverheadBunting();
    this._buildLooseStreetProps();
    this._buildFloatingMotes();

    this.scene.add(this.group);
  }

  _initMaterials() {
    const t = this.textures;
    this.mats = {
      cobbleMain: new THREE.MeshStandardMaterial({
        map: t.repeat(t.cobblestone, 12, 62),
        roughness: 0.92,
        metalness: 0.0,
      }),
      cobblePlaza: new THREE.MeshStandardMaterial({
        map: t.repeat(t.cobblestone, 18, 12),
        roughness: 0.9,
        metalness: 0.0,
      }),
      sidewalkLong: new THREE.MeshStandardMaterial({
        map: t.repeat(t.sidewalk, 2, 34),
        roughness: 0.88,
        metalness: 0.0,
      }),
      sidewalkPlaza: new THREE.MeshStandardMaterial({
        map: t.repeat(t.sidewalk, 3, 12),
        roughness: 0.88,
        metalness: 0.0,
      }),
      stuccoList: [
        new THREE.MeshStandardMaterial({ map: t.repeat(t.stuccoCream, 3, 3), roughness: 0.9 }),
        new THREE.MeshStandardMaterial({ map: t.repeat(t.stuccoOchre, 3, 3), roughness: 0.9 }),
        new THREE.MeshStandardMaterial({ map: t.repeat(t.stuccoTerracotta, 3, 3), roughness: 0.9 }),
      ],
      roof: new THREE.MeshStandardMaterial({
        map: t.repeat(t.roofTile, 5, 2),
        roughness: 0.82,
      }),
      wood: new THREE.MeshStandardMaterial({
        map: t.repeat(t.woodPlank, 2, 1),
        roughness: 0.88,
      }),
      woodDark: new THREE.MeshStandardMaterial({
        color: COLORS.WOOD_DARK,
        roughness: 0.9,
      }),
      crate: new THREE.MeshStandardMaterial({
        map: t.crateSide,
        roughness: 0.86,
      }),
      cartWheel: new THREE.MeshStandardMaterial({
        map: t.cartWheel,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.85,
      }),
      awning: new THREE.MeshStandardMaterial({
        map: t.repeat(t.awningStripe, 3, 2),
        roughness: 0.78,
        side: THREE.DoubleSide,
      }),
      door: new THREE.MeshStandardMaterial({
        map: t.archedDoor,
        roughness: 0.85,
      }),
      windows: [
        new THREE.MeshStandardMaterial({ map: t.windowTerracotta, roughness: 0.75 }),
        new THREE.MeshStandardMaterial({ map: t.windowTeal, roughness: 0.75 }),
      ],
      ironBars: new THREE.MeshStandardMaterial({
        map: t.repeat(t.ironBars, 3, 1),
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.6,
      }),
      iron: new THREE.MeshStandardMaterial({
        color: COLORS.IRON,
        roughness: 0.55,
        metalness: 0.5,
      }),
      stone: new THREE.MeshStandardMaterial({
        map: t.repeat(t.stoneFountain, 3, 1),
        roughness: 0.88,
      }),
      stoneFlat: new THREE.MeshStandardMaterial({
        map: t.repeat(t.stoneFountain, 2, 2),
        roughness: 0.86,
      }),
      water: new THREE.MeshStandardMaterial({
        map: t.repeat(t.water, 3, 3),
        roughness: 0.18,
        metalness: 0.1,
        transparent: true,
        opacity: 0.88,
      }),
      tomato: new THREE.MeshStandardMaterial({
        map: t.tomatoSkin,
        roughness: 0.4,
      }),
      leaf: new THREE.MeshStandardMaterial({
        color: 0x3f8f37,
        roughness: 0.8,
      }),
      marble: new THREE.MeshStandardMaterial({
        map: t.repeat(t.cityHallMarble, 4, 3),
        roughness: 0.55,
      }),
      gold: new THREE.MeshStandardMaterial({
        map: t.goldTrim,
        roughness: 0.35,
        metalness: 0.45,
      }),
      banner: new THREE.MeshStandardMaterial({
        map: t.welcomeBanner,
        roughness: 0.75,
        side: THREE.DoubleSide,
      }),
      flags: [
        new THREE.MeshStandardMaterial({ map: t.flagRed, side: THREE.DoubleSide, roughness: 0.8 }),
        new THREE.MeshStandardMaterial({ map: t.flagGold, side: THREE.DoubleSide, roughness: 0.8 }),
        new THREE.MeshStandardMaterial({ map: t.flagWhite, side: THREE.DoubleSide, roughness: 0.8 }),
      ],
      lanternGlass: new THREE.MeshBasicMaterial({
        color: COLORS.LANTERN_GLOW,
      }),
      flowerRed: new THREE.MeshStandardMaterial({
        color: COLORS.CRIMSON,
        roughness: 0.7,
      }),
      terracottaBox: new THREE.MeshStandardMaterial({
        color: COLORS.TERRACOTTA,
        roughness: 0.84,
      }),
      rope: new THREE.MeshBasicMaterial({
        color: 0x3d2c22,
      }),
      tomatoHighlight: new THREE.MeshBasicMaterial({
        color: 0xffe566,
        side: THREE.BackSide,
      }),
      escapeGlow: new THREE.MeshBasicMaterial({
        map: t.repeat(t.glowMarker, 6, 1),
        transparent: true,
        opacity: 0.92,
      }),
    };
    this._escapeGlowMat = this.mats.escapeGlow;
  }

  _addCollider(minX, maxX, minY, maxY, minZ, maxZ, type = 'solid', onBounce = undefined) {
    this.colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, type, onBounce });
  }

  _addBoxCollider(cx, cy, cz, w, h, d, type = 'solid', onBounce = undefined) {
    this._addCollider(
      cx - w / 2,
      cx + w / 2,
      cy - h / 2,
      cy + h / 2,
      cz - d / 2,
      cz + d / 2,
      type,
      onBounce
    );
  }

  _buildGroundAndSidewalks() {
    const zCenter = (ARENA.Z_MAX + ARENA.Z_MIN) / 2; // -75

    // Main street cobblestone road (32 x 170)
    const roadGeo = new THREE.PlaneGeometry(ARENA.STREET_WIDTH, ARENA.STREET_LENGTH);
    this._floorMesh = new THREE.Mesh(roadGeo, this.mats.cobbleMain);
    this._floorMesh.rotation.x = -Math.PI / 2;
    this._floorMesh.position.set(0, 0, zCenter);
    this._floorMesh.receiveShadow = true;
    this.group.add(this._floorMesh);

    // Mid-street mini-plaza cobblestone widening (X: -22..+22, Z: -65..-95)
    const plazaFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA.PLAZA_HALF_WIDTH * 2, ARENA.PLAZA_HALF_LENGTH * 2),
      this.mats.cobblePlaza
    );
    plazaFloor.rotation.x = -Math.PI / 2;
    plazaFloor.position.set(0, 0.005, ARENA.PLAZA_Z);
    plazaFloor.receiveShadow = true;
    this.group.add(plazaFloor);

    // Sidewalks flanking the street (split cleanly around the wider mid-street plaza)
    const sw = ARENA.SIDEWALK_WIDTH;
    const sh = ARENA.SIDEWALK_HEIGHT;
    const segments = [
      { zStart: ARENA.Z_MAX, zEnd: ARENA.PLAZA_Z + ARENA.PLAZA_HALF_LENGTH }, // +10 to -65
      { zStart: ARENA.PLAZA_Z - ARENA.PLAZA_HALF_LENGTH, zEnd: ARENA.Z_MIN }, // -95 to -160
    ];

    for (const seg of segments) {
      const len = seg.zStart - seg.zEnd;
      const cz = (seg.zStart + seg.zEnd) / 2;
      for (const side of [-1, 1]) {
        const cx = side * (ARENA.HALF_WIDTH - sw / 2);
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, len), this.mats.sidewalkLong);
        mesh.position.set(cx, sh / 2, cz);
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        this.group.add(mesh);
        this._addBoxCollider(cx, sh / 2, cz, sw, sh, len, 'solid');
      }
    }

    // Outer plaza sidewalks along the widened X = +-22 zone
    const plazaSwLen = ARENA.PLAZA_HALF_LENGTH * 2;
    for (const side of [-1, 1]) {
      const cx = side * (ARENA.PLAZA_HALF_WIDTH - 2.0);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(4.0, sh, plazaSwLen), this.mats.sidewalkPlaza);
      mesh.position.set(cx, sh / 2, ARENA.PLAZA_Z);
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this._addBoxCollider(cx, sh / 2, ARENA.PLAZA_Z, 4.0, sh, plazaSwLen, 'solid');
    }

    // Rear boundary wooden festival wall behind spawn at Z = +10 so player stays in map
    const rearWall = new THREE.Mesh(
      new THREE.BoxGeometry(ARENA.STREET_WIDTH + 6, 4.5, 1.4),
      this.mats.stuccoList[0]
    );
    rearWall.position.set(0, 2.25, ARENA.Z_MAX + 0.7);
    rearWall.receiveShadow = true;
    this.group.add(rearWall);
    const rearRoof = new THREE.Mesh(
      new THREE.BoxGeometry(ARENA.STREET_WIDTH + 7, 0.5, 2.2),
      this.mats.roof
    );
    rearRoof.position.set(0, 4.6, ARENA.Z_MAX + 0.6);
    this.group.add(rearRoof);
    this._addBoxCollider(0, 4, ARENA.Z_MAX + 0.7, ARENA.STREET_WIDTH + 8, 8, 1.6, 'solid');

    // Solid outer street boundary walls matching the narrow street + wide plaza shape
    const h = ARENA.WALL_HEIGHT + 4;
    for (const side of [-1, 1]) {
      // North segment (+10 to -65)
      this._addBoxCollider(side * (ARENA.HALF_WIDTH + 0.8), h / 2, -27.5, 1.6, h, 75, 'solid');
      // Plaza widened segment (-65 to -95)
      this._addBoxCollider(side * (ARENA.PLAZA_HALF_WIDTH + 0.8), h / 2, ARENA.PLAZA_Z, 1.6, h, 30, 'solid');
      // South segment (-95 to -160)
      this._addBoxCollider(side * (ARENA.HALF_WIDTH + 0.8), h / 2, -127.5, 1.6, h, 65, 'solid');
    }
  }

  _buildStartArch() {
    const z = ARENA.START_Z;
    const archGroup = new THREE.Group();
    archGroup.name = 'StartWelcomeArch';

    // Thick wooden festival arch posts
    for (const side of [-1, 1]) {
      const px = side * 11.4;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.95, 8.2, 0.95), this.mats.wood);
      post.position.set(px, 4.1, z);
      post.castShadow = true;
      post.receiveShadow = true;
      archGroup.add(post);
      this._addBoxCollider(px, 4.1, z, 0.95, 8.2, 0.95, 'solid');

      // Stone pedestal foot
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.85, 1.35), this.mats.stone);
      foot.position.set(px, 0.425, z);
      foot.castShadow = true;
      foot.receiveShadow = true;
      archGroup.add(foot);

      // Diagonal timber knee brace
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.4, 0.45), this.mats.woodDark);
      brace.position.set(px - side * 0.9, 6.65, z);
      brace.rotation.z = side * 0.72;
      archGroup.add(brace);

      // Hanging glowing start lantern
      this._addWallLantern(px - side * 0.65, 5.1, z + 0.6, archGroup);
    }

    // Overhead timber crossbeam + tiled mini-roof cap
    const beam = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.85, 1.05), this.mats.wood);
    beam.position.set(0, 7.85, z);
    beam.castShadow = true;
    archGroup.add(beam);

    const lowerBeam = new THREE.Mesh(new THREE.BoxGeometry(23.2, 0.42, 0.6), this.mats.woodDark);
    lowerBeam.position.set(0, 4.45, z);
    archGroup.add(lowerBeam);

    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(25.4, 0.45, 2.0), this.mats.roof);
    roofCap.position.set(0, 8.45, z);
    roofCap.castShadow = true;
    archGroup.add(roofCap);

    // Pixel-painted "LA TOMATINA" banner visible from both sides (exact 4:1 pixel ratio)
    const banner = new THREE.Mesh(new THREE.BoxGeometry(12.8, 3.2, 0.16), this.mats.banner);
    banner.position.set(0, 6.2, z);
    banner.castShadow = true;
    archGroup.add(banner);

    // Welcome crate clusters framing the start archway (off central lane)
    this._addCrate(9.2, 0.22, 1.8, 1.25);
    this._addCrate(10.5, 0.22, 1.6, 1.25);
    this._addCrate(9.85, 1.47, 1.7, 1.05);

    this._addCrate(-9.2, 0.22, 1.9, 1.25);
    this._addCrate(-10.5, 0.22, 1.7, 1.25);
    this._addCrate(-9.8, 1.47, 1.8, 1.05);

    this.group.add(archGroup);
  }

  _buildTownhouses() {
    const rand = mulberry32(2026);
    const segments = [
      { zStart: ARENA.Z_MAX, zEnd: ARENA.PLAZA_Z + ARENA.PLAZA_HALF_LENGTH, wallX: ARENA.HALF_WIDTH },
      { zStart: ARENA.PLAZA_Z + ARENA.PLAZA_HALF_LENGTH, zEnd: ARENA.PLAZA_Z - ARENA.PLAZA_HALF_LENGTH, wallX: ARENA.PLAZA_HALF_WIDTH },
      { zStart: ARENA.PLAZA_Z - ARENA.PLAZA_HALF_LENGTH, zEnd: ARENA.Z_MIN, wallX: ARENA.HALF_WIDTH },
    ];

    for (const side of [-1, 1]) {
      let lanternCounter = 0;
      for (const seg of segments) {
        let cursorZ = seg.zStart;
        while (cursorZ > seg.zEnd + 0.5) {
          const remaining = cursorZ - seg.zEnd;
          let len = 8.2 + rand() * 3.8;
          if (remaining < 13) len = remaining;
          const cz = cursorZ - len / 2;

          // Varied 2 to 3 story heights & subtle facade stagger for organic Spanish skyline
          const stories = rand() > 0.42 ? 3 : 2;
          const height = stories === 3 ? 10.6 + rand() * 2.2 : 7.4 + rand() * 1.4;
          const inset = rand() * 0.7; // Slight depth jitter
          const depth = 6.5;
          const facadeX = side * (seg.wallX + inset);
          const centerX = facadeX + side * (depth / 2);

          const stuccoMat = this.mats.stuccoList[Math.floor(rand() * this.mats.stuccoList.length)];
          const house = new THREE.Mesh(new THREE.BoxGeometry(depth, height, len - 0.12), stuccoMat);
          house.position.set(centerX, height / 2, cz);
          house.castShadow = true;
          house.receiveShadow = true;
          this.group.add(house);

          // Inner face coordinate pointing toward the street
          const innerX = facadeX;
          const inward = -side; // +1 on left wall, -1 on right wall

          // Terracotta pitched overhanging roof eaves
          const eave = new THREE.Mesh(new THREE.BoxGeometry(depth + 1.5, 0.48, len + 0.25), this.mats.roof);
          eave.position.set(centerX + inward * 0.55, height + 0.22, cz);
          eave.rotation.z = inward * -0.18;
          eave.castShadow = true;
          eave.receiveShadow = true;
          this.group.add(eave);

          // Occasional chimney for cozy indie skyline silhouette
          if (rand() > 0.58) {
            const chim = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.9), stuccoMat);
            chim.position.set(centerX + inward * 1.1, height + 1.0, cz + (rand() - 0.5) * (len * 0.4));
            chim.castShadow = true;
            this.group.add(chim);
          }

          // Base stone plinth
          const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.95, len - 0.15), this.mats.stone);
          plinth.position.set(innerX + inward * 0.16, 0.475, cz);
          plinth.receiveShadow = true;
          this.group.add(plinth);

          // Arched ground-floor wooden door
          const doorZ = cz + (rand() - 0.5) * (len * 0.35);
          const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.7, 1.8), this.mats.door);
          doorMesh.position.set(innerX + inward * 0.11, 1.55, doorZ);
          this.group.add(doorMesh);

          // Upper story windows & balconies
          const windowMat = this.mats.windows[Math.floor(rand() * this.mats.windows.length)];
          const numWindows = len > 10 ? 2 : 1;

          for (let s = 1; s < stories; s++) {
            const wy = 4.35 + (s - 1) * 3.45;
            for (let wi = 0; wi < numWindows; wi++) {
              const wz =
                numWindows === 1
                  ? cz
                  : cz + (wi === 0 ? -len * 0.24 : len * 0.24);

              const win = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.05, 1.65), windowMat);
              win.position.set(innerX + inward * 0.1, wy + 0.5, wz);
              this.group.add(win);

              // Projecting Spanish balcony on story 2
              if (s === 1 && rand() > 0.22) {
                const bw = 2.9;
                const bd = 1.15;
                const by = wy - 0.65;
                const slab = new THREE.Mesh(new THREE.BoxGeometry(bd, 0.24, bw), this.mats.stoneFlat);
                slab.position.set(innerX + inward * (bd / 2), by, wz);
                slab.castShadow = true;
                slab.receiveShadow = true;
                this.group.add(slab);

                // Register low 2nd-story balcony as solid climbable parkour ledge!
                this._addBoxCollider(
                  innerX + inward * (bd / 2),
                  by,
                  wz,
                  bd,
                  0.24,
                  bw,
                  'solid'
                );

                // Transparent pixel-art wrought iron railing
                const frontRail = new THREE.Mesh(new THREE.PlaneGeometry(bw, 0.92), this.mats.ironBars);
                frontRail.position.set(innerX + inward * (bd - 0.06), by + 0.56, wz);
                frontRail.rotation.y = inward > 0 ? Math.PI / 2 : -Math.PI / 2;
                this.group.add(frontRail);

                for (const end of [-1, 1]) {
                  const sideRail = new THREE.Mesh(new THREE.PlaneGeometry(bd, 0.92), this.mats.ironBars);
                  sideRail.position.set(innerX + inward * (bd / 2), by + 0.56, wz + end * (bw / 2 - 0.04));
                  this.group.add(sideRail);
                }

                // Flower box accent on half the balconies
                if (rand() > 0.45) {
                  const box = new THREE.Mesh(
                    new THREE.BoxGeometry(0.35, 0.26, 1.1),
                    this.mats.terracottaBox
                  );
                  box.position.set(innerX + inward * (bd + 0.1), by + 0.72, wz);
                  this.group.add(box);
                  for (const fz of [-0.3, 0, 0.3]) {
                    const flower = new THREE.Mesh(
                      new THREE.BoxGeometry(0.24, 0.22, 0.24),
                      this.mats.flowerRed
                    );
                    flower.position.set(innerX + inward * (bd + 0.1), by + 0.94, wz + fz);
                    this.group.add(flower);
                  }
                }
              }
            }
          }

          // Street wall lantern every ~2nd building
          lanternCounter++;
          if (lanternCounter % 2 === 0 && cz < 2 && cz > -148) {
            this._addWallLantern(innerX + inward * 0.42, 3.85, cz, this.group);
          }

          cursorZ -= len;
        }
      }
    }

    // Plaza endcap wing walls connecting X=16 to X=22 cleanly at Z=-65 and Z=-95
    for (const zCap of [ARENA.PLAZA_Z + ARENA.PLAZA_HALF_LENGTH, ARENA.PLAZA_Z - ARENA.PLAZA_HALF_LENGTH]) {
      for (const side of [-1, 1]) {
        const capW = ARENA.PLAZA_HALF_WIDTH - ARENA.HALF_WIDTH + 0.4;
        const cx = side * (ARENA.HALF_WIDTH + capW / 2);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(capW, 10.2, 1.4), this.mats.stuccoList[0]);
        cap.position.set(cx, 5.1, zCap);
        cap.castShadow = true;
        cap.receiveShadow = true;
        this.group.add(cap);
        this._addBoxCollider(cx, 5.1, zCap, capW, 10.2, 1.4, 'solid');
      }
    }
  }

  _addWallLantern(x, y, z, parent) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.12), this.mats.iron);
    bracket.position.set(x, y + 0.28, z);
    parent.add(bracket);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.42), this.mats.iron);
    cap.position.set(x, y + 0.2, z);
    parent.add(cap);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), this.mats.lanternGlass);
    glass.position.set(x, y, z);
    parent.add(glass);
    this._lanternGlows.push(glass);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.34), this.mats.iron);
    base.position.set(x, y - 0.22, z);
    parent.add(base);
  }

  _buildMidPlazaFountain() {
    const fx = ARENA.FOUNTAIN_POS.x;
    const fz = ARENA.FOUNTAIN_POS.z;
    const group = new THREE.Group();
    group.name = 'ClimbablePlazaFountain';
    group.position.set(fx, 0, fz);

    // Tier 1: wide climbable limestone basin (y: 0 -> 0.9)
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.9, 7.6), this.mats.stone);
    t1.position.y = 0.45;
    t1.castShadow = true;
    t1.receiveShadow = true;
    group.add(t1);
    this._addBoxCollider(fx, 0.45, fz, 7.6, 0.9, 7.6, 'solid');

    // Turquoise pixel water pool sitting inside rim
    const water1 = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.08, 6.6), this.mats.water);
    water1.position.y = 0.92;
    group.add(water1);

    // Tier 2: middle fountain pedestal ledge (y: 0.9 -> 2.15)
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.25, 3.9), this.mats.stoneFlat);
    t2.position.y = 1.525;
    t2.castShadow = true;
    t2.receiveShadow = true;
    group.add(t2);
    this._addBoxCollider(fx, 1.525, fz, 3.9, 1.25, 3.9, 'solid');

    const water2 = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.08, 3.3), this.mats.water);
    water2.position.y = 2.17;
    group.add(water2);

    // Tier 3: upper bowl (y: 2.15 -> 3.45)
    const t3 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.3, 2.0), this.mats.stone);
    t3.position.y = 2.8;
    t3.castShadow = true;
    t3.receiveShadow = true;
    group.add(t3);
    this._addBoxCollider(fx, 2.8, fz, 2.0, 1.3, 2.0, 'solid');

    // Giant sculpted golden-pedestal crimson tomato centerpiece
    const goldRing = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.3, 1.15), this.mats.gold);
    goldRing.position.y = 3.6;
    group.add(goldRing);

    const tomatoGeo = new THREE.BoxGeometry(1.25, 1.0, 1.25);
    const tomato = new THREE.Mesh(tomatoGeo, this.mats.tomato);
    tomato.position.y = 4.25;
    tomato.castShadow = true;
    group.add(tomato);

    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.28), this.mats.leaf);
    stem.position.y = 4.9;
    group.add(stem);

    // Warm plaza accent lantern light illuminating fountain centerpiece
    const fountainLight = new THREE.PointLight(0xffdf9e, 14, 28, 1.6);
    fountainLight.position.set(0, 6.2, 0);
    group.add(fountainLight);

    this.group.add(group);
  }

  _buildCityHallEscapeGate() {
    const zGate = ARENA.END_Z; // -152
    const zHall = ARENA.Z_MIN - 2.0; // -162
    const hall = new THREE.Group();
    hall.name = 'CityHallEscapeGate';

    // Glowing golden escape marker line on cobblestones at Z = -152
    const marker = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.STREET_WIDTH - 6, 1.5), this._escapeGlowMat);
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(0, 0.04, zGate);
    hall.add(marker);

    // Tall white-and-gold Escape Gate pillars framing the street end
    for (const side of [-1, 1]) {
      const px = side * 8.2;
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 2.6), this.mats.gold);
      base.position.set(px, 0.6, zGate);
      base.castShadow = true;
      hall.add(base);

      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.85, 11.4, 1.85), this.mats.marble);
      pillar.position.set(px, 6.3, zGate);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      hall.add(pillar);
      this._addBoxCollider(px, 6.0, zGate, 2.2, 12.0, 2.2, 'solid');

      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.9, 2.7), this.mats.gold);
      cap.position.set(px, 12.2, zGate);
      hall.add(cap);

      // Flame/lantern finial beacon atop gate pillar
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 1.0), this.mats.lanternGlass);
      beacon.position.set(px, 13.15, zGate);
      hall.add(beacon);
    }

    // Grand golden frieze overhead beam
    const frieze = new THREE.Mesh(new THREE.BoxGeometry(19.6, 1.9, 2.2), this.mats.marble);
    frieze.position.set(0, 12.9, zGate);
    frieze.castShadow = true;
    hall.add(frieze);

    const goldBand = new THREE.Mesh(new THREE.BoxGeometry(20.0, 0.48, 2.4), this.mats.gold);
    goldBand.position.set(0, 11.85, zGate);
    hall.add(goldBand);

    // Monumental City Hall facade closing Z = -160
    const facade = new THREE.Mesh(new THREE.BoxGeometry(40, 18, 5), this.mats.marble);
    facade.position.set(0, 9, zHall);
    facade.receiveShadow = true;
    facade.castShadow = true;
    hall.add(facade);
    this._addBoxCollider(0, 9, ARENA.Z_MIN - 0.5, 44, 18, 1.5, 'solid');

    // Triangular gold-trimmed pediment (rotated cube/cone silhouette)
    const pediment = new THREE.Mesh(new THREE.ConeGeometry(14, 5.5, 4), this.mats.marble);
    pediment.position.set(0, 20.4, zHall + 0.5);
    pediment.rotation.y = Math.PI / 4;
    hall.add(pediment);

    // Gold clock medallion on City Hall facade
    const clock = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4.2, 0.5), this.mats.gold);
    clock.position.set(0, 13.6, zHall + 2.65);
    hall.add(clock);
    const clockFace = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 0.25), this.mats.lanternGlass);
    clockFace.position.set(0, 13.6, zHall + 2.85);
    hall.add(clockFace);

    // Crimson royal escape doorway below
    const portal = new THREE.Mesh(new THREE.BoxGeometry(8.5, 7.6, 0.8), this.mats.flags[0]);
    portal.position.set(0, 3.8, zHall + 2.6);
    hall.add(portal);

    // Warm golden beacon point light at City Hall gate
    const gateLight = new THREE.PointLight(0xffd378, 18, 34, 1.5);
    gateLight.position.set(0, 6.5, zGate + 2.5);
    hall.add(gateLight);

    this.group.add(hall);
  }

  _buildParkourProps() {
    // 6 wooden tomato carts flanking the central clear 10-unit lane (|X| >= 5.6)
    const carts = [
      { x: -8.1, z: -12, dir: 1 },
      { x: 8.3, z: -34, dir: -1 },
      { x: -8.2, z: -56, dir: 1 },
      { x: 8.2, z: -104, dir: -1 },
      { x: -8.1, z: -125, dir: 1 },
      { x: 8.0, z: -140, dir: -1 },
    ];
    for (const c of carts) {
      this._addTomatoCart(c.x, c.z, c.dir);
    }

    // 6 bouncy red-and-white striped market stalls positioned for vertical parkour chains
    const stalls = [
      { x: 11.4, z: -18, side: 1 },
      { x: -11.4, z: -42, side: -1 },
      { x: 16.5, z: -76, side: 1 }, // In wider mid-street mini-plaza
      { x: -16.5, z: -84, side: -1 },
      { x: -11.4, z: -112, side: -1 },
      { x: 11.4, z: -131, side: 1 },
    ];
    for (const s of stalls) {
      this._addMarketStall(s.x, s.z, s.side);
    }

    // Curated stair-step wooden crate stacks leading up to carts, stalls & balconies
    const crateClusters = [
      // Left side near first cart
      { x: -11.0, z: -8.0, layers: [[0, 0, 1.3], [1.3, 0, 1.15], [0, 1.3, 1.1]] },
      // Right side leading onto first bouncy stall
      { x: 9.0, z: -14.2, layers: [[0, 0, 1.2], [1.2, 0, 1.2], [1.2, 1.2, 1.1]] },
      // Right side near second cart
      { x: 11.2, z: -30.5, layers: [[0, 0, 1.35], [1.25, 0, 1.1], [0, 1.35, 1.1]] },
      // Left side leading onto second stall
      { x: -9.0, z: -38.0, layers: [[0, 0, 1.25], [1.2, 0, 1.25], [1.2, 1.25, 1.0]] },
      // Mid-street plaza fountain climb assist crates
      { x: 12.2, z: -72.0, layers: [[0, 0, 1.3], [1.35, 0, 1.3], [1.35, 1.3, 1.15]] },
      { x: -12.2, z: -88.0, layers: [[0, 0, 1.3], [1.35, 0, 1.3], [1.35, 1.3, 1.15]] },
      // South stretch stacks
      { x: -9.2, z: -108.0, layers: [[0, 0, 1.25], [1.25, 0, 1.25], [1.25, 1.25, 1.1]] },
      { x: 9.2, z: -127.0, layers: [[0, 0, 1.25], [1.25, 0, 1.25], [1.25, 1.25, 1.1]] },
    ];

    for (const cluster of crateClusters) {
      for (const [dx, yOff, size] of cluster.layers) {
        this._addCrate(cluster.x + dx, yOff, cluster.z, size);
      }
    }
  }

  _addCrate(cx, bottomY, cz, size) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), this.mats.crate);
    mesh.position.set(cx, bottomY + size / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this._addBoxCollider(cx, bottomY + size / 2, cz, size, size, size, 'solid');
  }

  _addTomatoCart(cx, cz, dir = 1) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    // Timber cart bed (solid climbable top at y = 1.48)
    const bedW = 3.2;
    const bedL = 5.0;
    const bed = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.36, bedL), this.mats.wood);
    bed.position.set(0, 1.3, 0);
    bed.castShadow = true;
    bed.receiveShadow = true;
    g.add(bed);
    this._addBoxCollider(cx, 0.74, cz, bedW, 1.48, bedL, 'solid');

    // Front wooden step/hitch (low climb step at y = 0.65)
    const hitch = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.24, 1.5), this.mats.woodDark);
    hitch.position.set(0, 0.55, dir * (bedL / 2 + 0.65));
    hitch.castShadow = true;
    g.add(hitch);
    this._addBoxCollider(cx, 0.33, cz + dir * (bedL / 2 + 0.65), 1.8, 0.66, 1.5, 'solid');

    // Side wooden rails framing tomato pile
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.78, bedL), this.mats.wood);
      rail.position.set(sx * (bedW / 2 - 0.1), 1.82, 0);
      rail.castShadow = true;
      g.add(rail);
    }

    // Spoked pixel-art cart wheels
    const wheelGeo = new THREE.PlaneGeometry(1.85, 1.85);
    for (const sx of [-1, 1]) {
      for (const wz of [-1.25, 1.25]) {
        const wheel = new THREE.Mesh(wheelGeo, this.mats.cartWheel);
        wheel.position.set(sx * (bedW / 2 + 0.12), 0.92, wz);
        wheel.rotation.y = Math.PI / 2;
        g.add(wheel);
      }
    }

    // Interactive pickable pixel-art tomato spheres resting atop the cart!
    const tomatoGeo = new THREE.SphereGeometry(0.35, 8, 6);
    const highlightGeo = new THREE.SphereGeometry(0.42, 8, 6);
    const stemGeo = new THREE.BoxGeometry(0.11, 0.14, 0.11);
    const pileOffsets = [
      [-0.72, 1.78, -1.25], [0.0, 1.82, -1.15], [0.72, 1.78, -1.25],
      [-0.75, 1.78, 0.0], [0.0, 1.84, 0.0], [0.75, 1.78, 0.0],
      [-0.7, 1.78, 1.2], [0.08, 1.82, 1.15], [0.72, 1.78, 1.2],
      [-0.32, 2.28, -0.58], [0.34, 2.26, 0.48], [0.0, 2.34, -0.05],
    ];
    for (const [tx, ty, tz] of pileOffsets) {
      const tomGroup = new THREE.Group();
      tomGroup.position.set(tx, ty, tz);

      const sphere = new THREE.Mesh(tomatoGeo, this.mats.tomato);
      sphere.castShadow = true;
      tomGroup.add(sphere);

      const stem = new THREE.Mesh(stemGeo, this.mats.leaf);
      stem.position.y = 0.34;
      tomGroup.add(stem);

      const highlight = new THREE.Mesh(highlightGeo, this.mats.tomatoHighlight);
      highlight.visible = false;
      tomGroup.add(highlight);

      g.add(tomGroup);

      this._pickableTomatoes.push({
        mesh: tomGroup,
        highlight,
        worldPos: new THREE.Vector3(cx + tx, ty, cz + tz),
        available: true,
        respawnTimer: 0,
        popScale: 1,
      });
    }

    this.group.add(g);
  }

  _addMarketStall(cx, cz, side) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    const w = 4.2;
    const l = 6.2;
    const awningY = 2.85;

    // 4 stout wooden corner posts
    const postGeo = new THREE.BoxGeometry(0.24, awningY, 0.24);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, this.mats.woodDark);
        post.position.set(sx * (w / 2 - 0.16), awningY / 2, sz * (l / 2 - 0.16));
        post.castShadow = true;
        g.add(post);
      }
    }

    // Lower wooden vendor counter (solid)
    const counter = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 1.05, l - 0.4), this.mats.wood);
    counter.position.y = 0.525;
    counter.castShadow = true;
    counter.receiveShadow = true;
    g.add(counter);
    this._addBoxCollider(cx, 0.525, cz, w - 0.4, 1.05, l - 0.4, 'solid');

    // Vibrant red-and-white striped BOUNCY cloth awning roof!
    const awningMesh = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.55, 0.28, l + 0.55),
      this.mats.awning
    );
    awningMesh.position.y = awningY + 0.14;
    awningMesh.castShadow = true;
    awningMesh.receiveShadow = true;
    g.add(awningMesh);

    // Decorative slight scalloped valance hanging toward the street
    const valance = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, l + 0.55), this.mats.awning);
    valance.position.set(-side * (w / 2 + 0.2), awningY - 0.12, 0);
    g.add(valance);

    const springState = {
      mesh: awningMesh,
      baseY: awningY + 0.14,
      offset: 0,
      vel: 0,
    };
    this._bouncyAwnings.push(springState);

    this._addBoxCollider(
      cx,
      awningY + 0.14,
      cz,
      w + 0.55,
      0.34,
      l + 0.55,
      'bouncy',
      () => {
        springState.offset = -0.34;
        springState.vel = 3.2;
      }
    );

    this.group.add(g);
  }

  _buildOverheadBunting() {
    const flagGeo = new THREE.BufferGeometry();
    const verts = new Float32Array([
      -0.42, 0.0, 0.0,
      0.42, 0.0, 0.0,
      0.0, -0.95, 0.0,
    ]);
    flagGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    flagGeo.computeVertexNormals();

    for (let z = -6; z >= -142; z -= 14) {
      const zEnd = z - (z % 28 === 0 ? 5 : -5);
      const y = 7.4 + ((Math.abs(z) % 3) * 0.5);
      const halfSpan = z <= -65 && z >= -95 ? ARENA.PLAZA_HALF_WIDTH : ARENA.HALF_WIDTH;

      const start = new THREE.Vector3(-halfSpan, y, z);
      const end = new THREE.Vector3(halfSpan, y + 0.35, zEnd);
      const mid = start.clone().lerp(end, 0.5);
      mid.y -= 1.25;

      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const points = curve.getPoints(18);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
      const rope = new THREE.Line(lineGeo, this.mats.rope);
      this.group.add(rope);

      const flags = [];
      const flagCount = 15;
      for (let i = 1; i < flagCount; i++) {
        const u = i / flagCount;
        const p = curve.getPoint(u);
        const flag = new THREE.Mesh(flagGeo, this.mats.flags[i % 3]);
        flag.position.copy(p);
        flag.rotation.y = Math.atan2(end.z - start.z, end.x - start.x);
        flag.userData.phase = i * 0.6 + z * 0.2;
        this.group.add(flag);
        flags.push(flag);
      }

      this._buntingStrings.push({ flags });
    }
  }

  _buildLooseStreetProps() {
    const rand = mulberry32(9090);

    for (let z = 3; z >= -146; z -= 6.2) {
      // Skip right inside fountain center
      if (z < -75 && z > -85) continue;

      const side = rand() > 0.5 ? 1 : -1;
      const x = side * (5.6 + rand() * 5.2);
      const kind = Math.floor(rand() * 3); // 0 = tomato bucket, 1 = stool, 2 = mini crate
      const group = new THREE.Group();
      let radius = 0.42;
      let height = 0.65;

      if (kind === 0) {
        // Wooden tomato bucket with crimson tomato peeking out
        const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.56, 8), this.mats.wood);
        bucket.position.y = 0.28;
        bucket.castShadow = true;
        group.add(bucket);
        const tom = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.38), this.mats.tomato);
        tom.position.y = 0.6;
        group.add(tom);
        radius = 0.38;
        height = 0.65;
      } else if (kind === 1) {
        // Wooden café stool
        const top = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.62), this.mats.wood);
        top.position.y = 0.56;
        top.castShadow = true;
        group.add(top);
        for (const lx of [-0.22, 0.22]) {
          for (const lz of [-0.22, 0.22]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.54, 0.1), this.mats.woodDark);
            leg.position.set(lx, 0.27, lz);
            group.add(leg);
          }
        }
        radius = 0.4;
        height = 0.64;
      } else {
        // Kickable mini wooden crate
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.66, 0.66), this.mats.crate);
        box.position.y = 0.33;
        box.castShadow = true;
        group.add(box);
        radius = 0.4;
        height = 0.66;
      }

      const floorY = Math.abs(x) > ARENA.HALF_WIDTH - ARENA.SIDEWALK_WIDTH ? ARENA.SIDEWALK_HEIGHT : 0;
      group.position.set(x, floorY, z);
      group.rotation.y = rand() * Math.PI * 2;
      this.group.add(group);

      this._looseProps.push({
        mesh: group,
        pos: group.position,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        radius,
        height,
        floorY,
      });
    }
  }

  _buildFloatingMotes() {
    const count = 200;
    const rand = mulberry32(777);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color(0xfff1c4), // warm dust mote
      new THREE.Color(0xffd268), // golden sparkle
      new THREE.Color(0xec343b), // floating red festival confetti
      new THREE.Color(0xffffff), // sunlit speck
    ];

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rand() - 0.5) * 34;
      positions[i * 3 + 1] = 1.2 + rand() * 10.5;
      positions[i * 3 + 2] = ARENA.Z_MIN + rand() * ARENA.STREET_LENGTH;

      const c = palette[Math.floor(rand() * palette.length)];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.24,
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });

    this._motes = new THREE.Points(geo, mat);
    this.group.add(this._motes);
  }

  /**
   * Animates swaying bunting flags, bouncy awning spring rebound, escape gate pulse,
   * floating dust/confetti motes, and kickable loose street prop physics.
   * @param {number} delta
   * @param {number} elapsed
   * @param {THREE.Vector3} playerPos
   * @param {THREE.Vector3} playerVel
   */
  update(delta, elapsed, playerPos, playerVel) {
    // 1. Gently sway overhead festival bunting flags in the warm breeze
    for (let s = 0; s < this._buntingStrings.length; s++) {
      const flags = this._buntingStrings[s].flags;
      for (let i = 0; i < flags.length; i++) {
        const f = flags[i];
        f.rotation.x = Math.sin(elapsed * 2.4 + f.userData.phase) * 0.22;
      }
    }

    // 2. Bouncy awning spring rebound animation
    for (let i = 0; i < this._bouncyAwnings.length; i++) {
      const a = this._bouncyAwnings[i];
      if (Math.abs(a.offset) > 0.001 || Math.abs(a.vel) > 0.001) {
        const springForce = -a.offset * 140;
        const dampingForce = -a.vel * 11;
        a.vel += (springForce + dampingForce) * delta;
        a.offset += a.vel * delta;
        a.mesh.position.y = a.baseY + a.offset;
        a.mesh.scale.y = 1 + a.offset * 0.8;
      }
    }

    // 3. Subtle pulse on the golden City Hall Escape Marker line
    if (this._escapeGlowMat) {
      this._escapeGlowMat.opacity = 0.72 + Math.sin(elapsed * 3.8) * 0.2;
    }

    // 4. Gently drift sunlit dust & confetti motes
    if (this._motes) {
      const posAttr = this._motes.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) - 0.18 * delta;
        let x = posAttr.getX(i) + Math.sin(elapsed * 0.8 + i) * 0.25 * delta;
        if (y < 0.8) y = 11.2;
        if (x > 17) x = -17;
        if (x < -17) x = 17;
        posAttr.setXY(i, x, y);
      }
      posAttr.needsUpdate = true;
    }

    // 5. Kickable loose street props physics (player bumps -> tumble & spin!)
    const pFeetY = playerPos.y - 1.72;
    for (let i = 0; i < this._looseProps.length; i++) {
      const prop = this._looseProps[i];
      const dx = prop.pos.x - playerPos.x;
      const dz = prop.pos.z - playerPos.z;
      const distSq = dx * dx + dz * dz;
      const hitRadius = prop.radius + 0.56;

      if (distSq < hitRadius * hitRadius && pFeetY < prop.pos.y + prop.height) {
        const dist = Math.max(0.05, Math.sqrt(distSq));
        const nx = dx / dist;
        const nz = dz / dist;
        const pSpeed = Math.hypot(playerVel.x, playerVel.z);
        const kickPower = Math.max(5.5, pSpeed * 1.45);

        prop.vel.x = nx * kickPower + playerVel.x * 0.45;
        prop.vel.z = nz * kickPower + playerVel.z * 0.45;
        prop.vel.y = Math.max(prop.vel.y, 2.8 + kickPower * 0.22);

        prop.rotVel.set(
          (nz * kickPower) * 0.65,
          (nx - nz) * 1.8,
          (-nx * kickPower) * 0.65
        );

        // Nudge slightly out of overlap so kick feels punchy & instant
        prop.pos.x = playerPos.x + nx * (hitRadius + 0.04);
        prop.pos.z = playerPos.z + nz * (hitRadius + 0.04);
      }

      // Integrate loose prop velocity & gravity
      if (prop.vel.lengthSq() > 0.002 || prop.pos.y > prop.floorY + 0.005) {
        prop.vel.y -= 20.0 * delta;
        prop.pos.addScaledVector(prop.vel, delta);

        prop.mesh.rotation.x += prop.rotVel.x * delta;
        prop.mesh.rotation.y += prop.rotVel.y * delta;
        prop.mesh.rotation.z += prop.rotVel.z * delta;

        const baseFloor = 0;
        if (prop.pos.y <= baseFloor) {
          prop.pos.y = baseFloor;
          if (Math.abs(prop.vel.y) > 1.2) {
            prop.vel.y *= -0.38;
          } else {
            prop.vel.y = 0;
          }
          prop.vel.x *= Math.exp(-5.5 * delta);
          prop.vel.z *= Math.exp(-5.5 * delta);
          prop.rotVel.multiplyScalar(Math.exp(-5.5 * delta));
        }

        // Bounce cleanly off street boundary walls
        const wallHalf =
          prop.pos.z <= ARENA.PLAZA_Z + ARENA.PLAZA_HALF_LENGTH &&
          prop.pos.z >= ARENA.PLAZA_Z - ARENA.PLAZA_HALF_LENGTH
            ? ARENA.PLAZA_HALF_WIDTH - prop.radius
            : ARENA.HALF_WIDTH - prop.radius;
        if (prop.pos.x > wallHalf) {
          prop.pos.x = wallHalf;
          prop.vel.x *= -0.55;
        } else if (prop.pos.x < -wallHalf) {
          prop.pos.x = -wallHalf;
          prop.vel.x *= -0.55;
        }
        if (prop.pos.z > ARENA.Z_MAX - prop.radius) {
          prop.pos.z = ARENA.Z_MAX - prop.radius;
          prop.vel.z *= -0.55;
        } else if (prop.pos.z < ARENA.Z_MIN + prop.radius) {
          prop.pos.z = ARENA.Z_MIN + prop.radius;
          prop.vel.z *= -0.55;
        }
      }
    }
    // 6. Respawn picked cart tomatoes cleanly after 4 seconds with subtle pop-in animation
    for (let i = 0; i < this._pickableTomatoes.length; i++) {
      const t = this._pickableTomatoes[i];
      if (!t.available) {
        t.respawnTimer -= delta;
        if (t.respawnTimer <= 0) {
          t.available = true;
          t.mesh.visible = true;
          t.popScale = 0.2;
          t.mesh.scale.setScalar(t.popScale);
        }
      } else if (t.popScale < 1) {
        t.popScale = Math.min(1, t.popScale + delta * 4.5);
        t.mesh.scale.setScalar(t.popScale);
      }
    }
  }

  /**
   * Finds the closest available cart tomato within maxDist that the player is aiming near.
   * Updates the golden highlight outline automatically.
   * @param {THREE.Camera} camera
   * @param {number} [maxDist=PLAYER.GRAB_DISTANCE]
   * @returns {object | null}
   */
  findNearestPickableTomato(camera, maxDist = PLAYER.GRAB_DISTANCE) {
    if (!this._tmpCamDir) {
      this._tmpCamDir = new THREE.Vector3();
      this._tmpToTom = new THREE.Vector3();
    }
    const camPos = camera.position;
    camera.getWorldDirection(this._tmpCamDir);

    let best = null;
    let bestScore = -Infinity;
    const maxDistSq = maxDist * maxDist;

    for (let i = 0; i < this._pickableTomatoes.length; i++) {
      const t = this._pickableTomatoes[i];
      if (!t.available) continue;

      const distSq = camPos.distanceToSquared(t.worldPos);
      if (distSq > maxDistSq) continue;

      this._tmpToTom.subVectors(t.worldPos, camPos).normalize();
      const dot = this._tmpCamDir.dot(this._tmpToTom);
      if (dot < 0.85) continue; // Must be aiming near the tomato

      // Favor closer crosshair alignment + distance
      const score = dot * 3.0 - Math.sqrt(distSq) * 0.25;
      if (score > bestScore) {
        bestScore = score;
        best = t;
      }
    }

    this.setHighlightedTomato(best);
    return best;
  }

  /** @param {object | null} item */
  setHighlightedTomato(item) {
    if (this._highlightedTomato && this._highlightedTomato !== item) {
      this._highlightedTomato.highlight.visible = false;
    }
    this._highlightedTomato = item;
    if (item && item.available) {
      item.highlight.visible = true;
    }
  }

  /** Picks a cart tomato up into the player's hand and schedules its 4s respawn. */
  pickTomato(item) {
    if (!item || !item.available) return false;
    item.available = false;
    item.respawnTimer = PROJECTILES.RESPAWN_TIME;
    item.highlight.visible = false;
    item.mesh.visible = false;
    if (this._highlightedTomato === item) {
      this._highlightedTomato = null;
    }
    return true;
  }

  /**
   * Exports all solid & bouncy AABB bounding boxes for Player/enemy/projectile collisions.
   * @returns {Array<{ minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, type: 'solid' | 'bouncy', onBounce?: () => void }>}
   */
  getColliders() {
    return this.colliders;
  }

  /** Hook for Phase 2 TurfSystem floor splatter canvas. */
  getFloorMesh() {
    return this._floorMesh;
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
