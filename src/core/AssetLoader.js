import * as THREE from 'three';

function isAbsoluteUrl(url) {
  return /^(https?:)?\/\//i.test(url) || url.startsWith('/');
}

export class AssetLoader {
  constructor(renderer = null, { projectName = 'exemplo-storytelling' } = {}) {
    this.renderer = renderer;
    this.projectName = projectName;
    this.textureLoader = new THREE.TextureLoader();

    this.jsModuleCache = new Map();
    this.textureCache = new Map();
    this.audioCache = new Map();
  }

  setProject(projectName) {
    this.projectName = projectName;
  }

  getProjectAssetUrl(subdir, filename) {
    if (!filename) return null;
    if (isAbsoluteUrl(filename)) return filename;
    const clean = filename.replace(/^\.?\//, '');
    if (clean.startsWith(`${subdir}/`) || clean.startsWith('assets/')) {
      return `/projects/${encodeURIComponent(this.projectName)}/${clean}`;
    }
    return `/projects/${encodeURIComponent(this.projectName)}/${subdir}/${clean}`;
  }

  /**
   * Resolução unificada de modelos 3D (AI-Native / CLI-First):
   * 1. Importa módulo procedural `.js` em `projects/<projeto>/assets/models/<nome>.js` (contrato `createModel(THREE)`).
   * 2. Se não existir, retorna fallback procedural sem quebrar a cena.
   */
  async loadModel(modelRef, options = {}) {
    if (!modelRef) {
      const fb = this._createFallbackModel(options.accentColor || '#38bdf8');
      return {
        type: 'fallback',
        group: fb,
        scene: fb,
        controls: null,
        animations: [],
        isFallback: true,
        source: null
      };
    }

    const cleanRef = String(modelRef).trim();
    const isExplicitJS = /\.js$/i.test(cleanRef);
    const baseName = cleanRef.replace(/\.js$/i, '');

    // 1. Módulo procedural Three.js criado pela CLI (`createModel(THREE)`).
    const jsUrl = isExplicitJS
      ? this.getProjectAssetUrl('assets/models', cleanRef)
      : this.getProjectAssetUrl('assets/models', `${baseName}.js`);

    const jsResult = await this._tryLoadProceduralJsModule(jsUrl);
    if (jsResult) {
      return jsResult;
    }

    // 2. Fallback inteligente sem quebrar a cena.
    console.info(
      `[AssetLoader] Modelo "${cleanRef}" não encontrado em projects/${this.projectName}/assets/models/. Usando fallback procedural.`
    );
    const fallbackGroup = this._createFallbackModel(options.accentColor || '#38bdf8');
    return {
      type: 'fallback',
      group: fallbackGroup,
      scene: fallbackGroup,
      controls: null,
      animations: [],
      isFallback: true,
      source: null
    };
  }

  async _tryLoadProceduralJsModule(jsUrl) {
    try {
      let mod;
      if (this.jsModuleCache.has(jsUrl)) {
        mod = await this.jsModuleCache.get(jsUrl);
      } else {
        // Verifica existência antes do import dinâmico para evitar ruído desnecessário.
        const probe = await fetch(jsUrl, { method: 'HEAD' });
        if (!probe.ok) {
          return null;
        }
        const promise = import(/* @vite-ignore */ jsUrl);
        this.jsModuleCache.set(jsUrl, promise);
        mod = await promise;
      }

      if (typeof mod?.createModel !== 'function') {
        console.warn(
          `[AssetLoader] O arquivo "${jsUrl}" não exporta a função obrigatória createModel(THREE).`
        );
        return null;
      }

      const built = mod.createModel(THREE);
      if (!built || !built.group) {
        console.warn(
          `[AssetLoader] createModel(THREE) em "${jsUrl}" deve retornar { group, controls? }.`
        );
        return null;
      }

      return {
        type: 'js-module',
        group: built.group,
        scene: built.group,
        controls: built.controls || null,
        animations: [],
        isFallback: false,
        source: jsUrl
      };
    } catch (error) {
      console.warn(`[AssetLoader] Falha ao importar módulo procedural "${jsUrl}":`, error?.message || error);
      return null;
    }
  }

  /**
   * Carrega foto .png como plano 2.5D iluminado (resolve automaticamente em projects/<projeto>/assets/images/).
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

    const resolvedUrl = this.getProjectAssetUrl('assets/images', url);

    try {
      let texture;
      if (this.textureCache.has(resolvedUrl)) {
        texture = await this.textureCache.get(resolvedUrl);
      } else {
        const promise = this.textureLoader.loadAsync(resolvedUrl);
        this.textureCache.set(resolvedUrl, promise);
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
      group.name = `photo25d:${resolvedUrl}`;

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
      console.warn(
        `[AssetLoader] Foto PNG indisponível ("${resolvedUrl}"). Usando card 2.5D fallback.`,
        error?.message || error
      );
      return {
        object: this._createFallbackPhotoCard(height, accentColor, label),
        isFallback: true
      };
    }
  }

  /**
   * Carregamento e cache de áudios .mp3 (resolve em projects/<projeto>/assets/audio/).
   */
  async loadAudio(url) {
    if (!url) {
      return { url: null, buffer: null, loaded: false };
    }

    const resolvedUrl = this.getProjectAssetUrl('assets/audio', url);
    if (this.audioCache.has(resolvedUrl)) {
      return this.audioCache.get(resolvedUrl);
    }

    const promise = (async () => {
      try {
        const response = await fetch(resolvedUrl);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const arrayBuffer = await response.arrayBuffer();
        return { url: resolvedUrl, buffer: arrayBuffer, loaded: true };
      } catch (error) {
        console.warn(
          `[AssetLoader] Áudio MP3 ainda não disponível ("${resolvedUrl}"). Seguindo sem áudio.`,
          error?.message || error
        );
        return { url: resolvedUrl, buffer: null, loaded: false };
      }
    })();

    this.audioCache.set(resolvedUrl, promise);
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
