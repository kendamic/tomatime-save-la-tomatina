import * as THREE from 'three';

/**
 * Full 3D Megabonk Pixelated Cinematic Intro Cutscene (100% procedural Three.js!):
 * - Dedicated cozy 3D Spanish bedroom diorama rendered through the existing WebGLRenderer
 *   with crisp NearestFilter 32×32 pixel-art textures matching the main game!
 * - Detailed articulated 3D Abuelo & Player with 9 FPS stepped keyframes
 * - 6 cinematic shot cuts synced to the exact 6-line dialogue script
 * - Volumetric golden afternoon sunbeams, drifting 3D dust motes, glowing nightstand lamp,
 *   and menacing cyan/red municipal siren rig flickering outside the wooden shutters on Line 3!
 * - Live 3D speaker portrait rendered inside the Stardew Valley parchment dialogue box
 *   via renderer.setViewport / renderer.setScissor (cleanly restored on exit/skip!).
 */

const DIALOGUE_SCRIPT = [
  {
    speaker: 'YOU',
    emotion: 'worried',
    text: 'Abuelo...? What happened to you? You never miss the opening bell.',
  },
  {
    speaker: 'ABUELO',
    emotion: 'tired_smile',
    text: "It's the Mayor... El Alcalde Limpio. He thinks our festival makes the town look messy. So he hired street thugs to ruin La Tomatina for good.",
  },
  {
    speaker: 'ABUELO',
    emotion: 'somber',
    text: "They aren't tossing soft festival tomatoes out there. They're throwing rock-hard ones—and soap bombs to scrub every last drop of color off the cobblestones. I tried to stop his sweeper bus... and took one straight to the head.",
  },
  {
    speaker: 'ABUELO',
    emotion: 'tired_smile',
    text: "For forty years, this street ran red with laughter. My old legs can't outrun that bus anymore... but yours can.",
  },
  {
    speaker: 'ABUELO',
    emotion: 'determined',
    text: "Don't let him reach City Hall. Catch their hard tomatoes, smash right through his thugs—and bash that Mayor off his bus until this whole town shines red again.",
  },
  {
    speaker: 'YOU',
    emotion: 'fired_up',
    text: "Rest up, Abuelo. I've got the street.",
  },
];

// 6 Cinematic Camera Shot Definitions (posStart -> posEnd slow dolly, lookAt target)
const SHOT_DEFS = [
  // Line 1: Warm medium 3D two-shot framing Player & Abuelo bathed in golden sunbeams
  {
    p0: new THREE.Vector3(2.3, 2.15, 2.55),
    p1: new THREE.Vector3(1.85, 2.02, 1.9),
    t0: new THREE.Vector3(-0.95, 1.15, -1.75),
    t1: new THREE.Vector3(-1.05, 1.15, -1.8),
  },
  // Line 2: Closer 3/4 portrait angle on Abuelo propped against pillows
  {
    p0: new THREE.Vector3(-0.35, 1.78, -0.55),
    p1: new THREE.Vector3(-0.62, 1.72, -0.82),
    t0: new THREE.Vector3(-2.05, 1.48, -2.25),
    t1: new THREE.Vector3(-2.1, 1.5, -2.28),
  },
  // Line 3: Dramatic push-in angling past Abuelo toward wooden shuttered window & flashing sirens!
  {
    p0: new THREE.Vector3(-2.55, 1.62, 0.15),
    p1: new THREE.Vector3(-1.65, 1.88, -0.85),
    t0: new THREE.Vector3(0.35, 2.1, -3.5),
    t1: new THREE.Vector3(0.45, 2.2, -3.75),
  },
  // Line 4: Warm close-up on nightstand & hands as Abuelo passes crimson bandana to Player
  {
    p0: new THREE.Vector3(-0.25, 1.48, 0.35),
    p1: new THREE.Vector3(-0.45, 1.38, -0.05),
    t0: new THREE.Vector3(-0.85, 1.12, -1.85),
    t1: new THREE.Vector3(-0.95, 1.15, -1.7),
  },
  // Line 5: Determined low-angle close-up on Abuelo w/ warm amber rim lighting
  {
    p0: new THREE.Vector3(-0.9, 1.24, -0.9),
    p1: new THREE.Vector3(-1.08, 1.28, -1.1),
    t0: new THREE.Vector3(-2.08, 1.62, -2.28),
    t1: new THREE.Vector3(-2.08, 1.66, -2.3),
  },
  // Line 6: Heroic reverse shot on Player wearing red bandana turning toward sunlit doorway
  {
    p0: new THREE.Vector3(-1.35, 1.58, -1.35),
    p1: new THREE.Vector3(-0.75, 1.66, -0.82),
    t0: new THREE.Vector3(1.15, 1.48, -1.25),
    t1: new THREE.Vector3(2.2, 1.48, -1.05),
  },
];

export class IntroCutscene {
  constructor(renderer, textures, sound) {
    this.renderer = renderer;
    this.textures = textures;
    this.sound = sound;

    this.overlay = document.getElementById('intro-cutscene');
    this.portraitFrame = document.getElementById('cutscene-portrait-frame');
    this.speakerEl = document.getElementById('cutscene-speaker');
    this.textEl = document.getElementById('cutscene-text');
    this.nextArrow = document.getElementById('cutscene-next-arrow');
    this.skipBtn = document.getElementById('cutscene-skip-btn');
    this.goldFlash = document.getElementById('cutscene-gold-flash');

    this.active = false;
    this.lineIndex = 0;
    this.lineTime = 0;
    this.charCount = 0;
    this.typeAccum = 0;
    this.lineComplete = false;
    this.time = 0;
    this.animAccum = 0;
    this.rumbleTimer = 0;
    this.bandanaProgress = 0;
    this.sparkleTimer = 0;
    this.onFinish = null;

    this._camTarget = new THREE.Vector3();
    this._desiredCamPos = new THREE.Vector3();
    this._desiredTarget = new THREE.Vector3();
    this._motes = [];
    this._sparkles = [];
    this._built = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 40);
    this.portraitScene = new THREE.Scene();
    this.portraitCamera = new THREE.PerspectiveCamera(34, 1, 0.1, 15);
    this.portraitCamera.position.set(0, 0.04, 2.05);
    this.portraitCamera.lookAt(0, 0.02, 0);

    this._onClick = (e) => {
      if (!this.active) return;
      if (e.target === this.skipBtn) return;
      this.advance();
    };
    this._onKeyDown = (e) => {
      if (!this.active) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.advance();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        this.skip();
      }
    };
    this._onSkip = (e) => {
      e.stopPropagation();
      if (!this.active) return;
      this.skip();
    };

    if (this.overlay) this.overlay.addEventListener('click', this._onClick);
    if (this.skipBtn) this.skipBtn.addEventListener('click', this._onSkip);
    window.addEventListener('keydown', this._onKeyDown);
  }

  isActive() {
    return this.active;
  }

  _ensureBuilt() {
    if (this._built) return;
    this._built = true;
    this._buildDiorama();
    this._buildCharacters();
    this._buildPortraitStage();
  }

  _buildDiorama() {
    const t = this.textures;
    this.scene.background = new THREE.Color(0x301f15);

    // Rich painterly Spanish bedroom lighting
    const hemi = new THREE.HemisphereLight(0xffdfb0, 0x6b442a, 0.85);
    this.scene.add(hemi);

    this._sunLight = new THREE.DirectionalLight(0xffd48a, 2.15);
    this._sunLight.position.set(1.2, 4.2, -5.8);
    this._sunLight.castShadow = true;
    this._sunLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(this._sunLight);

    const fillLight = new THREE.DirectionalLight(0x88a4d8, 0.45);
    fillLight.position.set(-4, 2.5, 3.5);
    this.scene.add(fillLight);

    // Cozy glowing ceramic nightstand lamp PointLight
    this._lampLight = new THREE.PointLight(0xffa94d, 2.2, 7.5, 1.5);
    this._lampLight.position.set(-0.48, 1.38, -2.55);
    this.scene.add(this._lampLight);

    // Outside window municipal siren lights (flicker menacingly on Line 3!)
    this._sirenCyan = new THREE.PointLight(0x00e5ff, 0.0, 12);
    this._sirenCyan.position.set(0.0, 2.4, -4.3);
    this.scene.add(this._sirenCyan);
    this._sirenRed = new THREE.PointLight(0xff2a2a, 0.0, 12);
    this._sirenRed.position.set(1.0, 2.4, -4.3);
    this.scene.add(this._sirenRed);

    const floorMat = new THREE.MeshStandardMaterial({ map: t.repeat(t.bedroomFloor, 5, 4), roughness: 0.86 });
    const wallCreamMat = new THREE.MeshStandardMaterial({ map: t.repeat(t.stuccoCream, 4, 2), roughness: 0.9 });
    const wallWarmMat = new THREE.MeshStandardMaterial({ map: t.repeat(t.stuccoTerracotta, 3, 2), roughness: 0.9 });
    const oakMat = new THREE.MeshStandardMaterial({ map: t.repeat(t.woodPlank, 2, 1), roughness: 0.82 });
    const oakDarkMat = new THREE.MeshStandardMaterial({ color: 0x4d2a16, roughness: 0.86 });
    const quiltMat = new THREE.MeshStandardMaterial({ map: t.bedroomQuilt, roughness: 0.92 });
    const pillowMat = new THREE.MeshStandardMaterial({ color: 0xfbf4e8, roughness: 0.9 });
    const rugMat = new THREE.MeshStandardMaterial({ map: t.bedroomRug, roughness: 0.94 });
    const shutterMat = new THREE.MeshStandardMaterial({ color: 0x4d6b42, roughness: 0.85 });
    const bandMat = new THREE.MeshStandardMaterial({ map: t.thugBandanaClean, roughness: 0.72 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b8f38, flatShading: true });
    const clayMat = new THREE.MeshStandardMaterial({ color: 0xc2633e, roughness: 0.82 });
    const glassJarMat = new THREE.MeshStandardMaterial({ color: 0xd92c30, roughness: 0.25, metalness: 0.1 });

    // Honey-oak plank floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 8.8), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Cream-terracotta stucco walls + dark-oak baseboard trim
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(10.6, 4.8, 0.25), wallCreamMat);
    backWall.position.set(0, 2.4, -3.9);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.8, 8.8), wallWarmMat);
    leftWall.position.set(-5.1, 2.4, 0.3);
    leftWall.receiveShadow = true;
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.8, 8.8), wallCreamMat);
    rightWall.position.set(5.1, 2.4, 0.3);
    rightWall.receiveShadow = true;
    this.scene.add(rightWall);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 8.8), wallCreamMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 4.65;
    this.scene.add(ceiling);

    // Chunky exposed wooden ceiling beams
    for (let bz = -3.0; bz <= 2.4; bz += 1.8) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.34, 0.34), oakDarkMat);
      beam.position.set(0, 4.48, bz);
      this.scene.add(beam);
    }

    // Dark-oak baseboards
    const baseBack = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.28, 0.14), oakDarkMat);
    baseBack.position.set(0, 0.14, -3.72);
    this.scene.add(baseBack);
    const baseLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 8.6), oakDarkMat);
    baseLeft.position.set(-4.92, 0.14, 0.3);
    this.scene.add(baseLeft);

    // Woven red-and-gold Spanish rug beside the bed
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.4), rugMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0.45, 0.015, -0.55);
    rug.receiveShadow = true;
    this.scene.add(rug);

    // Recessed wooden bedroom door on the right wall w/ warm sunlit hallway crack & iron handle
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 1.75), oakDarkMat);
    doorFrame.position.set(4.92, 1.6, -1.0);
    this.scene.add(doorFrame);
    const doorSunCrack = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 2.95), new THREE.MeshBasicMaterial({ color: 0xffe49c }));
    doorSunCrack.rotation.y = -Math.PI / 2;
    doorSunCrack.position.set(4.78, 1.48, -1.62);
    this.scene.add(doorSunCrack);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.98, 1.38), oakMat);
    doorLeaf.position.set(4.82, 1.49, -0.82);
    this.scene.add(doorLeaf);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.26), new THREE.MeshStandardMaterial({ color: 0x262228, metalness: 0.6 }));
    handle.position.set(4.72, 1.32, -1.3);
    this.scene.add(handle);

    // Tall louvered Spanish wooden shutter window on the back wall
    const wx = 0.45, wy = 2.3;
    const winSkyMat = new THREE.MeshBasicMaterial({ color: 0xffd996 });
    this._winSkyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.05), winSkyMat);
    this._winSkyMesh.position.set(wx, wy, -3.74);
    this.scene.add(this._winSkyMesh);
    // Window frame & mullions
    for (const [fx, fy, fw, fh] of [
      [wx, wy + 1.05, 2.3, 0.14], [wx, wy - 1.05, 2.3, 0.2],
      [wx - 1.08, wy, 0.14, 2.15], [wx + 1.08, wy, 0.14, 2.15],
      [wx, wy, 0.08, 2.05], [wx, wy - 0.1, 2.1, 0.08],
    ]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.18), oakDarkMat);
      m.position.set(fx, fy, -3.69);
      this.scene.add(m);
    }
    // Flanking louvered sage-green shutters
    for (const sx of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.1, 0.1), shutterMat);
      sh.position.set(wx + sx * 1.48, wy, -3.66);
      sh.rotation.y = sx * 0.22;
      this.scene.add(sh);
    }

    // Angled translucent golden volumetric sunbeam planes cutting diagonally across the bed!
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffd778,
      transparent: true,
      opacity: 0.13,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this._beamMeshes = [];
    for (const bzOff of [-0.3, 0.35]) {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 4.6), beamMat);
      beam.position.set(-0.35 + bzOff, 1.35, -1.75);
      beam.rotation.set(0.55, 0.08, 0.42);
      this.scene.add(beam);
      this._beamMeshes.push(beam);
    }

    // Slowly drifting 3D golden pixel dust motes
    const moteGeo = new THREE.BoxGeometry(0.045, 0.045, 0.045);
    const moteMat = new THREE.MeshBasicMaterial({ color: 0xffe8a3 });
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(moteGeo, moteMat);
      m.position.set(-2.4 + Math.random() * 4.4, 0.5 + Math.random() * 2.8, -3.2 + Math.random() * 3.0);
      this.scene.add(m);
      this._motes.push({ mesh: m, vy: 0.12 + Math.random() * 0.18, vx: 0.06 + Math.random() * 0.1 });
    }

    // Chunky carved-oak bedframe at (-2.1, 0, -1.6)
    const bed = new THREE.Group();
    bed.position.set(-2.1, 0, -1.6);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.62, 3.2), oakMat);
    base.position.y = 0.31;
    base.castShadow = true;
    base.receiveShadow = true;
    bed.add(base);
    // Tall carved headboard & posts
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.75, 0.22), oakDarkMat);
    headboard.position.set(0, 0.88, -1.56);
    bed.add(headboard);
    for (const px of [-1.06, 1.06]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.05, 0.24), oakDarkMat);
      post.position.set(px, 1.02, -1.56);
      bed.add(post);
      const footPost = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.02, 0.22), oakDarkMat);
      footPost.position.set(px, 0.51, 1.56);
      bed.add(footPost);
    }
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.34, 2.96), pillowMat);
    mattress.position.set(0, 0.72, 0);
    bed.add(mattress);
    // Plump layered white pillows
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.34, 0.68), pillowMat);
    p1.position.set(0, 1.02, -1.08);
    p1.rotation.x = 0.22;
    bed.add(p1);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.26, 0.54), pillowMat);
    p2.position.set(0, 1.24, -1.16);
    p2.rotation.x = 0.35;
    bed.add(p2);
    // Cozy red-ochre patchwork pixel quilt draped over lower bed & Abuelo
    this._quiltMesh = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.48, 2.1), quiltMat);
    this._quiltMesh.position.set(0, 0.94, 0.42);
    this._quiltMesh.castShadow = true;
    bed.add(this._quiltMesh);
    this.scene.add(bed);

    // Wooden bedside nightstand at (-0.48, 0, -2.55)
    const stand = new THREE.Group();
    stand.position.set(-0.48, 0, -2.55);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.92, 0.72), oakMat);
    box.position.y = 0.46;
    box.castShadow = true;
    stand.add(box);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 0.8), oakDarkMat);
    top.position.y = 0.94;
    stand.add(top);
    // Glowing ceramic bedside lamp
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.24, 6), clayMat);
    lampBase.position.set(-0.22, 1.11, -0.1);
    stand.add(lampBase);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 0.26, 6), new THREE.MeshBasicMaterial({ color: 0xffe29c }));
    shade.position.set(-0.22, 1.32, -0.1);
    stand.add(shade);
    // Framed tiny La Tomatina photo
    const photo = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.06), new THREE.MeshStandardMaterial({ map: t.bedroomPoster }));
    photo.position.set(0.22, 1.16, -0.16);
    photo.rotation.y = -0.25;
    stand.add(photo);
    // Clay mug
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.075, 0.16, 6), pillowMat);
    mug.position.set(0.06, 1.07, 0.14);
    stand.add(mug);
    this.scene.add(stand);

    // 3D folded crimson festival bandana (moves from nightstand -> Player's hand -> Player's head!)
    this._bandanaProp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.24), bandMat);
    this._bandanaProp.position.set(-0.26, 1.03, -2.35);
    this.scene.add(this._bandanaProp);

    // Golden sparkle pixel cubes around the bandana handoff
    const spGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
    const spMat = new THREE.MeshBasicMaterial({ color: 0xffe866 });
    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Mesh(spGeo, spMat);
      sp.visible = false;
      this.scene.add(sp);
      this._sparkles.push(sp);
    }

    // Left wall wooden shelf w/ terracotta potted plant, tomato preserve jars & vintage festival poster!
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 2.6), oakDarkMat);
    shelf.position.set(-4.72, 2.25, -1.6);
    this.scene.add(shelf);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.26, 6), clayMat);
    pot.position.set(-4.68, 2.43, -2.35);
    this.scene.add(pot);
    for (let i = 0; i < 4; i++) {
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.14), leafMat);
      leaf.position.set(-4.68, 2.66, -2.35 + (i - 1.5) * 0.08);
      leaf.rotation.x = (i - 1.5) * 0.35;
      this.scene.add(leaf);
    }
    for (const jz of [-1.45, -1.0]) {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 6), glassJarMat);
      jar.position.set(-4.68, 2.45, jz);
      this.scene.add(jar);
    }
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.65), new THREE.MeshStandardMaterial({ map: t.bedroomPoster, roughness: 0.8 }));
    poster.rotation.y = Math.PI / 2;
    poster.position.set(-4.95, 2.15, 0.35);
    this.scene.add(poster);
  }

  _buildCharacterHead(isAbuelo, withRedBandana = false) {
    const t = this.textures;
    const headGroup = new THREE.Group();
    const skinPlain = new THREE.MeshStandardMaterial({ color: isAbuelo ? 0xdca176 : 0xe8a87c, flatShading: true, roughness: 0.78 });
    const faceMat = new THREE.MeshStandardMaterial({ map: isAbuelo ? t.abueloFace : t.playerFace, flatShading: true, roughness: 0.76 });
    const hairMat = new THREE.MeshStandardMaterial({ map: isAbuelo ? t.mayorHair : t.playerHair, flatShading: true, roughness: 0.8 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, flatShading: true, roughness: 0.8 });

    // Front face is local +Z (BoxGeometry index 4)
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.58), [skinPlain, skinPlain, hairMat, skinPlain, faceMat, hairMat]);
    head.castShadow = true;
    headGroup.add(head);

    const hairTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, isAbuelo ? 0.14 : 0.2, 0.62),
      isAbuelo ? new THREE.MeshStandardMaterial({ color: 0xcbd5e1, flatShading: true, roughness: 0.86 }) : hairMat
    );
    hairTop.position.set(0, isAbuelo ? 0.34 : 0.34, -0.02);
    headGroup.add(hairTop);

    if (isAbuelo) {
      // Thick bushy silver-white 3D handlebar mustache!
      const stache = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.1), whiteMat);
      stache.position.set(0, -0.1, 0.32);
      headGroup.add(stache);
      for (const side of [-1, 1]) {
        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.1), whiteMat);
        tip.position.set(side * 0.27, -0.07, 0.31);
        tip.rotation.z = side * 0.38;
        headGroup.add(tip);
      }
    } else if (withRedBandana) {
      const bandMat = new THREE.MeshStandardMaterial({ map: t.thugBandanaClean, flatShading: true });
      const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.17, 0.62), bandMat);
      wrap.position.set(0, 0.18, 0);
      headGroup.add(wrap);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.08), bandMat);
      tail.position.set(0.1, 0.04, -0.35);
      tail.rotation.set(0.35, 0, 0.22);
      headGroup.add(tail);
    }
    return headGroup;
  }

  _buildCharacters() {
    const t = this.textures;
    const creamShirt = new THREE.MeshStandardMaterial({ color: 0xf4ecdc, flatShading: true, roughness: 0.86 });
    const whiteShirt = new THREE.MeshStandardMaterial({ map: t.sleeveWhite, flatShading: true, roughness: 0.86 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2a3145, flatShading: true, roughness: 0.88 });
    const skinAbuelo = new THREE.MeshStandardMaterial({ color: 0xdca176, flatShading: true, roughness: 0.78 });
    const skinPlayer = new THREE.MeshStandardMaterial({ color: 0xe8a87c, flatShading: true, roughness: 0.78 });
    const bandMat = new THREE.MeshStandardMaterial({ map: t.thugBandanaClean, flatShading: true });

    // 3D ABUELO propped up in bed at (-2.1, 0.56, -2.3)
    this._abueloGroup = new THREE.Group();
    this._abueloGroup.position.set(-2.1, 0.56, -2.3);
    this._abueloTorso = new THREE.Group();
    const aBody = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.92, 0.5), creamShirt);
    aBody.position.y = 0.46;
    aBody.castShadow = true;
    this._abueloTorso.add(aBody);
    this._abueloHead = this._buildCharacterHead(true, false);
    this._abueloHead.position.set(0, 1.18, 0.05);
    this._abueloTorso.add(this._abueloHead);
    // Abuelo's articulated right arm (holds out red bandana on Lines 4–5!)
    this._abueloRightArm = new THREE.Group();
    this._abueloRightArm.position.set(0.54, 0.78, 0.02);
    const aArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.68, 0.24), creamShirt);
    aArm.position.y = -0.32;
    this._abueloRightArm.add(aArm);
    const aHand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.22), skinAbuelo);
    aHand.position.y = -0.7;
    this._abueloRightArm.add(aHand);
    this._abueloTorso.add(this._abueloRightArm);
    this._abueloGroup.add(this._abueloTorso);
    this.scene.add(this._abueloGroup);

    // 3D PLAYER standing faithfully beside the bed at (0.35, 0, -1.0)
    this._playerGroup = new THREE.Group();
    this._playerGroup.position.set(0.35, 0, -1.0);
    this._playerGroup.rotation.y = -Math.PI * 0.62;
    for (const lx of [-0.18, 0.18]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.88, 0.28), pantsMat);
      leg.position.set(lx, 0.44, 0);
      leg.castShadow = true;
      this._playerGroup.add(leg);
    }
    this._playerTorso = new THREE.Group();
    this._playerTorso.position.y = 0.88;
    const pBody = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.94, 0.48), whiteShirt);
    pBody.position.y = 0.47;
    pBody.castShadow = true;
    this._playerTorso.add(pBody);

    this._playerHead = this._buildCharacterHead(false, false);
    this._playerHead.position.set(0, 1.2, 0);
    this._playerTorso.add(this._playerHead);

    // Forehead crimson bandana (visible on Line 6!)
    this._playerBandanaWear = new THREE.Group();
    const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.17, 0.62), bandMat);
    wrap.position.set(0, 0.18, 0);
    this._playerBandanaWear.add(wrap);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.08), bandMat);
    tail.position.set(0.1, 0.04, -0.35);
    tail.rotation.set(0.35, 0, 0.22);
    this._playerBandanaWear.add(tail);
    this._playerBandanaWear.visible = false;
    this._playerHead.add(this._playerBandanaWear);

    // Articulated left/right arms
    this._playerLeftArm = new THREE.Group();
    this._playerLeftArm.position.set(-0.54, 0.84, 0);
    const plA = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.24), whiteShirt);
    plA.position.y = -0.34;
    this._playerLeftArm.add(plA);
    const plH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.22), skinPlayer);
    plH.position.y = -0.74;
    this._playerLeftArm.add(plH);
    this._playerTorso.add(this._playerLeftArm);

    this._playerRightArm = new THREE.Group();
    this._playerRightArm.position.set(0.54, 0.84, 0);
    const prA = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.24), whiteShirt);
    prA.position.y = -0.34;
    this._playerRightArm.add(prA);
    const prH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.22), skinPlayer);
    prH.position.y = -0.74;
    this._playerRightArm.add(prH);
    this._playerTorso.add(this._playerRightArm);

    this._playerGroup.add(this._playerTorso);
    this.scene.add(this._playerGroup);
  }

  _buildPortraitStage() {
    this.portraitScene.background = new THREE.Color(0xd9b583);
    const hemi = new THREE.HemisphereLight(0xfff0d4, 0x8d5b34, 1.35);
    this.portraitScene.add(hemi);
    const key = new THREE.DirectionalLight(0xffdfa8, 1.7);
    key.position.set(1.5, 1.8, 2.5);
    this.portraitScene.add(key);

    // Live 3D Abuelo portrait bust
    this._pAbuelo = new THREE.Group();
    const aBust = this._buildCharacterHead(true, false);
    this._pAbuelo.add(aBust);
    const aShoulders = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 0.5), new THREE.MeshStandardMaterial({ color: 0xf4ecdc, flatShading: true }));
    aShoulders.position.y = -0.58;
    this._pAbuelo.add(aShoulders);
    this._pAbueloBandana = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.14), new THREE.MeshStandardMaterial({ map: this.textures.thugBandanaClean, flatShading: true }));
    this._pAbueloBandana.position.set(0.36, -0.22, 0.26);
    this._pAbueloBandana.visible = false;
    this._pAbuelo.add(this._pAbueloBandana);
    this.portraitScene.add(this._pAbuelo);

    // Live 3D Player portrait bust (without & with red bandana!)
    this._pPlayer = new THREE.Group();
    const pBust = this._buildCharacterHead(false, false);
    this._pPlayer.add(pBust);
    const pShoulders = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.55, 0.48), new THREE.MeshStandardMaterial({ map: this.textures.sleeveWhite, flatShading: true }));
    pShoulders.position.y = -0.58;
    this._pPlayer.add(pShoulders);
    this._pPlayerBandana = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.17, 0.62), new THREE.MeshStandardMaterial({ map: this.textures.thugBandanaClean, flatShading: true }));
    this._pPlayerBandana.position.set(0, 0.18, 0);
    this._pPlayerBandana.visible = false;
    this._pPlayer.add(this._pPlayerBandana);
    this.portraitScene.add(this._pPlayer);
  }

  start(onFinish) {
    this._ensureBuilt();
    this.onFinish = onFinish;
    this.active = true;
    this.lineIndex = 0;
    this.lineTime = 0;
    this.charCount = 0;
    this.typeAccum = 0;
    this.lineComplete = false;
    this.time = 0;
    this.rumbleTimer = 0;
    this.bandanaProgress = 0;
    this.sparkleTimer = 0;

    this._playerBandanaWear.visible = false;
    this._playerGroup.position.set(0.35, 0, -1.0);
    this._playerGroup.rotation.y = -Math.PI * 0.62;
    this._bandanaProp.visible = true;
    this._bandanaProp.position.set(-0.26, 1.03, -2.35);

    if (this.goldFlash) this.goldFlash.style.opacity = '0';
    if (this.overlay) this.overlay.classList.add('is-visible');
    this._applyLine(0, true);
  }

  skip() {
    if (!this.active) return;
    this._completeImmediately();
  }

  _completeImmediately() {
    this.active = false;
    if (this.goldFlash) this.goldFlash.style.opacity = '0';
    if (this.overlay) this.overlay.classList.remove('is-visible');
    // Strictly restore full-screen viewport & disable scissor test!
    if (this.renderer) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, Math.max(1, rect.width), Math.max(1, rect.height));
    }
    if (this.sound) this.sound.stopCutsceneMusic();
    if (this.onFinish) {
      const cb = this.onFinish;
      this.onFinish = null;
      cb();
    }
  }

  advance() {
    if (!this.active) return;
    const entry = DIALOGUE_SCRIPT[this.lineIndex];
    if (!this.lineComplete) {
      this.charCount = entry.text.length;
      this.lineComplete = true;
      if (this.textEl) this.textEl.textContent = entry.text;
      if (this.nextArrow) this.nextArrow.classList.add('is-visible');
      return;
    }

    if (this.lineIndex < DIALOGUE_SCRIPT.length - 1) {
      this.lineIndex++;
      this._applyLine(this.lineIndex, false);
    } else {
      this._completeImmediately();
    }
  }

  _applyLine(idx, snapCamera) {
    const entry = DIALOGUE_SCRIPT[idx];
    this.lineTime = 0;
    this.charCount = 0;
    this.typeAccum = 0;
    this.lineComplete = false;
    if (this.speakerEl) this.speakerEl.textContent = entry.speaker;
    if (this.textEl) this.textEl.textContent = '';
    if (this.nextArrow) this.nextArrow.classList.remove('is-visible');

    const shot = SHOT_DEFS[idx];
    if (snapCamera && shot) {
      this.camera.position.copy(shot.p0);
      this._camTarget.copy(shot.t0);
      this.camera.lookAt(this._camTarget);
    }

    // Live 3D speaker portrait swap
    this._pAbuelo.visible = entry.speaker === 'ABUELO';
    this._pPlayer.visible = entry.speaker === 'YOU';
    this._pAbueloBandana.visible = entry.speaker === 'ABUELO' && entry.emotion === 'determined';
    this._pPlayerBandana.visible = entry.speaker === 'YOU' && entry.emotion === 'fired_up';

    if (idx === 2) {
      this.rumbleTimer = 1.1;
      if (this.sound) this.sound.playWindowRumble();
    } else if (idx === 3) {
      this.sparkleTimer = 1.8;
      if (this.sound) this.sound.playBandanaChime();
    } else if (idx === 5) {
      this._playerBandanaWear.visible = true;
      this._bandanaProp.visible = false;
      if (this.sound) this.sound.playDistantBusHorn();
    }
  }

  update(rawDelta) {
    if (!this.active) return;
    const dt = Math.min(rawDelta, 0.05);
    this.time += dt;
    this.lineTime += dt;

    // Typewriter reveal (~28ms/char) + soft Stardew voice blips
    const entry = DIALOGUE_SCRIPT[this.lineIndex];
    if (!this.lineComplete && entry) {
      this.typeAccum += dt;
      while (this.typeAccum >= 0.028 && this.charCount < entry.text.length) {
        this.typeAccum -= 0.028;
        this.charCount++;
        const ch = entry.text[this.charCount - 1];
        if (this.charCount % 3 === 1 && ch !== ' ' && ch !== '.' && ch !== ',') {
          if (this.sound) this.sound.playDialogueBlip(entry.speaker);
        }
      }
      if (this.textEl) this.textEl.textContent = entry.text.slice(0, this.charCount);
      if (this.charCount >= entry.text.length) {
        this.lineComplete = true;
        if (this.nextArrow) this.nextArrow.classList.add('is-visible');
      }
    }

    if (this.rumbleTimer > 0) this.rumbleTimer = Math.max(0, this.rumbleTimer - dt);
    if (this.sparkleTimer > 0) this.sparkleTimer = Math.max(0, this.sparkleTimer - dt);

    // Line 3: outside cyan & red municipal sirens flicker through the shutter slats!
    if (this.lineIndex === 2) {
      const flash = Math.sin(this.time * 18) > 0;
      this._sirenCyan.intensity = flash ? 4.8 : 0.4;
      this._sirenRed.intensity = flash ? 0.4 : 4.8;
      this._winSkyMesh.material.color.setHex(flash ? 0x62d8ff : 0xff6e5e);
    } else {
      this._sirenCyan.intensity = 0;
      this._sirenRed.intensity = 0;
      this._winSkyMesh.material.color.setHex(this.lineIndex === 5 ? 0xffe8a3 : 0xffd996);
    }

    // Drifting golden 3D dust motes
    for (const m of this._motes) {
      m.mesh.position.y += m.vy * dt;
      m.mesh.position.x += m.vx * dt;
      if (m.mesh.position.y > 3.5 || m.mesh.position.x > 2.4) {
        m.mesh.position.set(-2.2 + Math.random() * 3.0, 0.55, -3.1 + Math.random() * 2.4);
      }
    }

    // Bandana handoff & golden sparkles on Lines 4–5
    if (this.lineIndex >= 3 && this.lineIndex < 5) {
      this.bandanaProgress = Math.min(1, this.bandanaProgress + dt * 1.1);
      const bx = -0.26 + (-0.95 - (-0.26)) * this.bandanaProgress;
      const by = 1.03 + 0.45 * Math.sin(this.bandanaProgress * Math.PI * 0.5);
      const bz = -2.35 + (-1.5 - (-2.35)) * this.bandanaProgress;
      this._bandanaProp.position.set(bx, by, bz);
      this._bandanaProp.rotation.y += dt * 1.6;
      for (let i = 0; i < this._sparkles.length; i++) {
        const sp = this._sparkles[i];
        sp.visible = this.sparkleTimer > 0;
        const ang = this.time * 4 + (i * Math.PI * 2) / this._sparkles.length;
        sp.position.set(bx + Math.cos(ang) * 0.28, by + Math.sin(ang * 1.5) * 0.16, bz + Math.sin(ang) * 0.28);
      }
    } else {
      for (const sp of this._sparkles) sp.visible = false;
    }

    // Line 6: heroic turn toward the sunlit doorway + golden sunlight flare!
    if (this.lineIndex === 5) {
      const targetYaw = Math.PI * 0.42;
      this._playerGroup.rotation.y += (targetYaw - this._playerGroup.rotation.y) * Math.min(1, dt * 4.5);
      this._playerGroup.position.x += (1.35 - this._playerGroup.position.x) * Math.min(1, dt * 0.9);
      if (this.goldFlash) {
        this.goldFlash.style.opacity = `${Math.min(0.36, this.lineTime * 0.16).toFixed(2)}`;
      }
    }

    // Crisp 9 FPS stepped character animations matching the main game!
    this.animAccum += dt;
    if (this.animAccum >= 1 / 9) {
      this.animAccum %= 1 / 9;
      const breathe = Math.sin(this.time * 2.3) > 0 ? 0.03 : 0;
      const talkBob = !this.lineComplete && Math.floor(this.time * 8) % 2 === 0 ? 0.08 : 0;

      // Abuelo gentle breathing, talking nods & bandana offer
      this._abueloTorso.position.y = breathe;
      this._abueloHead.rotation.x = entry.speaker === 'ABUELO' ? talkBob - 0.06 : 0.04;
      this._abueloHead.rotation.y = this.lineIndex === 2 ? -0.25 : 0.28;
      this._abueloRightArm.rotation.x = this.lineIndex >= 3 ? -1.35 : -0.2;

      // Player breathing, leaning in on Lines 1–3, reaching out on Line 4!
      this._playerTorso.position.y = 0.88 + (Math.sin(this.time * 2.0) > 0.2 ? 0.025 : 0);
      this._playerHead.rotation.x = entry.speaker === 'YOU' ? -talkBob : 0.1;
      this._playerRightArm.rotation.x = this.lineIndex === 3 || this.lineIndex === 4 ? -1.1 : -0.15;
      this._playerLeftArm.rotation.x = this.lineIndex === 3 ? -0.65 : 0.1;

      // Live 3D portrait subtle stepped nod!
      const pNode = entry.speaker === 'ABUELO' ? this._pAbuelo : this._pPlayer;
      pNode.rotation.y = Math.sin(this.time * 1.4) * 0.14;
      pNode.rotation.x = !this.lineComplete ? (Math.floor(this.time * 9) % 2 === 0 ? -0.06 : 0.03) : 0;
    }

    // Smooth cinematic camera dolly across active shot + subtle rumble shake on Line 3
    const shot = SHOT_DEFS[this.lineIndex];
    if (shot) {
      const k = Math.min(1, this.lineTime / 6.5);
      this._desiredCamPos.lerpVectors(shot.p0, shot.p1, k);
      this._desiredTarget.lerpVectors(shot.t0, shot.t1, k);
      this.camera.position.lerp(this._desiredCamPos, Math.min(1, dt * 3.8));
      this._camTarget.lerp(this._desiredTarget, Math.min(1, dt * 4.5));
      if (this.rumbleTimer > 0) {
        this.camera.position.x += (Math.random() - 0.5) * 0.08;
        this.camera.position.y += (Math.random() - 0.5) * 0.06;
      }
      this.camera.lookAt(this._camTarget);
    }

    this._renderDualPass();
  }

  /** Renders full-screen 3D bedroom AND live 3D speaker portrait inside the Stardew dialogue box! */
  _renderDualPass() {
    const r = this.renderer;
    if (!r) return;
    const canvasRect = r.domElement.getBoundingClientRect();
    const cw = Math.max(1, canvasRect.width);
    const ch = Math.max(1, canvasRect.height);

    this.camera.aspect = cw / ch;
    this.camera.updateProjectionMatrix();

    r.setScissorTest(false);
    r.setViewport(0, 0, cw, ch);
    r.clear();
    r.render(this.scene, this.camera);

    // Scissor-render the real 3D close-up speaker bust inside the carved wooden portrait box!
    if (this.portraitFrame) {
      const pRect = this.portraitFrame.getBoundingClientRect();
      if (pRect.width > 12 && pRect.height > 12) {
        const inset = 4; // Tuck strictly inside the 4px carved wood border
        const vx = Math.max(0, pRect.left - canvasRect.left + inset);
        const vy = Math.max(0, canvasRect.bottom - pRect.bottom + inset);
        const vw = Math.max(1, Math.min(cw - vx, pRect.width - inset * 2));
        const vh = Math.max(1, Math.min(ch - vy, pRect.height - inset * 2));
        this.portraitCamera.aspect = vw / vh;
        this.portraitCamera.updateProjectionMatrix();
        r.setScissorTest(true);
        r.setViewport(vx, vy, vw, vh);
        r.setScissor(vx, vy, vw, vh);
        r.clear();
        r.render(this.portraitScene, this.portraitCamera);
        r.setScissorTest(false);
        r.setViewport(0, 0, cw, ch);
      }
    }
  }

  dispose() {
    if (this.overlay) this.overlay.removeEventListener('click', this._onClick);
    if (this.skipBtn) this.skipBtn.removeEventListener('click', this._onSkip);
    window.removeEventListener('keydown', this._onKeyDown);
  }
}
