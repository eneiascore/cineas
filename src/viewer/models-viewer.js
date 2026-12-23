import './models-viewer.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MODELS, getModelById } from '../models/index.js';

const viewportEl = document.getElementById('viewport');
const modelListEl = document.getElementById('model-list');
const detailsNameEl = document.getElementById('details-name');
const detailsDescEl = document.getElementById('details-desc');
const detailsPartsEl = document.getElementById('details-parts');
const detailsStatsEl = document.getElementById('details-stats');

const btnResetCam = document.getElementById('btn-reset-cam');
const btnWireframe = document.getElementById('btn-wireframe');
const btnGrid = document.getElementById('btn-grid');
const stateDivider = document.getElementById('state-divider');
const stateToggle = document.getElementById('state-toggle');
const btnStateAssembled = document.getElementById('btn-state-assembled');
const btnStateExploded = document.getElementById('btn-state-exploded');

// --- 1. Renderer & Cena com Iluminação Padrão de Estúdio do Cineas ---
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(viewportEl.clientWidth || window.innerWidth, viewportEl.clientHeight || window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
viewportEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#070d1c');
scene.fog = new THREE.FogExp2('#070d1c', 0.032);

const pmremGenerator = new THREE.PMREMGenerator(renderer);
const roomEnv = new RoomEnvironment();
scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
roomEnv.dispose();

const camera = new THREE.PerspectiveCamera(
  42,
  (viewportEl.clientWidth || window.innerWidth) / Math.max(1, viewportEl.clientHeight || window.innerHeight),
  0.05,
  120
);

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.07;
orbit.minDistance = 0.45;
orbit.maxDistance = 14;

// Iluminação de estúdio idêntica ao `Engine.js`
const ambient = new THREE.AmbientLight('#b8d0ff', 0.55);
scene.add(ambient);

const hemisphere = new THREE.HemisphereLight('#d6e4ff', '#090d18', 0.45);
scene.add(hemisphere);

const keyLight = new THREE.DirectionalLight('#ffffff', 2.35);
keyLight.position.set(4.2, 7.5, 5.8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 26;
keyLight.shadow.camera.left = -5;
keyLight.shadow.camera.right = 5;
keyLight.shadow.camera.top = 5;
keyLight.shadow.camera.bottom = -5;
keyLight.shadow.bias = -0.0004;
scene.add(keyLight);

const rimLight = new THREE.SpotLight('#38bdf8', 75, 22, Math.PI / 3.2, 0.72, 1.2);
rimLight.position.set(-1.7, 3.6, -2.5);
rimLight.target.position.set(0, 0.85, 0);
scene.add(rimLight);
scene.add(rimLight.target);

const backRimLight = new THREE.SpotLight('#e2efff', 55, 20, Math.PI / 3.4, 0.75, 1.2);
backRimLight.position.set(1.85, 3.3, -2.35);
backRimLight.target.position.set(0, 0.85, 0);
scene.add(backRimLight);
scene.add(backRimLight.target);

const accentFill = new THREE.PointLight('#38bdf8', 18, 18, 1.6);
accentFill.position.set(2.8, 2.2, 3.0);
scene.add(accentFill);

// Piso sutil receptor de sombra + Helpers de referência (Grid + Eixos)
const studioFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(32, 32),
  new THREE.ShadowMaterial({ opacity: 0.38 })
);
studioFloor.rotation.x = -Math.PI / 2;
studioFloor.receiveShadow = true;
scene.add(studioFloor);

const helpersGroup = new THREE.Group();
const gridHelper = new THREE.GridHelper(12, 24, '#25425e', '#111e2e');
gridHelper.position.y = 0.001;
helpersGroup.add(gridHelper);

const axesHelper = new THREE.AxesHelper(1.2);
axesHelper.position.y = 0.004;
helpersGroup.add(axesHelper);
scene.add(helpersGroup);

// --- 2. Estado do Visualizador ---
let activeModelDef = null;
let activeInstance = null;
let modelWrapper = null;
let wireframeEnabled = false;
let gridEnabled = true;
let explodedEnabled = false;

function applyWireframeToObject(root, enabled) {
  if (!root) return;
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if ('wireframe' in mat) {
        mat.wireframe = enabled;
      }
    }
  });
}

function disposeObject3D(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m.map) m.map.dispose();
        m.dispose?.();
      }
    }
  });
}

function countGeometryStats(root) {
  let meshes = 0;
  let triangles = 0;
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    meshes += 1;
    const geo = obj.geometry;
    if (geo.index) {
      triangles += Math.floor(geo.index.count / 3);
    } else if (geo.attributes?.position) {
      triangles += Math.floor(geo.attributes.position.count / 3);
    }
  });
  return { meshes, triangles };
}

function resetCameraForActiveModel() {
  if (!activeModelDef) return;
  const camCfg = activeModelDef.defaultCamera || {
    position: [1.2, 1.0, 2.2],
    target: [0, 0.5, 0]
  };
  camera.position.set(...camCfg.position);
  orbit.target.set(...camCfg.target);
  orbit.update();
}

function syncStateButtons() {
  const supports = Boolean(activeModelDef?.supportsExploded);
  stateDivider.hidden = !supports;
  stateToggle.hidden = !supports;
  btnStateAssembled.classList.toggle('is-active', !explodedEnabled);
  btnStateExploded.classList.toggle('is-active', explodedEnabled);
}

function loadModel(modelId) {
  const def = getModelById(modelId);
  if (!def) return;

  if (modelWrapper) {
    scene.remove(modelWrapper);
    disposeObject3D(modelWrapper);
    modelWrapper = null;
    activeInstance = null;
  }

  activeModelDef = def;
  explodedEnabled = false;

  const instance = def.create(THREE, { exploded: false });
  activeInstance = instance;

  // Envolve o grupo e apoia a base do modelo sobre Y = 0 no visualizador
  modelWrapper = new THREE.Group();
  modelWrapper.add(instance.group);

  const box = new THREE.Box3().setFromObject(instance.group);
  if (Number.isFinite(box.min.y)) {
    instance.group.position.y -= box.min.y;
  }

  scene.add(modelWrapper);
  applyWireframeToObject(modelWrapper, wireframeEnabled);

  // Atualiza sidebar e metadados
  for (const btn of modelListEl.querySelectorAll('.model-card')) {
    btn.classList.toggle('is-selected', btn.dataset.id === def.id);
  }

  detailsNameEl.textContent = def.name;
  detailsDescEl.textContent = def.description;
  detailsPartsEl.innerHTML = (def.parts || [])
    .map((part) => `<span class="part-chip">${part}</span>`)
    .join('');

  const { meshes, triangles } = countGeometryStats(modelWrapper);
  detailsStatsEl.textContent = `${meshes} meshes • ${triangles.toLocaleString('pt-BR')} triângulos`;

  syncStateButtons();
  resetCameraForActiveModel();

  // Atualiza URL sem recarregar a página
  const url = new URL(window.location.href);
  url.searchParams.set('model', def.id);
  window.history.replaceState({}, '', url);
}

// --- 3. Monta Seletor Lateral de Modelos ---
function renderModelList() {
  modelListEl.innerHTML = MODELS.map(
    (m) => `
      <button type="button" class="model-card" data-id="${m.id}">
        <div class="model-card-top">
          <span class="model-card-name">${m.name}</span>
          <span class="model-card-badge">${m.category}</span>
        </div>
        <div class="model-card-id">${m.id}</div>
      </button>
    `
  ).join('');

  modelListEl.addEventListener('click', (e) => {
    const card = e.target.closest('.model-card');
    if (!card) return;
    loadModel(card.dataset.id);
  });
}

// --- 4. Eventos dos Controles Rápidos ---
btnResetCam.addEventListener('click', resetCameraForActiveModel);

btnWireframe.addEventListener('click', () => {
  wireframeEnabled = !wireframeEnabled;
  btnWireframe.classList.toggle('is-active', wireframeEnabled);
  btnWireframe.setAttribute('aria-pressed', String(wireframeEnabled));
  applyWireframeToObject(modelWrapper, wireframeEnabled);
});

btnGrid.addEventListener('click', () => {
  gridEnabled = !gridEnabled;
  btnGrid.classList.toggle('is-active', gridEnabled);
  btnGrid.setAttribute('aria-pressed', String(gridEnabled));
  helpersGroup.visible = gridEnabled;
});

function setExplodedState(exploded) {
  if (!activeModelDef?.supportsExploded || !activeInstance?.controls?.setExploded) return;
  explodedEnabled = Boolean(exploded);
  activeInstance.controls.setExploded(explodedEnabled);
  syncStateButtons();
}

btnStateAssembled.addEventListener('click', () => setExplodedState(false));
btnStateExploded.addEventListener('click', () => setExplodedState(true));

window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (e.code === 'KeyR') resetCameraForActiveModel();
  else if (e.code === 'KeyW') btnWireframe.click();
  else if (e.code === 'KeyG') btnGrid.click();
  else if (e.code === 'KeyE' && activeModelDef?.supportsExploded) setExplodedState(!explodedEnabled);
});

window.addEventListener('resize', () => {
  const w = viewportEl.clientWidth || window.innerWidth;
  const h = Math.max(1, viewportEl.clientHeight || window.innerHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
});

// Expõe helper mínimo para inspeção/automação
window.__CINEAS_MODELS_VIEWER__ = {
  loadModel,
  setExplodedState,
  resetCamera: resetCameraForActiveModel
};

// --- 5. Inicialização & Loop de Render ---
renderModelList();
const initialModelId = new URLSearchParams(window.location.search).get('model') || MODELS[0]?.id;
loadModel(initialModelId);

let startMs = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const elapsedSec = (now - startMs) / 1000;
  if (activeInstance?.controls?.updateAtTime) {
    activeInstance.controls.updateAtTime(elapsedSec);
  }
  orbit.update();
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
