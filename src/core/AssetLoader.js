import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export class AssetLoader {
  constructor(renderer = null) {
    this.renderer = renderer;
    this.gltfLoader = new GLTFLoader();
    this.textureLoader = new THREE.TextureLoader();
    this.cache = new Map();
  }

  /**
   * Carrega um modelo 3D (.glb / .gltf), normaliza escala, centraliza pivô
   * e configura sombras e reflexos de estúdio.
   */
  async loadGLB(url, options = {}) {
    const {
      targetSize = 2.6,
      centerY = true,
      castShadow = true,
      receiveShadow = true,
      envMapIntensity = 1.25
    } = options;

    try {
      let gltf;
      if (this.cache.has(url)) {
        gltf = await this.cache.get(url);
      } else {
        const promise = this.gltfLoader.loadAsync(url);
        this.cache.set(url, promise);
        gltf = await promise;
      }

      const root = gltf.scene.clone(true);
      const wrapper = new THREE.Group();
      wrapper.name = `model:${url}`;

      root.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = castShadow;
          child.receiveShadow = receiveShadow;
          if (child.material && 'envMapIntensity' in child.material) {
            child.material = child.material.clone();
            child.material.envMapIntensity = envMapIntensity;
          }
        }
      });

      // Normaliza escala e centraliza na origem para previsibilidade no roteiro.
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const scale = targetSize / maxDim;
      root.scale.setScalar(scale);

      root.position.x = -center.x * scale;
      root.position.z = -center.z * scale;
      root.position.y = centerY ? -center.y * scale : -box.min.y * scale;

      wrapper.add(root);
      return wrapper;
    } catch (error) {
      console.warn(`[AssetLoader] Falha ao carregar modelo GLB "${url}". Usando placeholder 3D.`, error);
      return this._createFallbackObject('#f472b6');
    }
  }

  /**
   * Carrega uma foto PNG (produto ou pessoa com transparência) e cria um plano 3D
   * estilizado com iluminação PBR, borda opcional e profundidade de estúdio.
   */
  async loadPhotoPlane(url, options = {}) {
    const {
      height = 3.2,
      framed = true,
      accentColor = '#38bdf8',
      roughness = 0.32,
      metalness = 0.08
    } = options;

    try {
      let texture;
      if (this.cache.has(url)) {
        texture = await this.cache.get(url);
      } else {
        const promise = this.textureLoader.loadAsync(url);
        this.cache.set(url, promise);
        texture = await promise;
      }

      texture.colorSpace = THREE.SRGBColorSpace;
      if (this.renderer) {
        texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      }

      const imgW = texture.image?.width || 1000;
      const imgH = texture.image?.height || 1000;
      const aspect = imgW / imgH;
      const width = height * aspect;

      const group = new THREE.Group();
      group.name = `photo:${url}`;

      const photoGeo = new THREE.PlaneGeometry(width, height);
      const photoMat = new THREE.MeshStandardMaterial({
        map: texture,
        transparent: true,
        alphaTest: 0.02,
        roughness,
        metalness,
        side: THREE.DoubleSide
      });

      const photoMesh = new THREE.Mesh(photoGeo, photoMat);
      photoMesh.position.z = 0.06;
      photoMesh.castShadow = true;
      photoMesh.receiveShadow = true;
      group.add(photoMesh);

      if (framed) {
        // Card translúcido estilizado atrás da foto para dar volume 3D e reflexo de luz.
        const pad = 0.22;
        const backGeo = new THREE.BoxGeometry(width + pad * 2, height + pad * 2, 0.08);
        const backMat = new THREE.MeshPhysicalMaterial({
          color: '#0f172a',
          roughness: 0.18,
          metalness: 0.35,
          transmission: 0.25,
          transparent: true,
          opacity: 0.88,
          clearcoat: 1.0,
          clearcoatRoughness: 0.12
        });
        const backMesh = new THREE.Mesh(backGeo, backMat);
        backMesh.position.z = -0.02;
        backMesh.castShadow = true;
        backMesh.receiveShadow = true;
        group.add(backMesh);

        const edgeGeo = new THREE.EdgesGeometry(backGeo);
        const edgeMat = new THREE.LineBasicMaterial({
          color: accentColor,
          transparent: true,
          opacity: 0.85
        });
        const edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
        edgeLines.position.z = -0.02;
        group.add(edgeLines);
      }

      return group;
    } catch (error) {
      console.warn(`[AssetLoader] Falha ao carregar foto PNG "${url}". Usando placeholder 3D.`, error);
      return this._createFallbackObject(accentColor);
    }
  }

  _createFallbackObject(accentColor = '#38bdf8') {
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.1, 1),
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        emissive: accentColor,
        emissiveIntensity: 0.35,
        metalness: 0.7,
        roughness: 0.25,
        wireframe: true
      })
    );
    group.add(mesh);
    return group;
  }
}
