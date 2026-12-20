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
    this._initBaseLights();
    this._initEnvironment();

    this._onResize = () => this.ensureInternalResolution();
    window.addEventListener('resize', this._onResize);
    this.ensureInternalResolution();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });

    // Buffer interno travado permanentemente em 1080x1920 (9:16).
    // O enquadramento responsivo na janela ocorre exclusivamente via CSS (aspect-ratio: 9 / 16).
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(VIDEO_WIDTH, VIDEO_HEIGHT, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;

    this.canvas = this.renderer.domElement;
    this.canvas.id = 'cineas-canvas';
    this.canvas.width = VIDEO_WIDTH;
    this.canvas.height = VIDEO_HEIGHT;
    this.container.appendChild(this.canvas);
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#070d1c');
    this.scene.fog = new THREE.FogExp2('#070d1c', 0.045);

    this.camera = new THREE.PerspectiveCamera(42, VIDEO_ASPECT, 0.1, 120);
    this.camera.position.set(0, 1.5, 7.6);
    this.camera.lookAt(0, 0.7, 0);
  }

  _initOverlayScene() {
    // Camada 2D ortográfica dentro do mesmo WebGLRenderer (1080x1920),
    // garantindo legendas e overlays sincronizados tanto no .webm quanto no ?mode=render.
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

  _initBaseLights() {
    // Luzes base controláveis deterministicamente pela timeline (ambient, key, rim).
    const ambient = new THREE.AmbientLight('#b8d0ff', 0.55);
    this.scene.add(ambient);

    const hemisphere = new THREE.HemisphereLight('#d6e4ff', '#090d18', 0.45);
    this.scene.add(hemisphere);

    const key = new THREE.DirectionalLight('#ffffff', 2.35);
    key.position.set(4.2, 7.5, 5.8);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 28;
    key.shadow.camera.left = -6;
    key.shadow.camera.right = 6;
    key.shadow.camera.top = 7;
    key.shadow.camera.bottom = -6;
    key.shadow.bias = -0.0004;
    this.scene.add(key);

    // Luz principal de recorte traseiro (rim light) separando ombros e cabelo do fundo escuro.
    const rim = new THREE.SpotLight('#38bdf8', 75, 22, Math.PI / 3.2, 0.72, 1.2);
    rim.position.set(-1.7, 3.6, -2.5);
    rim.target.position.set(0, 0.95, 0.85);
    this.scene.add(rim);
    this.scene.add(rim.target);

    // Segunda luz de recorte traseiro oposta (kicker frio suave no outro ombro e topo do cabelo).
    const backRim = new THREE.SpotLight('#e2efff', 55, 20, Math.PI / 3.4, 0.75, 1.2);
    backRim.position.set(1.85, 3.3, -2.35);
    backRim.target.position.set(0, 0.95, 0.85);
    this.scene.add(backRim);
    this.scene.add(backRim.target);

    const accentFill = new THREE.PointLight('#38bdf8', 18, 18, 1.6);
    accentFill.position.set(2.8, 2.2, 3.0);
    this.scene.add(accentFill);

    this.lights = {
      ambient,
      hemisphere,
      key,
      rim,
      backRim,
      accentFill
    };
  }

  _initEnvironment() {
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = this.pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
  }

  /**
   * Garante que a resolução interna do WebGLRenderer nunca saia de 1080x1920,
   * mesmo após redimensionamentos da janela do navegador.
   */
  ensureInternalResolution() {
    if (this.renderer.getPixelRatio() !== 1) {
      this.renderer.setPixelRatio(1);
    }
    if (this.canvas.width !== VIDEO_WIDTH || this.canvas.height !== VIDEO_HEIGHT) {
      this.renderer.setSize(VIDEO_WIDTH, VIDEO_HEIGHT, false);
    }
    if (Math.abs(this.camera.aspect - VIDEO_ASPECT) > 0.0001) {
      this.camera.aspect = VIDEO_ASPECT;
      this.camera.updateProjectionMatrix();
    }
  }

  setAtmosphere({
    bgColor,
    accentColor,
    ambientColor,
    fogDensity,
    ambientIntensity,
    keyIntensity,
    rimIntensity
  } = {}) {
    if (bgColor) {
      this.scene.background.set(bgColor);
      if (this.scene.fog) {
        this.scene.fog.color.set(bgColor);
      }
    }
    if (typeof fogDensity === 'number' && this.scene.fog) {
      this.scene.fog.density = fogDensity;
    }
    if (ambientColor) {
      this.lights.ambient.color.set(ambientColor);
      this.lights.hemisphere.color.set(ambientColor);
    }
    if (accentColor) {
      this.lights.rim.color.set(accentColor);
      this.lights.accentFill.color.set(accentColor);
    }
    if (typeof ambientIntensity === 'number') {
      this.lights.ambient.intensity = ambientIntensity;
    }
    if (typeof keyIntensity === 'number') {
      this.lights.key.intensity = keyIntensity;
    }
    if (typeof rimIntensity === 'number') {
      this.lights.rim.intensity = rimIntensity;
      if (this.lights.backRim) {
        this.lights.backRim.intensity = rimIntensity * 0.72;
      }
    }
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
