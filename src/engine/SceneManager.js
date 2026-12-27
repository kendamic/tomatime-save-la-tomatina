import * as THREE from 'three';
import { COLORS, LIGHTING, PLAYER, RENDER } from '../config/constants.js';
import { PixelTextures } from '../graphics/PixelTextures.js';

/**
 * Manages the Three.js retro-pixelated renderer (antialias: false, low-res pixel scale,
 * imageRendering: 'pixelated'), golden-hour Mediterranean lighting, FogExp2,
 * pixel-art gradient sky dome, and drifting blocky clouds.
 */
export class SceneManager {
  /**
   * @param {HTMLElement} container
   */
  constructor(container) {
    this.container = container;
    this.textures = new PixelTextures();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COLORS.FOG);
    this.scene.fog = new THREE.FogExp2(COLORS.FOG, RENDER.FOG_DENSITY);

    this.camera = new THREE.PerspectiveCamera(PLAYER.FOV, width / height, PLAYER.NEAR, PLAYER.FAR);
    this.camera.rotation.order = 'YXZ';
    // Add camera to scene so first-person hand/held tomato attachments render cleanly
    this.scene.add(this.camera);

    // Megabonk-style crisp low-res retro indie 3D renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this._applyRetroScale(width, height);
    this.renderer.domElement.style.imageRendering = 'pixelated';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = RENDER.EXPOSURE;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.container.appendChild(this.renderer.domElement);

    this._clouds = [];
    this._sunLight = null;
    this._sunTarget = new THREE.Object3D();
    this.scene.add(this._sunTarget);

    this._setupLighting();
    this._setupSkyAndClouds();

    this._onResize = this._handleResize.bind(this);
    window.addEventListener('resize', this._onResize);
  }

  _applyRetroScale(width, height) {
    const pixelScale = Math.min(window.devicePixelRatio || 1, 1) * RENDER.PIXEL_SCALE;
    this.renderer.setPixelRatio(pixelScale);
    this.renderer.setSize(Math.max(1, width), Math.max(1, height), false);
  }

  _setupLighting() {
    // Warm sky blue top + terracotta ground bounce for lively indie contrast
    const hemiLight = new THREE.HemisphereLight(
      COLORS.HEMI_SKY,
      COLORS.HEMI_GROUND,
      LIGHTING.HEMI_INTENSITY
    );
    hemiLight.position.set(0, 60, -75);
    this.scene.add(hemiLight);

    // Golden-hour Mediterranean directional sun following player Z for crisp shadows
    this._sunLight = new THREE.DirectionalLight(COLORS.SUNLIGHT, LIGHTING.SUN_INTENSITY);
    this._sunLight.position.set(
      LIGHTING.SUN_OFFSET.x,
      LIGHTING.SUN_OFFSET.y,
      PLAYER.SPAWN.z + LIGHTING.SUN_OFFSET.z
    );
    this._sunLight.castShadow = true;
    this._sunLight.shadow.mapSize.width = RENDER.SHADOW_MAP_SIZE;
    this._sunLight.shadow.mapSize.height = RENDER.SHADOW_MAP_SIZE;
    const b = RENDER.SHADOW_BOUNDS;
    this._sunLight.shadow.camera.left = -b;
    this._sunLight.shadow.camera.right = b;
    this._sunLight.shadow.camera.top = b;
    this._sunLight.shadow.camera.bottom = -b;
    this._sunLight.shadow.camera.near = 6;
    this._sunLight.shadow.camera.far = 135;
    this._sunLight.shadow.bias = -0.0006;
    this._sunLight.shadow.normalBias = 0.04;
    this._sunLight.target = this._sunTarget;
    this._sunTarget.position.set(0, 0, -25);
    this.scene.add(this._sunLight);

    // Cool sky fill light from opposite side to keep shaded facades readable
    const fillLight = new THREE.DirectionalLight(COLORS.FILL_LIGHT, LIGHTING.FILL_INTENSITY);
    fillLight.position.set(
      LIGHTING.FILL_POSITION.x,
      LIGHTING.FILL_POSITION.y,
      LIGHTING.FILL_POSITION.z
    );
    this.scene.add(fillLight);
  }

  _setupSkyAndClouds() {
    // Stylized pixel-art golden-hour sky dome
    const skyGeo = new THREE.SphereGeometry(280, 16, 12);
    const skyMat = new THREE.MeshBasicMaterial({
      map: this.textures.skyGradient,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    skyDome.position.set(0, 0, -75);
    this.scene.add(skyDome);

    // Blocky floating low-poly indie clouds drifting overhead
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xfff5e4,
      fog: false,
    });
    const cloudShadeMat = new THREE.MeshBasicMaterial({
      color: 0xffd7b5,
      fog: false,
    });

    const cloudDefs = [
      { x: -38, y: 44, z: -28, s: 1.2, speed: 1.1 },
      { x: 28, y: 50, z: -48, s: 1.4, speed: 0.85 },
      { x: -16, y: 42, z: -76, s: 1.6, speed: 0.95 },
      { x: 42, y: 46, z: -104, s: 1.25, speed: 1.2 },
      { x: -32, y: 52, z: -128, s: 1.5, speed: 0.8 },
      { x: 10, y: 48, z: -158, s: 1.8, speed: 0.7 },
      { x: 0, y: 56, z: -195, s: 2.2, speed: 0.55 },
      { x: -55, y: 38, z: -170, s: 1.35, speed: 1.05 },
      { x: 56, y: 40, z: -86, s: 1.15, speed: 0.9 },
    ];

    const puffGeo = new THREE.BoxGeometry(10, 3.2, 6);
    const puffTopGeo = new THREE.BoxGeometry(6.5, 2.4, 4.5);
    const puffSideGeo = new THREE.BoxGeometry(4.5, 2.1, 4.2);

    for (const def of cloudDefs) {
      const cluster = new THREE.Group();
      const base = new THREE.Mesh(puffGeo, cloudMat);
      cluster.add(base);

      const under = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.8, 5.6), cloudShadeMat);
      under.position.y = -1.6;
      cluster.add(under);

      const top = new THREE.Mesh(puffTopGeo, cloudMat);
      top.position.set(-0.6, 2.4, 0.2);
      cluster.add(top);

      const side = new THREE.Mesh(puffSideGeo, cloudMat);
      side.position.set(4.8, 0.4, -0.5);
      cluster.add(side);

      cluster.position.set(def.x, def.y, def.z);
      cluster.scale.setScalar(def.s);
      cluster.userData.speed = def.speed;
      this._clouds.push(cluster);
      this.scene.add(cluster);
    }

    // Crisp warm golden-hour sun disc hovering past City Hall end gate
    const sunDisc = new THREE.Mesh(
      new THREE.BoxGeometry(18, 18, 2),
      new THREE.MeshBasicMaterial({ color: 0xffe89e, fog: false })
    );
    sunDisc.position.set(42, 46, -245);
    sunDisc.lookAt(0, 12, -80);
    this.scene.add(sunDisc);
  }

  /**
   * Animates drifting clouds and smoothly snaps directional sun shadows around playerZ.
   * @param {number} delta
   * @param {number} playerZ
   */
  update(delta, playerZ) {
    for (const cloud of this._clouds) {
      cloud.position.x += cloud.userData.speed * delta;
      if (cloud.position.x > 85) {
        cloud.position.x = -85;
      }
    }

    // Keep shadow frustum sharp around the player along the 170-unit street
    const focusZ = Math.round(playerZ - 14);
    this._sunTarget.position.set(0, 0, focusZ);
    this._sunLight.position.set(
      LIGHTING.SUN_OFFSET.x,
      LIGHTING.SUN_OFFSET.y,
      focusZ + LIGHTING.SUN_OFFSET.z
    );
  }

  _handleResize() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width === 0 || height === 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this._applyRetroScale(width, height);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  getScene() {
    return this.scene;
  }

  getCamera() {
    return this.camera;
  }

  getDomElement() {
    return this.renderer.domElement;
  }

  getTextures() {
    return this.textures;
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
