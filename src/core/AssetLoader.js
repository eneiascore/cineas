import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export class AssetLoader {
  constructor(renderer = null) {
    this.renderer = renderer;
    this.gltfLoader = new GLTFLoader();
    this.textureLoader = new THREE.TextureLoader();

    this.gltfCache = new Map();
    this.textureCache = new Map();
    this.audioCache = new Map();
  }

  /**
   * Carrega modelo .glb/.gltf com cache e clonagem segura para SkinnedMesh/Rig.
   * Nunca lança exceção fatal: retorna fallback procedural sinalizado em `isFallback: true`.
   */
  async loadGLB(url, options = {}) {
    const {
      targetSize = 2.4,
      centerY = true,
      castShadow = true,
      receiveShadow = true,
      envMapIntensity = 1.25,
      preserveRaw = false
    } = options;

    if (!url) {
      return {
        scene: this._createFallbackModel('#38bdf8'),
        animations: [],
        isFallback: true
      };
    }

    try {
      let gltf;
      if (this.gltfCache.has(url)) {
        gltf = await this.gltfCache.get(url);
      } else {
        const promise = this.gltfLoader.loadAsync(url);
        this.gltfCache.set(url, promise);
        gltf = await promise;
      }

      const cloned = SkeletonUtils.clone(gltf.scene);
      const wrapper = new THREE.Group();
      wrapper.name = `glb:${url}`;

      cloned.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = castShadow;
          child.receiveShadow = receiveShadow;
          if (child.material) {
            child.material = Array.isArray(child.material)
              ? child.material.map((m) => m.clone())
              : child.material.clone();
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            for (const mat of mats) {
              if ('envMapIntensity' in mat) {
                mat.envMapIntensity = envMapIntensity;
              }
            }
          }
        }
      });

      if (!preserveRaw) {
        const box = new THREE.Box3().setFromObject(cloned);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = targetSize / maxDim;
        cloned.scale.setScalar(scale);

        cloned.position.x = -center.x * scale;
        cloned.position.z = -center.z * scale;
        cloned.position.y = centerY ? -center.y * scale : -box.min.y * scale;
      }

      wrapper.add(cloned);

      return {
        scene: wrapper,
        rawRoot: cloned,
        animations: gltf.animations || [],
        isFallback: false
      };
    } catch (error) {
      console.warn(`[AssetLoader] Modelo GLB indisponível ("${url}"). Usando fallback procedural.`, error?.message || error);
      return {
        scene: this._createFallbackModel('#a855f7'),
        animations: [],
        isFallback: true
      };
    }
  }

  /**
   * Carrega foto .png (produto ou pessoa) como plano 2.5D iluminado com moldura opcional.
   * Fallback automático para card 2.5D estilizado caso o arquivo não exista.
   */
  async loadPhotoPlane(url, options = {}) {
    const {
      height = 3.0,
      framed = true,
      accentColor = '#38bdf8',
      roughness = 0.3,
      metalness = 0.08,
      label = 'SHOWCASE 2.5D'
    } = options;

    if (!url) {
      return {
        object: this._createFallbackPhotoCard(height, accentColor, label),
        isFallback: true
      };
    }

    try {
      let texture;
      if (this.textureCache.has(url)) {
        texture = await this.textureCache.get(url);
      } else {
        const promise = this.textureLoader.loadAsync(url);
        this.textureCache.set(url, promise);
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
      group.name = `photo25d:${url}`;

      const photoMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height),
        new THREE.MeshStandardMaterial({
          map: texture,
          transparent: true,
          alphaTest: 0.02,
          roughness,
          metalness,
          side: THREE.DoubleSide
        })
      );
      photoMesh.position.z = 0.08;
      photoMesh.castShadow = true;
      photoMesh.receiveShadow = true;
      group.add(photoMesh);

      if (framed) {
        const pad = 0.22;
        const backGeo = new THREE.BoxGeometry(width + pad * 2, height + pad * 2, 0.09);
        const backMat = new THREE.MeshPhysicalMaterial({
          color: '#0f172a',
          roughness: 0.16,
          metalness: 0.35,
          clearcoat: 1,
          clearcoatRoughness: 0.1,
          transparent: true,
          opacity: 0.85
        });
        const backMesh = new THREE.Mesh(backGeo, backMat);
        backMesh.position.z = -0.02;
        backMesh.castShadow = true;
        backMesh.receiveShadow = true;
        group.add(backMesh);

        const edgeMat = new THREE.LineBasicMaterial({
          color: accentColor,
          transparent: true,
          opacity: 0.85
        });
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(backGeo), edgeMat);
        edges.position.z = -0.02;
        group.add(edges);

        group.userData.setAccentColor = (c) => edgeMat.color.set(c);
      }

      return { object: group, isFallback: false };
    } catch (error) {
      console.warn(`[AssetLoader] Foto PNG indisponível ("${url}"). Usando card 2.5D fallback.`, error?.message || error);
      return {
        object: this._createFallbackPhotoCard(height, accentColor, label),
        isFallback: true
      };
    }
  }

  /**
   * Preparação para carregamento e cache de áudios .mp3 (futuro Gemini TTS).
   */
  async loadAudio(url) {
    if (!url) {
      return { url: null, buffer: null, loaded: false };
    }

    if (this.audioCache.has(url)) {
      return this.audioCache.get(url);
    }

    const promise = (async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const arrayBuffer = await response.arrayBuffer();
        return { url, buffer: arrayBuffer, loaded: true };
      } catch (error) {
        console.warn(`[AssetLoader] Áudio MP3 ainda não disponível ("${url}"). Seguindo sem áudio.`, error?.message || error);
        return { url, buffer: null, loaded: false };
      }
    })();

    this.audioCache.set(url, promise);
    return promise;
  }

  _createFallbackModel(accentColor = '#38bdf8') {
    const group = new THREE.Group();
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: '#111827',
      metalness: 0.86,
      roughness: 0.18,
      clearcoat: 1,
      emissive: accentColor,
      emissiveIntensity: 0.25
    });
    const mesh = new THREE.Mesh(new THREE.TorusKnotGeometry(0.75, 0.24, 140, 28), coreMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return group;
  }

  _createFallbackPhotoCard(height, accentColor, label) {
    const width = height * 0.78;
    const group = new THREE.Group();

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 512, 640);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#1e293b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 640);

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, 476, 604);

    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(256, 260, 96, 0, Math.PI * 2);
    ctx.globalAlpha = 0.22;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 32px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, 256, 440);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 22px Inter, system-ui, sans-serif';
    ctx.fillText('Asset 2.5D Fallback', 256, 485);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    const card = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, 0.09),
      new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.22,
        metalness: 0.25,
        clearcoat: 0.9
      })
    );
    card.castShadow = true;
    card.receiveShadow = true;
    group.add(card);

    return group;
  }
}
