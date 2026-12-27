import * as THREE from 'three';

/**
 * Deterministic PRNG (Mulberry32) so every pixel texture is reproducible.
 * @param {number} seed
 * @returns {() => number}
 */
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

/** Simple 2x2 Bayer checkerboard helper for retro indie pixel dithering. */
function bayer2(x, y) {
  return ((x & 1) * 2 + (y & 1) * 3) % 4;
}

/**
 * Helper to create a razor-sharp CanvasTexture with NearestFilter & no mipmaps.
 * @param {number} width
 * @param {number} height
 * @param {(ctx: CanvasRenderingContext2D, w: number, h: number) => void} drawFn
 * @param {object} [opts]
 * @returns {THREE.CanvasTexture}
 */
function makePixelTexture(width, height, drawFn, opts = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = opts.wrapS ?? THREE.RepeatWrapping;
  tex.wrapT = opts.wrapT ?? THREE.RepeatWrapping;
  if (opts.repeatX || opts.repeatY) {
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  tex.needsUpdate = true;
  return tex;
}

function px(ctx, x, y, color, w = 1, h = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/**
 * Tiny 3x5 bitmap font strictly for crisp pixel-art banner lettering ("LA TOMATINA").
 */
const BITMAP_FONT = {
  A: ['010', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  L: ['100', '100', '100', '100', '111'],
  M: ['101', '111', '101', '101', '101'],
  N: ['111', '101', '101', '101', '101'],
  O: ['111', '101', '101', '101', '111'],
  T: ['111', '010', '010', '010', '010'],
  ' ': ['00', '00', '00', '00', '00'],
};

/**
 * Procedural Megabonk-style pixel-art texture library (16x16 & 32x32).
 * Zero external image files; every texture uses NearestFilter & generateMipmaps = false.
 */
export class PixelTextures {
  constructor() {
    this._all = [];

    this.cobblestone = this._track(this._createCobblestone());
    this.sidewalk = this._track(this._createSidewalk());
    this.stuccoCream = this._track(this._createStucco(['#f5ead6', '#ede0c7', '#e5d4b6', '#faf2e4'], 101));
    this.stuccoOchre = this._track(this._createStucco(['#e5a94c', '#dc9b3b', '#f0ba5d', '#cf8d32'], 202));
    this.stuccoTerracotta = this._track(this._createStucco(['#d67a54', '#cc6b47', '#df8c68', '#bf5e3c'], 303));
    this.roofTile = this._track(this._createRoofTile());
    this.woodPlank = this._track(this._createWoodPlank());
    this.crateSide = this._track(this._createCrateSide());
    this.cartWheel = this._track(this._createCartWheel());
    this.awningStripe = this._track(this._createAwningStripe());
    this.archedDoor = this._track(this._createArchedDoor());
    this.windowTerracotta = this._track(this._createShutteredWindow('#b84b2e', '#943820'));
    this.windowTeal = this._track(this._createShutteredWindow('#2d7e73', '#1f5e56'));
    this.ironBars = this._track(this._createIronBars());
    this.stoneFountain = this._track(this._createStoneFountain());
    this.water = this._track(this._createWater());
    this.tomatoSkin = this._track(this._createTomatoSkin());
    this.cityHallMarble = this._track(this._createMarble());
    this.goldTrim = this._track(this._createGold());
    this.glowMarker = this._track(this._createGlowMarker());
    this.welcomeBanner = this._track(this._createWelcomeBanner());
    this.skyGradient = this._track(this._createSkyGradient());
    this.flagRed = this._track(this._createFlagCloth('#e32d35', '#b51822'));
    this.flagGold = this._track(this._createFlagCloth('#f9c83c', '#d99e1a'));
    this.flagWhite = this._track(this._createFlagCloth('#fbf6eb', '#ded3bf'));
    this.handSkin = this._track(this._createHandSkin());
    this.sleeveWhite = this._track(this._createLinenSleeve());
    this.wristbandRed = this._track(this._createWristband());
    this.hardTomatoSkin = this._track(this._createHardTomatoSkin());
    this.chiliTomatoSkin = this._track(this._createChiliTomatoSkin());
    this.soapBombSkin = this._track(this._createSoapBombSkin());
    this.stuccoBlue = this._track(this._createStucco(['#d8e7f4', '#c2d8ea', '#eaf3fb', '#a5c2dc'], 404));
    this.suitCharcoal = this._track(this._createSuitCharcoal());
    this.bandanaRed = this._track(this._createBandanaRed());
    this.civShirt = this._track(this._createCivShirt());
    this.busWhite = this._track(this._createBusPanel('#f8f9fb', '#dde4ee'));
    this.busNavy = this._track(this._createBusPanel('#1e3a6e', '#14274c'));
    this.busBrushCyan = this._track(this._createBusPanel('#00d4ff', '#0098cc'));
    this.waterStream = this._track(this._createWaterStream());
    this.waterFoam = this._track(this._createWaterFoam());

    // Neat, clean 32x32 Megabonk character overhaul textures (Thugs & Mayor)
    this.thugJacket = this._track(this._createThugJacket('#2f3542', '#222731', '#e82934'));
    this.thugJacketGuard = this._track(this._createThugJacket('#1f3358', '#152340', '#f6c445'));
    this.thugSleeve = this._track(this._createThugSleeve('#2f3542', '#1d222b'));
    this.thugSleeveGuard = this._track(this._createThugSleeve('#1f3358', '#142038'));
    this.thugPants = this._track(this._createThugPants('#262b36', '#16181f'));
    this.thugFace = this._track(this._createThugFace('#e82934'));
    this.thugFaceGuard = this._track(this._createThugFace('#f6c445'));
    this.thugBandanaClean = this._track(this._createThugBandanaClean('#e82934', '#ffd652'));
    this.thugBandanaGuard = this._track(this._createThugBandanaClean('#f6c445', '#fff4b0'));

    this.mayorSuit = this._track(this._createMayorSuit());
    this.mayorSleeve = this._track(this._createMayorSleeve());
    this.mayorFace = this._track(this._createMayorFace());
    this.mayorHair = this._track(this._createMayorHair());
    this.mayorSash = this._track(this._createMayorSash());
    this.mayorMegaphone = this._track(this._createMayorMegaphone());
    this.mayorSplatDecal = this._track(this._createMayorSplatDecal());

    // 3D Intro Cutscene cozy Spanish bedroom diorama & character textures
    this.bedroomFloor = this._track(this._createBedroomFloor());
    this.bedroomQuilt = this._track(this._createBedroomQuilt());
    this.bedroomRug = this._track(this._createBedroomRug());
    this.bedroomPoster = this._track(this._createBedroomPoster());
    this.abueloFace = this._track(this._createAbueloFace());
    this.abueloShirt = this._track(this._createCivShirt()); // reused warm cream shirt Base
    this.playerFace = this._track(this._createPlayerFace());
    this.playerHair = this._track(this._createPlayerHair());
  }

  _track(tex) {
    this._all.push(tex);
    return tex;
  }

  /**
   * Creates a crisp NearestFilter clone with custom tiling repeat.
   * @param {THREE.CanvasTexture} base
   * @param {number} rx
   * @param {number} ry
   * @returns {THREE.CanvasTexture}
   */
  repeat(base, rx, ry) {
    const tex = base.clone();
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.needsUpdate = true;
    return this._track(tex);
  }

  _createCobblestone() {
    const rand = mulberry32(11);
    const stones = ['#d9c7ad', '#cfb99c', '#e2d2b9', '#c4ad8f', '#cbb396'];
    return makePixelTexture(32, 32, (ctx, w, h) => {
      // Dark weathered mortar base
      px(ctx, 0, 0, '#786654', w, h);

      const rows = 4;
      const cols = 4;
      const cw = w / cols;
      const ch = h / rows;

      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cw / 2);
        for (let c = -1; c <= cols; c++) {
          const sx = Math.floor(c * cw + offset);
          const sy = Math.floor(r * ch);
          const base = stones[Math.floor(rand() * stones.length)];

          for (let py = 1; py < ch; py++) {
            for (let pxx = 1; pxx < cw; pxx++) {
              const tx = sx + pxx;
              const ty = sy + py;
              if (tx < 0 || tx >= w || ty < 0 || ty >= h) continue;

              // Rounded corner skip for warm organic pixel stone look
              if (
                (pxx === 1 || pxx === cw - 1) &&
                (py === 1 || py === ch - 1) &&
                rand() > 0.35
              ) {
                continue;
              }

              let col = base;
              if (py === 1) col = '#ede2cf'; // sunlit top lip
              else if (py === ch - 1 || pxx === cw - 1) col = '#9c866d'; // bevel shadow
              else if (rand() < 0.09) col = '#b39d82'; // speckle
              else if (bayer2(tx, ty) === 0 && rand() < 0.35) col = '#e6d8c3';
              px(ctx, tx, ty, col);
            }
          }

          // Subtle pixel stone crack on occasional cobbles
          if (rand() < 0.38) {
            const cx = sx + 2 + Math.floor(rand() * (cw - 4));
            const cy = sy + 2 + Math.floor(rand() * (ch - 4));
            if (cx >= 0 && cx < w && cy >= 0 && cy < h) {
              px(ctx, cx, cy, '#6b5948');
              if (cx + 1 < w && cy + 1 < h) px(ctx, cx + 1, cy + 1, '#85705c');
            }
          }
        }
      }
    });
  }

  _createSidewalk() {
    const rand = mulberry32(22);
    return makePixelTexture(16, 16, (ctx, w, h) => {
      px(ctx, 0, 0, '#9e8d77', w, h);
      const colors = ['#e5d9c6', '#dccdb6', '#ece2d1'];
      for (let by = 0; by < 2; by++) {
        for (let bx = 0; bx < 2; bx++) {
          const sx = bx * 8;
          const sy = by * 8;
          const col = colors[(bx + by) % colors.length];
          px(ctx, sx + 1, sy + 1, col, 7, 7);
          px(ctx, sx + 1, sy + 1, '#f4ecde', 6, 1);
          for (let i = 0; i < 4; i++) {
            px(ctx, sx + 1 + Math.floor(rand() * 6), sy + 2 + Math.floor(rand() * 5), '#d0bfa6');
          }
        }
      }
    });
  }

  _createStucco(palette, seed) {
    const rand = mulberry32(seed);
    return makePixelTexture(32, 32, (ctx, w, h) => {
      px(ctx, 0, 0, palette[0], w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const r = rand();
          if (y < 2 && bayer2(x, y) < 2) {
            px(ctx, x, y, palette[3]);
          } else if (y > h - 3 && bayer2(x, y) === 0) {
            px(ctx, x, y, palette[3]);
          } else if (r < 0.22) {
            px(ctx, x, y, palette[1]);
          } else if (r > 0.87) {
            px(ctx, x, y, palette[2]);
          } else if (r > 0.96) {
            px(ctx, x, y, palette[3]);
          }
        }
      }
      // Subtle stucco trowel horizontal scratches
      for (let i = 0; i < 10; i++) {
        const sx = Math.floor(rand() * (w - 4));
        const sy = Math.floor(rand() * h);
        px(ctx, sx, sy, palette[2], 3, 1);
      }
    });
  }

  _createRoofTile() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      px(ctx, 0, 0, '#8d361d', w, h);
      for (let row = 0; row < 4; row++) {
        const ry = row * 4;
        for (let col = 0; col < 4; col++) {
          const cx = col * 4 + (row % 2) * 2;
          for (let dx = 0; dx < 4; dx++) {
            const x = (cx + dx) % w;
            px(ctx, x, ry, '#e07a47');
            px(ctx, x, ry + 1, dx === 1 || dx === 2 ? '#d46338' : '#ba4e28');
            px(ctx, x, ry + 2, dx === 0 ? '#9c3b1e' : '#c7572f');
            px(ctx, x, ry + 3, '#742815');
          }
        }
      }
    });
  }

  _createWoodPlank() {
    const rand = mulberry32(33);
    return makePixelTexture(32, 32, (ctx, w, h) => {
      const tones = ['#9a653d', '#8c5934', '#a87248', '#7d4c2a'];
      for (let p = 0; p < 4; p++) {
        const py = p * 8;
        const base = tones[p % tones.length];
        px(ctx, 0, py, base, w, 7);
        px(ctx, 0, py, '#b88356', w, 1);
        px(ctx, 0, py + 7, '#4f2f1a', w, 1);
        for (let i = 0; i < 16; i++) {
          const gx = Math.floor(rand() * (w - 5));
          const gy = py + 1 + Math.floor(rand() * 5);
          px(ctx, gx, gy, rand() > 0.5 ? '#7a4a2a' : '#ad784d', 4, 1);
        }
        // Nail pixels at plank ends
        px(ctx, 2, py + 3, '#3c2d25');
        px(ctx, w - 3, py + 3, '#3c2d25');
      }
    });
  }

  _createCrateSide() {
    const rand = mulberry32(44);
    return makePixelTexture(32, 32, (ctx, w, h) => {
      // Inner recessed slats
      px(ctx, 0, 0, '#7e4e2d', w, h);
      for (let y = 4; y < h - 4; y += 6) {
        px(ctx, 4, y, '#8f5d38', w - 8, 5);
        px(ctx, 4, y, '#a47047', w - 8, 1);
        px(ctx, 4, y + 5, '#52301a', w - 8, 1);
      }

      // Diagonal brace slat
      for (let i = 0; i < 24; i++) {
        const x = 4 + i;
        const y = 26 - i;
        px(ctx, x, y, '#b57f50', 3, 2);
        px(ctx, x, y + 2, '#693d20', 3, 1);
      }

      // Thick outer wooden frame border
      px(ctx, 0, 0, '#a87243', w, 4);
      px(ctx, 0, h - 4, '#8a5931', w, 4);
      px(ctx, 0, 0, '#9e683b', 4, h);
      px(ctx, w - 4, 0, '#7d4d29', 4, h);

      // Crisp inner shadow & outer bevel
      px(ctx, 0, 0, '#c69362', w, 1);
      px(ctx, 0, h - 1, '#4f2f19', w, 1);
      px(ctx, 4, 4, '#4d2c17', w - 8, 1);

      // Corner nails + pixel dust
      for (const [nx, ny] of [
        [2, 2],
        [29, 2],
        [2, 29],
        [29, 29],
      ]) {
        px(ctx, nx, ny, '#2e2624');
      }
      for (let i = 0; i < 12; i++) {
        px(ctx, 5 + Math.floor(rand() * 22), 5 + Math.floor(rand() * 22), '#693d22');
      }
    });
  }

  _createCartWheel() {
    return makePixelTexture(
      32,
      32,
      (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        const cx = 15.5;
        const cy = 15.5;

        // Iron tire + wooden rim
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const dx = x - cx;
            const dy = y - cy;
            const d = Math.hypot(dx, dy);
            if (d <= 15.2 && d >= 13.6) px(ctx, x, y, '#383436');
            else if (d < 13.6 && d >= 10.8) px(ctx, x, y, d > 12.2 ? '#a56e40' : '#7c4c29');
            else if (d < 3.6) px(ctx, x, y, d < 1.8 ? '#4a4547' : '#8d5a34');
          }
        }

        // 8 crisp pixel spokes
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4;
          for (let r = 3; r <= 11; r += 0.5) {
            const sx = Math.round(cx + Math.cos(ang) * r);
            const sy = Math.round(cy + Math.sin(ang) * r);
            px(ctx, sx, sy, i % 2 === 0 ? '#9c663b' : '#85532c', 2, 2);
          }
        }
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  _createAwningStripe() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const isRed = Math.floor(x / 4) % 2 === 0;
          const dither = bayer2(x, y) === 0;
          if (isRed) {
            px(ctx, x, y, dither ? '#ea3d42' : '#d62831');
          } else {
            px(ctx, x, y, dither ? '#ffffff' : '#f4ebdc');
          }
        }
      }
      // Subtle gold accent edge trim near bottom
      px(ctx, 0, h - 2, '#f3bd41', w, 1);
      px(ctx, 0, h - 1, '#9c161d', w, 1);
    });
  }

  _createArchedDoor() {
    return makePixelTexture(
      32,
      32,
      (ctx, w, h) => {
        px(ctx, 0, 0, '#51311e', w, h);
        // Vertical door planks
        for (let x = 2; x < w - 2; x += 5) {
          px(ctx, x, 2, '#693f26', 4, h - 2);
          px(ctx, x, 2, '#7d4d2f', 1, h - 2);
          px(ctx, x + 4, 2, '#3a2113', 1, h - 2);
        }
        // Horizontal iron strap hinges
        for (const hy of [10, 22]) {
          px(ctx, 3, hy, '#2e292b', w - 6, 2);
          for (let sx = 5; sx < w - 4; sx += 6) px(ctx, sx, hy, '#5e5659');
        }
        // Brass ring handle
        px(ctx, 21, 16, '#f4c043', 3, 3);
        px(ctx, 22, 17, '#3a2113');
        // Dark outer frame
        px(ctx, 0, 0, '#2c190f', 2, h);
        px(ctx, w - 2, 0, '#2c190f', 2, h);
        px(ctx, 0, 0, '#2c190f', w, 2);
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  _createShutteredWindow(shutterMain, shutterDark) {
    return makePixelTexture(
      32,
      32,
      (ctx, w, h) => {
        // Warm outer stone frame
        px(ctx, 0, 0, '#e8dbc6', w, h);
        // Left & right shutters
        for (const sx of [1, 24]) {
          px(ctx, sx, 2, shutterMain, 7, 26);
          for (let ly = 4; ly < 27; ly += 3) {
            px(ctx, sx + 1, ly, shutterDark, 5, 1);
          }
          px(ctx, sx, 2, '#fff0dc', 7, 1);
        }
        // Dark recessed interior glass with subtle diagonal sky glare
        px(ctx, 8, 2, '#24303e', 16, 26);
        px(ctx, 9, 4, '#3d5870', 4, 3);
        px(ctx, 10, 7, '#3d5870', 3, 2);
        px(ctx, 18, 16, '#33485c', 4, 3);
        // Mullion crossbars
        px(ctx, 15, 2, '#f4ead8', 2, 26);
        px(ctx, 8, 14, '#f4ead8', 16, 2);
        // Stone sill
        px(ctx, 0, 28, '#f5ebd8', w, 2);
        px(ctx, 0, 30, '#ab987d', w, 2);
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  _createIronBars() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      px(ctx, 0, 0, '#2a272c', w, 2);
      px(ctx, 0, 14, '#2a272c', w, 2);
      px(ctx, 0, 7, '#3c383f', w, 1);
      for (const bx of [1, 5, 9, 13]) {
        px(ctx, bx, 0, '#201e23', 2, h);
        // Decorative diamond curl center
        px(ctx, bx + 2, 6, '#353138', 1, 3);
      }
    });
  }

  _createStoneFountain() {
    const rand = mulberry32(55);
    return makePixelTexture(32, 32, (ctx, w, h) => {
      px(ctx, 0, 0, '#998b78', w, h);
      const colors = ['#dcd2c1', '#d2c6b3', '#e5dccb'];
      for (let row = 0; row < 4; row++) {
        const offset = (row % 2) * 8;
        for (let col = -1; col <= 2; col++) {
          const sx = col * 16 + offset;
          const sy = row * 8;
          px(ctx, sx + 1, sy + 1, colors[(row + col + 4) % 3], 15, 7);
          px(ctx, sx + 1, sy + 1, '#f2ebdc', 15, 1);
          for (let i = 0; i < 4; i++) {
            px(ctx, sx + 1 + Math.floor(rand() * 14), sy + 2 + Math.floor(rand() * 5), '#bcae99');
          }
        }
      }
    });
  }

  _createWater() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          px(ctx, x, y, bayer2(x, y) === 0 ? '#57c9e8' : '#3baad6');
        }
      }
      px(ctx, 2, 3, '#b8f0ff', 4, 1);
      px(ctx, 9, 8, '#b8f0ff', 5, 1);
      px(ctx, 4, 12, '#8ce2fa', 3, 1);
    });
  }

  _createTomatoSkin() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = bayer2(x, y);
          if (y < 3) px(ctx, x, y, d === 0 ? '#ff6454' : '#f03937');
          else if (y > 11) px(ctx, x, y, d === 0 ? '#9c1219' : '#b81720');
          else px(ctx, x, y, d === 0 ? '#f03436' : '#c91b22');
        }
      }
      // Bold chunky specular pixel highlight & rich bottom shadow edge
      px(ctx, 3, 2, '#ffb5a2', 4, 2);
      px(ctx, 4, 1, '#ffe4db', 2, 1);
      px(ctx, 1, 13, '#7d0d13', 14, 2);
    });
  }

  _createMarble() {
    const rand = mulberry32(77);
    return makePixelTexture(32, 32, (ctx, w, h) => {
      px(ctx, 0, 0, '#faf5ea', w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (rand() < 0.14) px(ctx, x, y, '#ede3d1');
        }
      }
      // Subtle diagonal marble veins
      for (let i = 0; i < 20; i++) {
        px(ctx, (i * 2) % w, (i + Math.floor(Math.sin(i * 0.5) * 2) + 32) % h, '#dfd1b8');
      }
      px(ctx, 0, 15, '#c9b898', w, 1);
      px(ctx, 15, 0, '#c9b898', 1, h);
    });
  }

  _createGold() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const b = bayer2(x, y);
          px(ctx, x, y, b === 0 ? '#ffe680' : b === 1 ? '#f5c036' : '#d6971c');
        }
      }
    });
  }

  _createGlowMarker() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      px(ctx, 0, 0, '#f5b82e', w, h);
      for (let x = 0; x < w; x++) {
        if (Math.floor(x / 4) % 2 === 0) {
          px(ctx, x, 2, '#fff8c9', 1, h - 4);
        }
      }
      px(ctx, 0, 0, '#fff3b0', w, 2);
      px(ctx, 0, h - 2, '#fff3b0', w, 2);
    });
  }

  _createFlagCloth(main, shade) {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          px(ctx, x, y, bayer2(x, y) === 0 ? main : shade);
        }
      }
    });
  }

  /** Bold chunky 16x16 Megabonk pixel-art skin texture with higher-contrast edge dither. */
  _createHandSkin() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = bayer2(x, y);
          const edge = x === 0 || x === w - 1;
          let col = '#e8a274';
          if (y < 4) {
            col = d === 0 ? '#ffdec2' : '#f7c59d';
          } else if (y > 11) {
            col = d === 0 ? '#ab653f' : '#c0754b';
          } else if (edge) {
            col = d === 0 ? '#bd734a' : '#d68b5f';
          } else {
            col = d === 0 ? '#f1b88e' : '#de9769';
          }
          px(ctx, x, y, col);
        }
      }
      // Crisp sunlit pixel highlight bar & bold knuckle crease
      px(ctx, 3, 2, '#ffead4', 5, 2);
      px(ctx, 2, 7, '#b56c44', 5, 1);
      px(ctx, 9, 10, '#a8603a', 4, 1);
    });
  }

  /** Bold chunky 16x16 cream festival linen sleeve with crisp edge dither. */
  _createLinenSleeve() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = bayer2(x, y);
          if (y < 4) px(ctx, x, y, d === 0 ? '#fffaf0' : '#f2e6cf');
          else if (y > 12) px(ctx, x, y, d === 0 ? '#bdae93' : '#cfbfa2');
          else px(ctx, x, y, d === 0 ? '#efe3cb' : '#dfd0b4');
        }
      }
      // Bold fold crease lines
      px(ctx, 0, 5, '#c4b293', w, 1);
      px(ctx, 0, 10, '#b5a283', w, 2);
      px(ctx, 0, 15, '#9e8b6d', w, 1);
    });
  }

  /** High-contrast 16x16 crimson & gold La Tomatina festival wristband. */
  _createWristband() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = bayer2(x, y);
          px(ctx, x, y, d === 0 ? '#f03038' : '#c4161e');
        }
      }
      px(ctx, 0, 0, '#780b10', w, 1);
      px(ctx, 0, 1, '#ffd652', w, 2);
      px(ctx, 0, 7, '#8f0f15', w, 2);
      px(ctx, 0, 13, '#ffd652', w, 2);
      px(ctx, 0, 15, '#780b10', w, 1);
    });
  }

  /** Dark spiky-looking enemy Hard Tomato texture (16x16 high-contrast dark crimson). */
  _createHardTomatoSkin() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = bayer2(x, y);
          if (y < 4) px(ctx, x, y, d === 0 ? '#c42129' : '#941219');
          else if (y > 11) px(ctx, x, y, d === 0 ? '#420508' : '#5e0a0f');
          else px(ctx, x, y, d === 0 ? '#8a0f16' : '#63090e');
        }
      }
      px(ctx, 3, 2, '#ff4d4d', 3, 2);
      px(ctx, 1, 13, '#2b0305', 14, 2);
    });
  }

  /** Matte dark charcoal Thug suit fabric (16x16 pixel-dithered). */
  _createSuitCharcoal() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = bayer2(x, y);
          if (x === 0 || x === w - 1) px(ctx, x, y, '#1c1b20');
          else px(ctx, x, y, d === 0 ? '#383640' : '#2a2830');
        }
      }
      px(ctx, 2, 1, '#4c4957', 4, 2);
      px(ctx, 0, 13, '#1a191e', w, 2);
    });
  }

  /** Bright red Thug bandana cloth (16x16 pixel-dithered). */
  _createBandanaRed() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = bayer2(x, y);
          px(ctx, x, y, d === 0 ? '#ff3338' : '#cc1820');
        }
      }
      px(ctx, 0, 2, '#ff8f7a', w, 1);
      px(ctx, 3, 8, '#ffd652', 2, 2);
      px(ctx, 10, 8, '#ffd652', 2, 2);
    });
  }

  /** Glowing molten orange-gold Spicy Chili tomato texture (16x16). */
  _createChiliTomatoSkin() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = bayer2(x, y);
          if (y < 4) px(ctx, x, y, d === 0 ? '#fff07c' : '#ffc22b');
          else if (y > 11) px(ctx, x, y, d === 0 ? '#c92f0c' : '#e64d14');
          else px(ctx, x, y, d === 0 ? '#ff9d1c' : '#ff6414');
        }
      }
      px(ctx, 3, 2, '#ffffff', 3, 2);
      px(ctx, 9, 7, '#ffe66d', 3, 2);
    });
  }

  /** Dark navy/charcoal Soap-Bomb texture with electric-cyan fizz stripes (16x16). */
  _createSoapBombSkin() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = bayer2(x, y);
          if (y === 6 || y === 7 || y === 9) {
            px(ctx, x, y, d === 0 ? '#7efaff' : '#00d9ff');
          } else {
            px(ctx, x, y, d === 0 ? '#2b3248' : '#181c29');
          }
        }
      }
      px(ctx, 3, 2, '#6e84b5', 3, 2);
    });
  }

  /** Crisp white Spanish festival shirt with festive red sash pixel stripes (16x16). */
  _createCivShirt() {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = bayer2(x, y);
          if (y >= 11 && y <= 13) px(ctx, x, y, d === 0 ? '#f0343a' : '#c81c24');
          else px(ctx, x, y, d === 0 ? '#ffffff' : '#ede4d5');
        }
      }
      px(ctx, 6, 0, '#e3d5bf', 4, 3);
    });
  }

  /** Crisp municipal bus painted panel texture (16x16 pixel-dithered). */
  _createBusPanel(main, shade) {
    return makePixelTexture(16, 16, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const isEdge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
          px(ctx, x, y, isEdge || bayer2(x, y) === 0 ? shade : main);
        }
      }
      px(ctx, 2, 2, main, w - 4, 3);
    });
  }

  /** Scrolling 32x32 pixel-art water jet stream (#2CE8F5 / #0099DB / crisp white foam). */
  _createWaterStream() {
    return makePixelTexture(32, 32, (ctx, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const wave = Math.sin((x / w) * Math.PI * 4 + (y / h) * Math.PI * 2);
          if (wave > 0.68) px(ctx, x, y, '#ffffff');
          else if (wave > 0.05) px(ctx, x, y, bayer2(x, y) === 0 ? '#6ef7ff' : '#2ce8f5');
          else px(ctx, x, y, bayer2(x, y) === 0 ? '#1cc0eb' : '#0099db');
        }
      }
      // Crisp streaking white foam dashes for silky scroll read
      px(ctx, 4, 2, '#ffffff', 2, 7);
      px(ctx, 14, 10, '#ffffff', 2, 9);
      px(ctx, 24, 20, '#ffffff', 2, 8);
      px(ctx, 9, 22, '#e0fbff', 3, 6);
    });
  }

  /** Scrolling 32x32 wet foam scrub wave line skimming across road under sweeper brushes. */
  _createWaterFoam() {
    return makePixelTexture(32, 32, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const crest = Math.sin((x / w) * Math.PI * 6) * 4 + 10;
          if (y >= crest && y < crest + 6) px(ctx, x, y, '#ffffff');
          else if (y >= crest + 6 && y < crest + 13) px(ctx, x, y, bayer2(x, y) === 0 ? '#d8fbff' : '#6ef7ff');
          else if (y >= crest + 13 && y < 30 && bayer2(x, y) < 2) px(ctx, x, y, '#2ce8f5');
        }
      }
    });
  }

  _createWelcomeBanner() {
    return makePixelTexture(
      64,
      16,
      (ctx, w, h) => {
        // Deep crimson festival banner cloth with golden trim
        px(ctx, 0, 0, '#c81c24', w, h);
        for (let y = 2; y < h - 2; y++) {
          for (let x = 0; x < w; x++) {
            if (bayer2(x, y) === 0) px(ctx, x, y, '#da2931');
          }
        }
        px(ctx, 0, 0, '#f7c844', w, 2);
        px(ctx, 0, h - 2, '#f7c844', w, 2);
        px(ctx, 0, 2, '#f7c844', 2, h - 4);
        px(ctx, w - 2, 2, '#f7c844', 2, h - 4);

        // Centered crisp pixel text: "LA TOMATINA"
        const text = 'LA TOMATINA';
        let totalW = 0;
        for (let i = 0; i < text.length; i++) {
          totalW += BITMAP_FONT[text[i]][0].length + (i < text.length - 1 ? 1 : 0);
        }
        let cursorX = Math.floor((w - totalW) / 2);
        const startY = 5;

        for (const ch of text) {
          const glyph = BITMAP_FONT[ch];
          for (let gy = 0; gy < glyph.length; gy++) {
            for (let gx = 0; gx < glyph[gy].length; gx++) {
              if (glyph[gy][gx] === '1') {
                px(ctx, cursorX + gx, startY + gy + 1, '#5e0c11'); // drop shadow
                px(ctx, cursorX + gx, startY + gy, '#fff7e0');
              }
            }
          }
          cursorX += glyph[0].length + 1;
        }
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  _createSkyGradient() {
    const stops = [
      { t: 0.0, c: '#1f6fd1' },
      { t: 0.25, c: '#3d98f0' },
      { t: 0.42, c: '#6ec4ff' },
      { t: 0.50, c: '#bfe2ff' },
      { t: 0.55, c: '#ffe4ba' },
      { t: 0.62, c: '#ffc58f' },
      { t: 1.0, c: '#f2a472' },
    ];

    function hexToRgb(h) {
      return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    }

    return makePixelTexture(
      16,
      128,
      (ctx, w, h) => {
        for (let y = 0; y < h; y++) {
          const t = y / (h - 1);
          let a = stops[0];
          let b = stops[stops.length - 1];
          for (let i = 0; i < stops.length - 1; i++) {
            if (t >= stops[i].t && t <= stops[i + 1].t) {
              a = stops[i];
              b = stops[i + 1];
              break;
            }
          }
          const local = (t - a.t) / Math.max(0.0001, b.t - a.t);
          const ca = hexToRgb(a.c);
          const cb = hexToRgb(b.c);
          // Stepped quantized blending with Bayer dither for authentic retro sky bands
          const band = Math.floor(local * 4) / 4;
          const nextBand = Math.min(1, band + 0.25);
          const mix = (local - band) * 4;
          for (let x = 0; x < w; x++) {
            const useNext = mix * 4 > bayer2(x, y);
            const k = useNext ? nextBand : band;
            const r = Math.round(ca[0] + (cb[0] - ca[0]) * k);
            const g = Math.round(ca[1] + (cb[1] - ca[1]) * k);
            const bl = Math.round(ca[2] + (cb[2] - ca[2]) * k);
            px(ctx, x, y, `rgb(${r},${g},${bl})`);
          }
        }
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  /** Crisp 32x32 tailored Megabonk Thug jacket front: dark-slate lapels, white V-neck undershirt, accent tie, dark outline. */
  _createThugJacket(main, shade, tieColor) {
    return makePixelTexture(
      32,
      32,
      (ctx, w, h) => {
        px(ctx, 0, 0, main, w, h);
        // Subtle crisp side shading & dark outline border
        px(ctx, 0, 0, '#14171f', 2, h);
        px(ctx, w - 2, 0, '#14171f', 2, h);
        px(ctx, 0, 0, '#14171f', w, 1);
        px(ctx, 0, h - 2, '#14171f', w, 2);
        px(ctx, 2, 1, shade, 3, h - 3);
        px(ctx, w - 5, 1, shade, 3, h - 3);

        // Clean bright white V-neck undershirt
        for (let y = 1; y < 14; y++) {
          const half = Math.max(1, Math.round(7 - y * 0.48));
          px(ctx, 16 - half, y, y < 3 ? '#ffffff' : '#f1ede4', half * 2, 1);
        }
        // Sharp tailored dark lapels framing the V-neck
        for (let y = 1; y < 15; y++) {
          const lx = Math.max(3, 9 + Math.floor(y * 0.45));
          const rx = w - lx - 3;
          px(ctx, lx - 3, y, '#434b5c', 3, 1);
          px(ctx, lx, y, '#14171f', 1, 1);
          px(ctx, rx, y, '#14171f', 1, 1);
          px(ctx, rx + 1, y, '#434b5c', 3, 1);
        }
        // Vibrant accent tie / neck scarf strip
        px(ctx, 14, 2, tieColor, 4, 3);
        px(ctx, 15, 5, tieColor, 2, 10);
        // Crisp belt & metal buckle
        px(ctx, 2, h - 6, '#1a1c22', w - 4, 4);
        px(ctx, 13, h - 6, '#d9a441', 6, 4);
        px(ctx, 15, h - 5, '#1a1c22', 2, 2);
        // Neat chest pocket & clean buttons
        px(ctx, 20, 12, '#14171f', 6, 1);
        px(ctx, 20, 11, '#ff4757', 4, 1);
        px(ctx, 15, 18, '#14171f', 2, 2);
        px(ctx, 15, 22, '#14171f', 2, 2);
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  /** Crisp 32x32 cuffed jacket sleeve with white shirt cuff peeking out. */
  _createThugSleeve(main, shade) {
    return makePixelTexture(
      32,
      32,
      (ctx, w, h) => {
        px(ctx, 0, 0, main, w, h);
        px(ctx, 0, 0, '#14171f', 2, h);
        px(ctx, w - 2, 0, '#14171f', 2, h);
        px(ctx, 2, 0, shade, 5, h);
        px(ctx, 0, h - 6, '#14171f', w, 2);
        px(ctx, 2, h - 4, '#f1ede4', w - 4, 3); // crisp white cuff
        px(ctx, 0, h - 1, '#14171f', w, 1);
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  /** Crisp 32x32 dark trousers tapering cleanly into cuffed leather boots. */
  _createThugPants(pantCol, bootCol) {
    return makePixelTexture(
      32,
      32,
      (ctx, w, h) => {
        px(ctx, 0, 0, pantCol, w, 21);
        px(ctx, 0, 0, '#12141a', 2, h);
        px(ctx, w - 2, 0, '#12141a', 2, h);
        px(ctx, 2, 0, '#373e4d', 4, 20);
        // Clean pant cuff & leather boot
        px(ctx, 0, 20, '#12141a', w, 2);
        px(ctx, 0, 22, bootCol, w, 10);
        px(ctx, 4, 23, '#3c404a', 10, 2); // crisp boot toe highlight
        px(ctx, 0, 29, '#0b0c10', w, 3); // sole
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  /** Crisp 32x32 Megabonk Thug front face: warm sunlit skin, bandana strip, dark sunglasses w/ white glare, firm frown. */
  _createThugFace(bandanaColor) {
    return makePixelTexture(
      32,
      32,
      (ctx, w, h) => {
        px(ctx, 0, 0, '#e8a87c', w, h);
        // Dark-pixel edge shading
        px(ctx, 0, 0, '#9e623d', 2, h);
        px(ctx, w - 2, 0, '#9e623d', 2, h);
        px(ctx, 0, h - 2, '#9e623d', w, 2);
        // Subtle sunlit cheek highlight
        px(ctx, 4, 18, '#f6c7a3', 6, 4);
        px(ctx, 22, 18, '#f6c7a3', 6, 4);
        // Vibrant bandana forehead wrap
        px(ctx, 0, 0, '#1e1014', w, 1);
        px(ctx, 0, 1, bandanaColor, w, 8);
        px(ctx, 0, 7, '#1e1014', w, 2);
        px(ctx, 3, 3, '#fff0b3', 3, 2);
        px(ctx, 24, 3, '#fff0b3', 3, 2);
        // Sharp dark pixel sunglasses with crisp white diagonal glare
        px(ctx, 2, 12, '#101218', 28, 3);
        px(ctx, 3, 12, '#101218', 11, 7);
        px(ctx, 18, 12, '#101218', 11, 7);
        px(ctx, 5, 13, '#ffffff', 3, 1);
        px(ctx, 6, 14, '#8ad8ff', 2, 2);
        px(ctx, 20, 13, '#ffffff', 3, 1);
        px(ctx, 21, 14, '#8ad8ff', 2, 2);
        // Nose shadow & determined frown
        px(ctx, 15, 20, '#b5734a', 2, 3);
        px(ctx, 11, 25, '#593320', 10, 2);
        px(ctx, 10, 26, '#593320', 2, 2);
        px(ctx, 20, 26, '#593320', 2, 2);
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  /** Clean 32x32 bandana texture with subtle pattern & crisp border. */
  _createThugBandanaClean(main, accent) {
    return makePixelTexture(32, 32, (ctx, w, h) => {
      px(ctx, 0, 0, main, w, h);
      px(ctx, 0, 0, '#1e1014', w, 2);
      px(ctx, 0, h - 2, '#1e1014', w, 2);
      for (let x = 3; x < w; x += 8) {
        px(ctx, x, 10, accent, 3, 3);
        px(ctx, (x + 4) % w, 20, accent, 2, 2);
      }
      px(ctx, 0, 4, '#ffffff', w, 1);
    });
  }

  /** Immaculate 32x32 white double-breasted Mayor suit with gold buttons, crisp lapels & edge shading. */
  _createMayorSuit() {
    return makePixelTexture(
      32,
      32,
      (ctx, w, h) => {
        px(ctx, 0, 0, '#f8fafc', w, h);
        // Crisp slate-pixel outline so white suit pops sharply in golden sun!
        px(ctx, 0, 0, '#475569', 2, h);
        px(ctx, w - 2, 0, '#475569', 2, h);
        px(ctx, 0, 0, '#475569', w, 1);
        px(ctx, 0, h - 2, '#475569', w, 2);
        px(ctx, 2, 1, '#dbe4ef', 4, h - 3);
        px(ctx, w - 6, 1, '#dbe4ef', 4, h - 3);
        // Clean navy dress shirt V-neck & gold cravat
        for (let y = 1; y < 12; y++) {
          const half = Math.max(1, Math.round(6 - y * 0.48));
          px(ctx, 16 - half, y, '#1e3a6e', half * 2, 1);
        }
        px(ctx, 14, 2, '#f5c036', 4, 8);
        // Tailored double-breasted lapels
        for (let y = 1; y < 14; y++) {
          const lx = 9 + Math.floor(y * 0.45);
          const rx = w - lx - 2;
          px(ctx, lx, y, '#64748b', 2, 1);
          px(ctx, rx, y, '#64748b', 2, 1);
        }
        // Gleaming gold double-breasted buttons
        for (const by of [15, 21]) {
          px(ctx, 10, by, '#f5c036', 3, 3);
          px(ctx, 11, by, '#fff3b0', 1, 1);
          px(ctx, 19, by, '#f5c036', 3, 3);
          px(ctx, 20, by, '#fff3b0', 1, 1);
        }
        // Crimson pocket square
        px(ctx, 21, 10, '#e62e2d', 5, 2);
        px(ctx, 20, 12, '#475569', 7, 1);
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  /** Clean 32x32 Mayor white jacket sleeve with gleaming gold cuff stripes. */
  _createMayorSleeve() {
    return makePixelTexture(
      32,
      32,
      (ctx, w, h) => {
        px(ctx, 0, 0, '#f8fafc', w, h);
        px(ctx, 0, 0, '#475569', 2, h);
        px(ctx, w - 2, 0, '#475569', 2, h);
        px(ctx, 2, 0, '#dbe4ef', 5, h);
        px(ctx, 0, h - 7, '#1e3a6e', w, 3);
        px(ctx, 0, h - 4, '#f5c036', w, 2);
        px(ctx, 0, h - 2, '#475569', w, 2);
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  /** Crisp 32x32 El Alcalde Limpio face: stern skin, furrowed silver brows, intense eyes, white handlebar mustache base. */
  _createMayorFace() {
    return makePixelTexture(
      32,
      32,
      (ctx, w, h) => {
        px(ctx, 0, 0, '#f4c7a4', w, h);
        px(ctx, 0, 0, '#a6714c', 2, h);
        px(ctx, w - 2, 0, '#a6714c', 2, h);
        px(ctx, 0, h - 2, '#a6714c', w, 2);
        // Rosy stern cheeks
        px(ctx, 3, 17, '#e89d86', 5, 4);
        px(ctx, 24, 17, '#e89d86', 5, 4);
        // Furrowed angry silver-gray eyebrows
        px(ctx, 5, 7, '#64748b', 8, 3);
        px(ctx, 9, 9, '#475569', 5, 2);
        px(ctx, 19, 7, '#64748b', 8, 3);
        px(ctx, 18, 9, '#475569', 5, 2);
        // Determined sharp eyes
        px(ctx, 7, 12, '#ffffff', 5, 4);
        px(ctx, 9, 13, '#1e293b', 3, 3);
        px(ctx, 20, 12, '#ffffff', 5, 4);
        px(ctx, 20, 13, '#1e293b', 3, 3);
        // Bold iconic white pixel handlebar mustache
        px(ctx, 5, 20, '#ffffff', 22, 4);
        px(ctx, 3, 21, '#e2e8f0', 4, 4);
        px(ctx, 25, 21, '#e2e8f0', 4, 4);
        px(ctx, 11, 24, '#94a3b8', 10, 1);
        // Scowl chin line
        px(ctx, 13, 26, '#875138', 6, 2);
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  /** Slicked-back 32x32 silver-gray pixel hair for El Alcalde Limpio. */
  _createMayorHair() {
    return makePixelTexture(32, 32, (ctx, w, h) => {
      px(ctx, 0, 0, '#cbd5e1', w, h);
      for (let x = 0; x < w; x += 4) {
        px(ctx, x, 0, '#94a3b8', 2, h);
        px(ctx, x + 2, 0, '#f1f5f9', 1, h);
      }
      px(ctx, 0, 0, '#475569', w, 2);
      px(ctx, 0, h - 2, '#64748b', w, 2);
    });
  }

  /** Vibrant crimson-and-gold diagonal municipal sash texture (32x32). */
  _createMayorSash() {
    return makePixelTexture(32, 32, (ctx, w, h) => {
      px(ctx, 0, 0, '#d8202c', w, h);
      px(ctx, 0, 0, '#f5c036', 4, h);
      px(ctx, w - 4, 0, '#f5c036', 4, h);
      px(ctx, 4, 0, '#780b10', 1, h);
      px(ctx, w - 5, 0, '#780b10', 1, h);
      px(ctx, 11, 11, '#fff3b0', 10, 10);
      px(ctx, 13, 13, '#d8202c', 6, 6);
    });
  }

  /** Detailed gold-and-navy pixel megaphone / soap-cannon controller texture (32x32). */
  _createMayorMegaphone() {
    return makePixelTexture(32, 32, (ctx, w, h) => {
      px(ctx, 0, 0, '#f5c036', w, h);
      px(ctx, 0, 0, '#1e3a6e', w, 8);
      px(ctx, 0, 24, '#1e3a6e', w, 8);
      px(ctx, 0, 14, '#2ce8f5', w, 4); // cyan soap-pressure band
      px(ctx, 0, 7, '#0f172a', w, 2);
      px(ctx, 0, 23, '#0f172a', w, 2);
    });
  }

  /** Clean transparent 16x16 red tomato splat decal stamped on the Mayor's white suit. */
  _createMayorSplatDecal() {
    return makePixelTexture(
      16,
      16,
      (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        const core = '#e62e2d';
        const edge = '#a3161b';
        const shine = '#ff7d6b';
        px(ctx, 4, 4, edge, 8, 8);
        px(ctx, 3, 5, edge, 10, 6);
        px(ctx, 5, 3, edge, 6, 10);
        px(ctx, 5, 5, core, 6, 6);
        px(ctx, 4, 6, core, 8, 4);
        px(ctx, 6, 6, shine, 2, 2);
        // Clean pixel splash droplets
        px(ctx, 1, 3, core, 2, 2);
        px(ctx, 13, 2, edge, 2, 2);
        px(ctx, 12, 12, core, 2, 2);
        px(ctx, 2, 12, edge, 2, 2);
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  /** Warm 32x32 honey-oak plank floorboards for the 3D bedroom cutscene. */
  _createBedroomFloor() {
    return makePixelTexture(32, 32, (ctx, w, h) => {
      for (let row = 0; row < 4; row++) {
        const y = row * 8;
        const base = row % 2 === 0 ? '#9c6038' : '#8d542e';
        px(ctx, 0, y, base, w, 7);
        px(ctx, 0, y, '#b87a4c', w, 1);
        px(ctx, 0, y + 7, '#5c3218', w, 1);
        const off = (row % 2) * 16;
        px(ctx, off, y, '#5c3218', 1, 8);
        px(ctx, (off + 2) % w, y + 2, '#472510');
        px(ctx, (off + 14) % w, y + 5, '#784524', 5, 1);
      }
    });
  }

  /** Cozy 32x32 red-ochre & cream patchwork pixel quilt. */
  _createBedroomQuilt() {
    return makePixelTexture(32, 32, (ctx, w, h) => {
      const cols = ['#c85234', '#f4e0be', '#e08d42', '#b8322e'];
      for (let qy = 0; qy < 4; qy++) {
        for (let qx = 0; qx < 4; qx++) {
          const x = qx * 8;
          const y = qy * 8;
          const col = cols[(qx + qy * 2) % cols.length];
          px(ctx, x, y, col, 8, 8);
          px(ctx, x, y, '#fff3dc', 7, 1);
          px(ctx, x, y + 7, '#6e281a', 8, 1);
          px(ctx, x + 7, y, '#6e281a', 1, 8);
          px(ctx, x + 3, y + 3, '#ffd27d', 2, 2);
        }
      }
    });
  }

  /** Woven 32x32 Spanish crimson-and-gold pixel rug. */
  _createBedroomRug() {
    return makePixelTexture(
      32,
      32,
      (ctx, w, h) => {
        px(ctx, 0, 0, '#7d161d', w, h);
        px(ctx, 2, 2, '#c8262e', w - 4, h - 4);
        px(ctx, 5, 5, '#f2c144', w - 10, h - 10);
        px(ctx, 8, 8, '#a61c24', w - 16, h - 16);
        px(ctx, 13, 13, '#ffe394', 6, 6);
        px(ctx, 15, 15, '#c8262e', 2, 2);
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  /** Vintage 32x48 pixel-art La Tomatina festival wall poster. */
  _createBedroomPoster() {
    return makePixelTexture(
      32,
      48,
      (ctx, w, h) => {
        px(ctx, 0, 0, '#522610', w, h);
        px(ctx, 2, 2, '#fae8c8', w - 4, h - 4);
        px(ctx, 4, 4, '#6ec4ff', w - 8, 22);
        px(ctx, 4, 22, '#e0a94c', w - 8, 10);
        // Big crimson festival tomato emblem
        px(ctx, 9, 14, '#d8272e', 14, 14);
        px(ctx, 11, 12, '#d8272e', 10, 18);
        px(ctx, 11, 15, '#ff9482', 4, 3);
        px(ctx, 14, 9, '#3ba62e', 4, 4);
        // Tiny pixel lettering bars
        px(ctx, 6, 36, '#522610', 20, 3);
        px(ctx, 8, 41, '#d8272e', 16, 2);
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  /** Expressive 32x32 Abuelo weathered face with crisp forehead bandage & kind/determined brows. */
  _createAbueloFace() {
    return makePixelTexture(
      32,
      32,
      (ctx, w, h) => {
        px(ctx, 0, 0, '#dca176', w, h);
        px(ctx, 0, 0, '#9e623d', 2, h);
        px(ctx, w - 2, 0, '#9e623d', 2, h);
        px(ctx, 0, h - 2, '#9e623d', w, 2);
        // Crisp white forehead bandage w/ subtle red bruise edge
        px(ctx, 0, 0, '#e5ebf2', w, 8);
        px(ctx, 0, 2, '#ffffff', w, 5);
        px(ctx, 0, 7, '#b4bfcc', w, 1);
        px(ctx, 22, 3, '#d9383c', 5, 3);
        // Warm crinkled brows
        px(ctx, 5, 11, '#cbd5e1', 8, 2);
        px(ctx, 19, 11, '#cbd5e1', 8, 2);
        // Expressive eyes
        px(ctx, 6, 14, '#ffffff', 6, 4);
        px(ctx, 8, 15, '#2b190f', 3, 3);
        px(ctx, 20, 14, '#ffffff', 6, 4);
        px(ctx, 21, 15, '#2b190f', 3, 3);
        // Rosy warm cheeks & nose shadow
        px(ctx, 3, 19, '#e8967c', 4, 3);
        px(ctx, 25, 19, '#e8967c', 4, 3);
        px(ctx, 15, 18, '#b5744a', 2, 3);
        // Soft smile below mustache area
        px(ctx, 11, 25, '#6b3b24', 10, 2);
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  /** Expressive 32x32 Player front face matching Megabonk 3D characters. */
  _createPlayerFace() {
    return makePixelTexture(
      32,
      32,
      (ctx, w, h) => {
        px(ctx, 0, 0, '#e8a87c', w, h);
        px(ctx, 0, 0, '#a66842', 2, h);
        px(ctx, w - 2, 0, '#a66842', 2, h);
        px(ctx, 0, h - 2, '#a66842', w, 2);
        // Expressive dark brows
        px(ctx, 5, 10, '#3a2418', 8, 2);
        px(ctx, 19, 10, '#3a2418', 8, 2);
        // Bright determined eyes w/ specular glint
        px(ctx, 6, 13, '#ffffff', 6, 5);
        px(ctx, 8, 14, '#1e1612', 3, 4);
        px(ctx, 9, 14, '#ffffff', 1, 1);
        px(ctx, 20, 13, '#ffffff', 6, 5);
        px(ctx, 21, 14, '#1e1612', 3, 4);
        px(ctx, 22, 14, '#ffffff', 1, 1);
        // Nose & warm mouth
        px(ctx, 15, 19, '#c07f54', 2, 2);
        px(ctx, 11, 24, '#6b3b24', 10, 2);
        px(ctx, 12, 24, '#f8efe4', 8, 1);
      },
      { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }
    );
  }

  /** Tousled 32x32 dark-brown pixel hair for the 3D Player. */
  _createPlayerHair() {
    return makePixelTexture(32, 32, (ctx, w, h) => {
      px(ctx, 0, 0, '#3a2418', w, h);
      for (let x = 0; x < w; x += 6) {
        px(ctx, x, 0, '#523424', 3, h);
        px(ctx, (x + 2) % w, 4, '#291810', 2, 12);
      }
      px(ctx, 0, 0, '#24140c', w, 2);
    });
  }

  dispose() {
    for (const tex of this._all) {
      tex.dispose();
    }
    this._all.length = 0;
  }
}
