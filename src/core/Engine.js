import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
export const VIDEO_ASPECT = VIDEO_WIDTH / VIDEO_HEIGHT;

export class Engine {
  constructor(container, { renderMode = false } = {}) {
    this.container = container;
    this.renderMode = renderMode;
    this.width = VIDEO_WIDTH;
    this.height = VIDEO_HEIGHT;

    this._initRenderer();
    this._initScene();
    this._initOverlayScene();
    this._initStudioLights();
    this._initEnvironment();

    this._onResize = () => this.fitToViewport();
    window.addEventListener('resize', this._onResize);
    this.fitToViewport();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });

    // Mantém o buffer interno estritamente em 1080x1920 (9:16),
    // sem sobrescrever as dimensões de exibição CSS (updateStyle = false).
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;

    this.canvas = this.renderer.domElement;
    this.canvas.id = 'cineas-canvas';
    this.container.appendChild(this.canvas);
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#080d1a');
    this.scene.fog = new THREE.FogExp2('#080d1a', 0.055);

    this.camera = new THREE.PerspectiveCamera(42, VIDEO_ASPECT, 0.1, 100);
    this.camera.position.set(0, 1.35, 7.6);
    this.camera.lookAt(0, 0.35, 0);
  }

  _initOverlayScene() {
    // Camada ortográfica 2D dentro do mesmo canvas WebGL (1080x1920)
    // para que legendas e elementos gráficos saiam no .webm e no render headless.
    this.overlayScene = new THREE.Scene();
    this.overlayCamera = new THREE.OrthographicCamera(
      -this.width / 2,
      this.width / 2,
      this.height / 2,
      -this.height / 2,
      0.1,
      10
    );
    this.overlayCamera.position.z = 5;
  }

  _initStudioLights() {
    const hemisphere = new THREE.HemisphereLight('#d6e4ff', '#090d18', 0.65);
    this.scene.add(hemisphere);

    const key = new THREE.DirectionalLight('#ffffff', 2.4);
    key.position.set(4.5, 7.5, 6.0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 25;
    key.shadow.camera.left = -5;
    key.shadow.camera.right = 5;
    key.shadow.camera.top = 6;
    key.shadow.camera.bottom = -6;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight('#93c5fd', 0.85);
    fill.position.set(-5.5, 2.5, 3.5);
    this.scene.add(fill);

    const accent = new THREE.PointLight('#38bdf8', 38, 22, 1.6);
    accent.position.set(-2.4, 2.2, 2.8);
    this.scene.add(accent);

    const rim = new THREE.SpotLight('#38bdf8', 55, 24, Math.PI / 4, 0.75, 1.4);
    rim.position.set(2.8, 4.8, -4.2);
    rim.target.position.set(0, 0.4, 0);
    this.scene.add(rim);
    this.scene.add(rim.target);

    const underGlow = new THREE.PointLight('#38bdf8', 18, 12, 1.8);
    underGlow.position.set(0, -1.6, 1.2);
    this.scene.add(underGlow);

    this.lights = { hemisphere, key, fill, accent, rim, underGlow };
  }

  _initEnvironment() {
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = this.pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
  }

  fitToViewport() {
    if (this.renderMode) {
      // No modo headless (?mode=render), preenche o viewport exato mantendo 9:16 sem margens.
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const scale = Math.min(vw / this.width, vh / this.height);
      const displayW = Math.round(this.width * scale);
      const displayH = Math.round(this.height * scale);
      this.canvas.style.width = `${displayW}px`;
      this.canvas.style.height = `${displayH}px`;
      return;
    }

    const padding = 24;
    const availW = Math.max(120, window.innerWidth - padding * 2);
    const availH = Math.max(200, window.innerHeight - padding * 2);

    let displayH = availH;
    let displayW = displayH * VIDEO_ASPECT;

    if (displayW > availW) {
      displayW = availW;
      displayH = displayW / VIDEO_ASPECT;
    }

    this.canvas.style.width = `${Math.floor(displayW)}px`;
    this.canvas.style.height = `${Math.floor(displayH)}px`;
  }

  setBackdropColor(colorHex) {
    this.scene.background.set(colorHex);
    if (this.scene.fog) {
      this.scene.fog.color.set(colorHex);
    }
  }

  setAccentColor(colorHex) {
    this.lights.accent.color.set(colorHex);
    this.lights.rim.color.set(colorHex);
    this.lights.underGlow.color.set(colorHex);
  }

  render() {
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.overlayScene, this.overlayCamera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.envRenderTarget?.dispose();
    this.pmremGenerator?.dispose();
    this.renderer.dispose();
  }
}
