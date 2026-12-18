import * as THREE from 'three';
import { VIDEO_WIDTH, VIDEO_HEIGHT } from '../core/Engine.js';

function seededRandom(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export class SceneBuilder {
  constructor(engine, timeline, assetLoader) {
    this.engine = engine;
    this.timeline = timeline;
    this.assetLoader = assetLoader;
    this.roteiro = null;
    this.disposables = [];

    // Estados controlados exclusivamente pela timeline do GSAP (zero Clock/Date.now).
    this.colorState = {
      bgR: 0.03,
      bgG: 0.05,
      bgB: 0.11,
      accR: 0.22,
      accG: 0.74,
      accB: 0.97
    };
    this.cameraLookTarget = new THREE.Vector3(0, 0.35, 0);
    this.particleState = { phase: 0 };
    this.captionRenderKey = '';
    this.sceneEntries = [];
  }

  async build(roteiro) {
    this.roteiro = roteiro;
    const cenas = roteiro.cenas || [];
    if (cenas.length === 0) {
      throw new Error('O roteiro precisa conter ao menos uma cena em "cenas".');
    }

    this._buildStage();
    this._buildParticles();
    this._buildOverlayGraphics();

    const firstScene = cenas[0];
    this._initColorsFromScene(firstScene);

    // Monta cada cena do roteiro na timeline determinística.
    for (let i = 0; i < cenas.length; i++) {
      const cena = cenas[i];
      const prevCena = i > 0 ? cenas[i - 1] : cena;
      const heroGroup = await this._createSceneElement(cena);
      this.engine.scene.add(heroGroup);
      this.sceneEntries.push({ cena, heroGroup, index: i });
      this._scheduleSceneAnimations(cena, prevCena, heroGroup, i, cenas.length);
    }

    // Movimento determinístico global das partículas e luzes ao longo de toda a duração.
    this._scheduleGlobalAtmosphere(roteiro.duration);

    // Sincroniza estado inicial no frame 0.
    this.syncAtTime(0);
  }

  _initColorsFromScene(cena) {
    const bg = new THREE.Color(cena.corFundo || '#080d1a');
    const acc = new THREE.Color(cena.corDestaque || '#38bdf8');
    this.colorState.bgR = bg.r;
    this.colorState.bgG = bg.g;
    this.colorState.bgB = bg.b;
    this.colorState.accR = acc.r;
    this.colorState.accG = acc.g;
    this.colorState.accB = acc.b;
    this._applyColors();
  }

  _buildStage() {
    this.stageGroup = new THREE.Group();
    this.stageGroup.name = 'studio-stage';

    // Piso escuro reflexivo para receber sombras e reflexos suaves.
    const floorGeo = new THREE.CircleGeometry(18, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#090d16',
      roughness: 0.32,
      metalness: 0.55
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.1;
    floor.receiveShadow = true;
    this.stageGroup.add(floor);

    // Grade sutil de estúdio no piso.
    this.gridHelper = new THREE.GridHelper(24, 32, '#38bdf8', '#1e293b');
    this.gridHelper.position.y = -2.09;
    this.gridHelper.material.transparent = true;
    this.gridHelper.material.opacity = 0.24;
    this.stageGroup.add(this.gridHelper);

    // Pedestal holográfico minimalista abaixo do elemento central.
    const pedestalGeo = new THREE.CylinderGeometry(1.55, 1.85, 0.22, 48);
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.25,
      metalness: 0.85
    });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -1.98;
    pedestal.receiveShadow = true;
    pedestal.castShadow = true;
    this.stageGroup.add(pedestal);

    // Anel luminoso do pedestal sincronizado com corDestaque.
    const ringGeo = new THREE.TorusGeometry(1.62, 0.025, 16, 96);
    this.pedestalRingMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.5
    });
    const pedestalRing = new THREE.Mesh(ringGeo, this.pedestalRingMat);
    pedestalRing.rotation.x = Math.PI / 2;
    pedestalRing.position.y = -1.86;
    this.stageGroup.add(pedestalRing);

    // Arco de fundo luminoso sutil para dar profundidade vertical 9:16.
    const haloGeo = new THREE.TorusGeometry(3.35, 0.018, 12, 120);
    this.backHaloMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.22
    });
    this.backHalo = new THREE.Mesh(haloGeo, this.backHaloMat);
    this.backHalo.position.set(0, 0.45, -3.2);
    this.stageGroup.add(this.backHalo);

    this.engine.scene.add(this.stageGroup);
  }

  _buildParticles() {
    const count = 180;
    const positions = new Float32Array(count * 3);
    this.particleSeeds = [];

    for (let i = 0; i < count; i++) {
      const angle = seededRandom(i * 3 + 1) * Math.PI * 2;
      const radius = 2.0 + seededRandom(i * 3 + 2) * 5.2;
      const baseY = (seededRandom(i * 3 + 3) - 0.45) * 9.5;
      const speedY = 0.6 + seededRandom(i * 7 + 4) * 1.4;
      const sway = 0.15 + seededRandom(i * 11 + 5) * 0.45;
      const phaseOffset = seededRandom(i * 13 + 6) * Math.PI * 2;

      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius - 1.2;

      positions[i * 3] = x;
      positions[i * 3 + 1] = baseY;
      positions[i * 3 + 2] = z;

      this.particleSeeds.push({
        baseX: x,
        baseY,
        baseZ: z,
        speedY,
        sway,
        phaseOffset
      });
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const spriteTexture = this._createParticleTexture();
    this.particleMat = new THREE.PointsMaterial({
      color: '#38bdf8',
      size: 0.12,
      map: spriteTexture,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.particles = new THREE.Points(geometry, this.particleMat);
    this.engine.scene.add(this.particles);
  }

  _createParticleTexture() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.65)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _buildOverlayGraphics() {
    // Canvas 2D de alta resolução (1080x1920) para legendas sincronizadas e badge de cena.
    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.width = VIDEO_WIDTH;
    this.overlayCanvas.height = VIDEO_HEIGHT;
    this.overlayCtx = this.overlayCanvas.getContext('2d');

    this.overlayTexture = new THREE.CanvasTexture(this.overlayCanvas);
    this.overlayTexture.colorSpace = THREE.SRGBColorSpace;
    this.overlayTexture.minFilter = THREE.LinearFilter;
    this.overlayTexture.magFilter = THREE.LinearFilter;

    const overlayGeo = new THREE.PlaneGeometry(VIDEO_WIDTH, VIDEO_HEIGHT);
    const overlayMat = new THREE.MeshBasicMaterial({
      map: this.overlayTexture,
      transparent: true,
      depthTest: false,
      depthWrite: false
    });

    this.overlayMesh = new THREE.Mesh(overlayGeo, overlayMat);
    this.engine.overlayScene.add(this.overlayMesh);
  }

  async _createSceneElement(cena) {
    const el = cena.elemento || { tipo: 'procedural', forma: 'cristal' };
    const accent = cena.corDestaque || '#38bdf8';
    const wrapper = new THREE.Group();
    wrapper.name = `scene-element:${cena.id}`;
    wrapper.position.set(0, 0.35, 0);

    let child;
    if (el.tipo === 'model' && el.src) {
      child = await this.assetLoader.loadGLB(el.src, {
        targetSize: el.escala ? el.escala * 2.4 : 2.6
      });
    } else if (el.tipo === 'photo' && el.src) {
      child = await this.assetLoader.loadPhotoPlane(el.src, {
        height: el.altura ?? 3.2,
        framed: el.framed ?? true,
        accentColor: accent
      });
    } else {
      child = this._createProceduralHero(el.forma || 'cristal', accent);
    }

    const baseScale = el.tipo === 'procedural' ? (el.escala ?? 1.0) : 1.0;
    child.scale.setScalar(baseScale);
    wrapper.add(child);
    wrapper.userData.heroChild = child;

    return wrapper;
  }

  _createProceduralHero(forma, accentHex) {
    const group = new THREE.Group();

    const coreMetalMat = new THREE.MeshPhysicalMaterial({
      color: '#111827',
      metalness: 0.88,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      reflectivity: 1.0,
      emissive: accentHex,
      emissiveIntensity: 0.22
    });

    const accentEmissiveMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 2.0,
      roughness: 0.2,
      metalness: 0.4
    });

    const wireMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      wireframe: true,
      transparent: true,
      opacity: 0.26
    });

    if (forma === 'torusKnot') {
      const knot = new THREE.Mesh(
        new THREE.TorusKnotGeometry(0.92, 0.28, 180, 32),
        coreMetalMat
      );
      knot.castShadow = true;
      knot.receiveShadow = true;
      group.add(knot);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.024, 16, 96), accentEmissiveMat);
      ring.rotation.x = Math.PI / 3;
      ring.name = 'orbitRingA';
      group.add(ring);

      const ringB = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.014, 16, 96), accentEmissiveMat);
      ringB.rotation.y = Math.PI / 3;
      ringB.name = 'orbitRingB';
      group.add(ringB);
    } else if (forma === 'esferaOrbital') {
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 2), coreMetalMat);
      core.castShadow = true;
      core.receiveShadow = true;
      group.add(core);

      const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.18, 1), wireMat);
      shell.name = 'outerShell';
      group.add(shell);

      const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.032, 16, 96), accentEmissiveMat);
      ringA.rotation.x = Math.PI / 2.6;
      ringA.name = 'orbitRingA';
      group.add(ringA);

      const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.02, 16, 96), accentEmissiveMat);
      ringB.rotation.x = -Math.PI / 3;
      ringB.rotation.y = Math.PI / 4;
      ringB.name = 'orbitRingB';
      group.add(ringB);

      // Satélites orbitais
      for (let s = 0; s < 3; s++) {
        const angle = (s / 3) * Math.PI * 2;
        const sat = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 20), accentEmissiveMat);
        sat.position.set(Math.cos(angle) * 1.58, Math.sin(angle) * 0.55, Math.sin(angle) * 1.58);
        group.add(sat);
      }
    } else {
      // "cristal" — núcleo prismático com núcleo interno brilhante e anéis giroscópicos.
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), coreMetalMat);
      crystal.scale.set(0.95, 1.32, 0.95);
      crystal.castShadow = true;
      crystal.receiveShadow = true;
      group.add(crystal);

      const innerCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), accentEmissiveMat);
      innerCore.scale.set(0.9, 1.25, 0.9);
      group.add(innerCore);

      const cage = new THREE.Mesh(new THREE.OctahedronGeometry(1.38, 0), wireMat);
      cage.scale.set(0.95, 1.32, 0.95);
      cage.name = 'outerShell';
      group.add(cage);

      const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.025, 16, 96), accentEmissiveMat);
      ringA.rotation.x = Math.PI / 2.2;
      ringA.rotation.y = 0.25;
      ringA.name = 'orbitRingA';
      group.add(ringA);

      const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.98, 0.015, 16, 96), accentEmissiveMat);
      ringB.rotation.x = -Math.PI / 2.8;
      ringB.rotation.y = -0.4;
      ringB.name = 'orbitRingB';
      group.add(ringB);
    }

    return group;
  }

  _scheduleSceneAnimations(cena, prevCena, heroGroup, index, totalScenes) {
    const tl = this.timeline.gsapTimeline;
    const start = cena.inicio;
    const end = cena.fim;
    const segDur = Math.max(0.1, end - start);
    const enterDur = Math.min(0.45, segDur * 0.28);
    const exitDur = Math.min(0.35, segDur * 0.22);

    const isFirst = index === 0;
    const isLast = index === totalScenes - 1;

    // Cena 1 já começa visível e enquadrada no Frame 0 (thumbnail/hook imediato).
    const startScale = isFirst ? 0.9 : 0.001;
    const startY = isFirst ? 0.28 : -0.25;

    heroGroup.visible = isFirst;
    heroGroup.scale.setScalar(startScale);

    tl.fromTo(
      heroGroup.scale,
      { x: startScale, y: startScale, z: startScale },
      {
        x: 1,
        y: 1,
        z: 1,
        duration: enterDur,
        ease: isFirst ? 'power2.out' : 'back.out(1.45)',
        immediateRender: isFirst
      },
      start
    );

    // Flutuação e rotação cinematográfica contínua durante toda a cena.
    tl.fromTo(
      heroGroup.position,
      { y: startY },
      {
        y: 0.45,
        duration: enterDur,
        ease: 'power3.out',
        immediateRender: isFirst
      },
      start
    );

    tl.to(
      heroGroup.position,
      {
        y: 0.72,
        duration: Math.max(0.2, segDur - enterDur),
        ease: 'sine.inOut'
      },
      start + enterDur
    );

    tl.fromTo(
      heroGroup.rotation,
      { y: -0.45, x: 0.08 },
      {
        y: Math.PI * 1.45,
        x: -0.06,
        duration: segDur,
        ease: 'power1.inOut',
        immediateRender: isFirst
      },
      start
    );

    // Anima sub-anéis giroscópicos de forma determinística se existirem.
    const ringA = heroGroup.getObjectByName('orbitRingA');
    const ringB = heroGroup.getObjectByName('orbitRingB');
    const outerShell = heroGroup.getObjectByName('outerShell');

    if (ringA) {
      tl.fromTo(
        ringA.rotation,
        { z: ringA.rotation.z },
        { z: ringA.rotation.z + Math.PI * 2, duration: segDur, ease: 'none', immediateRender: isFirst },
        start
      );
    }
    if (ringB) {
      tl.fromTo(
        ringB.rotation,
        { z: ringB.rotation.z, x: ringB.rotation.x },
        {
          z: ringB.rotation.z - Math.PI * 1.5,
          x: ringB.rotation.x + 0.8,
          duration: segDur,
          ease: 'none',
          immediateRender: isFirst
        },
        start
      );
    }
    if (outerShell) {
      tl.fromTo(
        outerShell.rotation,
        { y: outerShell.rotation.y },
        { y: outerShell.rotation.y - Math.PI, duration: segDur, ease: 'none', immediateRender: isFirst },
        start
      );
    }

    // Transição de saída antes da próxima cena (exceto na cena final).
    if (!isLast) {
      const exitStart = Math.max(start + enterDur, end - exitDur);
      tl.to(
        heroGroup.scale,
        {
          x: 0.001,
          y: 0.001,
          z: 0.001,
          duration: exitDur,
          ease: 'power2.in'
        },
        exitStart
      );
    }

    // Cores de fundo e destaque da cena com fromTo explícito para seek aleatório exato.
    const fromBg = new THREE.Color(prevCena.corFundo || '#080d1a');
    const fromAcc = new THREE.Color(prevCena.corDestaque || '#38bdf8');
    const targetBg = new THREE.Color(cena.corFundo || '#080d1a');
    const targetAcc = new THREE.Color(cena.corDestaque || '#38bdf8');
    const colorTransDur = isFirst ? 0.001 : Math.min(0.6, segDur * 0.35);

    tl.fromTo(
      this.colorState,
      {
        bgR: fromBg.r,
        bgG: fromBg.g,
        bgB: fromBg.b,
        accR: fromAcc.r,
        accG: fromAcc.g,
        accB: fromAcc.b
      },
      {
        bgR: targetBg.r,
        bgG: targetBg.g,
        bgB: targetBg.b,
        accR: targetAcc.r,
        accG: targetAcc.g,
        accB: targetAcc.b,
        duration: colorTransDur,
        ease: 'power2.inOut',
        immediateRender: isFirst,
        onUpdate: () => this._applyColors()
      },
      start
    );

    // Movimento de câmera dirigido pelo roteiro.
    const camCfg = cena.camera;
    if (camCfg) {
      const p0 = camCfg.posInicial || [0, 1.4, 7.2];
      const p1 = camCfg.posFinal || p0;
      const prevLook = prevCena.camera?.lookAt || [0, 0.35, 0];
      const look = camCfg.lookAt || [0, 0.35, 0];

      if (isFirst) {
        this.engine.camera.position.set(p0[0], p0[1], p0[2]);
        this.cameraLookTarget.set(look[0], look[1], look[2]);
      }

      tl.fromTo(
        this.engine.camera.position,
        { x: p0[0], y: p0[1], z: p0[2] },
        {
          x: p1[0],
          y: p1[1],
          z: p1[2],
          duration: segDur,
          ease: 'power1.inOut',
          immediateRender: isFirst
        },
        start
      );

      tl.fromTo(
        this.cameraLookTarget,
        { x: prevLook[0], y: prevLook[1], z: prevLook[2] },
        {
          x: look[0],
          y: look[1],
          z: look[2],
          duration: Math.min(0.5, segDur * 0.3),
          ease: 'power2.out',
          immediateRender: isFirst
        },
        start
      );
    }
  }

  _scheduleGlobalAtmosphere(duration) {
    const tl = this.timeline.gsapTimeline;

    // Fase determinística de 0 -> 1 para partículas e pulso de luz.
    tl.to(
      this.particleState,
      {
        phase: 1,
        duration,
        ease: 'none',
        onUpdate: () => this._updateParticlesFromPhase()
      },
      0
    );

    // Órbita suave da luz de destaque ao longo do vídeo.
    tl.to(
      this.engine.lights.accent.position,
      {
        x: 2.6,
        y: 2.8,
        duration: duration * 0.5,
        ease: 'sine.inOut'
      },
      0
    );
    tl.to(
      this.engine.lights.accent.position,
      {
        x: -2.4,
        y: 2.1,
        duration: duration * 0.5,
        ease: 'sine.inOut'
      },
      duration * 0.5
    );

    // Rotação sutil do halo traseiro.
    tl.to(
      this.backHalo.rotation,
      {
        z: Math.PI * 0.5,
        duration,
        ease: 'none'
      },
      0
    );
  }

  _applyColors() {
    const { bgR, bgG, bgB, accR, accG, accB } = this.colorState;
    this.engine.scene.background.setRGB(bgR, bgG, bgB);
    if (this.engine.scene.fog) {
      this.engine.scene.fog.color.setRGB(bgR, bgG, bgB);
    }

    this.engine.lights.accent.color.setRGB(accR, accG, accB);
    this.engine.lights.rim.color.setRGB(accR, accG, accB);
    this.engine.lights.underGlow.color.setRGB(accR, accG, accB);

    this.pedestalRingMat.color.setRGB(accR, accG, accB);
    this.pedestalRingMat.emissive.setRGB(accR, accG, accB);
    this.backHaloMat.color.setRGB(accR, accG, accB);
    this.particleMat.color.setRGB(accR, accG, accB);
  }

  _updateParticlesFromPhase() {
    const posAttr = this.particles.geometry.getAttribute('position');
    const arr = posAttr.array;
    const p = this.particleState.phase;
    const tau = Math.PI * 2;

    for (let i = 0; i < this.particleSeeds.length; i++) {
      const s = this.particleSeeds[i];
      // Movimento vertical contínuo e oscilação lateral 100% determinísticos por fase.
      let y = s.baseY + p * s.speedY * 2.4;
      if (y > 5.0) y -= 9.5;
      const x = s.baseX + Math.sin(p * tau + s.phaseOffset) * s.sway;
      const z = s.baseZ + Math.cos(p * tau + s.phaseOffset) * s.sway;

      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    }

    posAttr.needsUpdate = true;
  }

  /**
   * Chamado a cada atualização da timeline (play, scrub ou window.renderFrame).
   * Atualiza visibilidade, câmera e overlay 2D de legenda sincronizado ao tempo exato.
   */
  syncAtTime(time) {
    const total = this.sceneEntries.length;
    for (let i = 0; i < total; i++) {
      const { cena, heroGroup } = this.sceneEntries[i];
      const isLast = i === total - 1;
      heroGroup.visible = time >= cena.inicio && (time < cena.fim || (isLast && time <= cena.fim + 0.001));
    }
    this._applyColors();
    this._updateParticlesFromPhase();
    this.engine.camera.lookAt(this.cameraLookTarget);
    this._renderOverlayForTime(time);
  }

  _findActiveScene(time) {
    const cenas = this.roteiro?.cenas || [];
    for (let i = 0; i < cenas.length; i++) {
      const c = cenas[i];
      const isLast = i === cenas.length - 1;
      if (time >= c.inicio && (time < c.fim || (isLast && time <= c.fim + 0.001))) {
        return { cena: c, index: i };
      }
    }
    return cenas.length > 0 ? { cena: cenas[0], index: 0 } : null;
  }

  _renderOverlayForTime(time) {
    const active = this._findActiveScene(time);
    if (!active) return;

    const { cena, index } = active;
    const segDur = Math.max(0.1, cena.fim - cena.inicio);
    const localT = clamp(time - cena.inicio, 0, segDur);
    const fadeIn = index === 0 ? 1 : clamp(localT / 0.24, 0, 1);
    const fadeOut = index === this.roteiro.cenas.length - 1
      ? 1
      : clamp((segDur - localT) / 0.2, 0, 1);
    const alpha = Math.min(fadeIn, fadeOut);
    const slideY = (1 - fadeIn) * 26;
    const sceneProgress = clamp(localT / segDur, 0, 1);

    const key = `${cena.id}|${alpha.toFixed(3)}|${sceneProgress.toFixed(3)}`;
    if (key === this.captionRenderKey) return;
    this.captionRenderKey = key;

    const ctx = this.overlayCtx;
    ctx.clearRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);

    const accent = cena.corDestaque || '#38bdf8';

    // Vinheta sutil superior/inferior para leitura confortável em feed vertical.
    const topGrad = ctx.createLinearGradient(0, 0, 0, 320);
    topGrad.addColorStop(0, 'rgba(3, 7, 18, 0.58)');
    topGrad.addColorStop(1, 'rgba(3, 7, 18, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, VIDEO_WIDTH, 320);

    const botGrad = ctx.createLinearGradient(0, VIDEO_HEIGHT - 640, 0, VIDEO_HEIGHT);
    botGrad.addColorStop(0, 'rgba(3, 7, 18, 0)');
    botGrad.addColorStop(0.55, 'rgba(3, 7, 18, 0.52)');
    botGrad.addColorStop(1, 'rgba(3, 7, 18, 0.86)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, VIDEO_HEIGHT - 640, VIDEO_WIDTH, 640);

    // Badge superior com tag da cena.
    ctx.save();
    ctx.globalAlpha = 0.25 + alpha * 0.75;
    const tagText = (cena.tag || `CENA 0${index + 1}`).toUpperCase();
    ctx.font = '700 26px "Inter", "Segoe UI", system-ui, sans-serif';
    const tagMetrics = ctx.measureText(tagText);
    const pillW = tagMetrics.width + 76;
    const pillH = 58;
    const pillX = (VIDEO_WIDTH - pillW) / 2;
    const pillY = 96;

    this._roundRect(ctx, pillX, pillY, pillW, pillH, 29);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = accent;
    ctx.stroke();

    // Ponto luminoso no badge.
    ctx.beginPath();
    ctx.arc(pillX + 30, pillY + pillH / 2, 7, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, pillX + 50, pillY + pillH / 2 + 1);
    ctx.restore();

    // Cartão de legenda / narração sincronizado na zona segura inferior (Reels/Shorts).
    if (cena.narracao) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(0, slideY);

      const boxW = 920;
      const boxX = (VIDEO_WIDTH - boxW) / 2;
      const padX = 48;
      const padY = 38;
      const lineHeight = 62;

      ctx.font = '700 46px "Inter", "Segoe UI", system-ui, sans-serif';
      const lines = this._wrapText(ctx, cena.narracao, boxW - padX * 2);
      const boxH = lines.length * lineHeight + padY * 2 + 18;
      const boxY = VIDEO_HEIGHT - 300 - boxH;

      this._roundRect(ctx, boxX, boxY, boxW, boxH, 30);
      ctx.fillStyle = 'rgba(8, 13, 26, 0.76)';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.stroke();

      // Barra de acento da cena no topo do cartão.
      const barW = (boxW - 96) * sceneProgress;
      this._roundRect(ctx, boxX + 48, boxY + 20, boxW - 96, 6, 3);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fill();

      if (barW > 4) {
        this._roundRect(ctx, boxX + 48, boxY + 20, barW, 6, 3);
        ctx.fillStyle = accent;
        ctx.fill();
      }

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const textStartY = boxY + padY + 42;
      for (let l = 0; l < lines.length; l++) {
        ctx.fillText(lines[l], VIDEO_WIDTH / 2, textStartY + l * lineHeight);
      }

      ctx.restore();
    }

    this.overlayTexture.needsUpdate = true;
  }

  _wrapText(ctx, text, maxWidth) {
    const words = text.split(/\s+/);
    const lines = [];
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  _roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
}
