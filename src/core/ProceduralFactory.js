import * as THREE from 'three';

function seededRandom(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Fábrica de elementos 3D procedurais sob demanda.
 * Cada elemento expõe opcionalmente:
 * - userData.setAccentColor(color: THREE.Color | string)
 * - userData.updateAtTime(globalTime: number, localTime: number, duration: number)
 */
export class ProceduralFactory {
  constructor() {
    this.builders = new Map();
    this._registerBuiltins();
  }

  register(type, builderFn) {
    this.builders.set(type, builderFn);
  }

  has(type) {
    return this.builders.has(type);
  }

  create(type, options = {}) {
    const builder = this.builders.get(type);
    if (!builder) {
      console.warn(`[ProceduralFactory] Elemento desconhecido "${type}". Usando fallback esfera_energia.`);
      return this.builders.get('esfera_energia')(options);
    }
    const obj = builder(options);
    obj.name = `procedural:${type}`;
    return obj;
  }

  _registerBuiltins() {
    this.register('cenario_estudio', (opts) => this._createStudioBackdrop(opts));
    this.register('grid_neon', (opts) => this._createGridNeon(opts));
    this.register('pedestal', (opts) => this._createPedestal(opts));
    this.register('particulas_atmosfera', (opts) => this._createParticles(opts));
    this.register('card_glass', (opts) => this._createCardGlass(opts));
    this.register('esfera_energia', (opts) => this._createEnergySphere(opts));
  }

  _createStudioBackdrop({ accentColor = '#38bdf8' } = {}) {
    const group = new THREE.Group();

    // Piso circular escuro de estúdio (baixo envMapIntensity evita aspecto cinza claro lavado).
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(18, 64),
      new THREE.MeshStandardMaterial({
        color: '#060a14',
        roughness: 0.72,
        metalness: 0.22,
        envMapIntensity: 0.16
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.1;
    floor.receiveShadow = true;
    group.add(floor);

    // Grade de estúdio ultra-sutil integrada ao piso escuro para dar referência espacial 3D.
    const subtleGrid = new THREE.GridHelper(22, 32, '#1e293b', '#111827');
    subtleGrid.position.y = -2.092;
    subtleGrid.material.transparent = true;
    subtleGrid.material.opacity = 0.22;
    group.add(subtleGrid);

    // Arco arquitetônico luminoso ao fundo para profundidade vertical 9:16.
    const archMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 1.6,
      roughness: 0.25,
      metalness: 0.6,
      transparent: true,
      opacity: 0.65
    });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(3.75, 0.028, 16, 120, Math.PI * 1.15), archMat);
    arch.position.set(0, 0.6, -4.4);
    arch.rotation.z = -Math.PI * 0.075;
    group.add(arch);

    // Pilares sutis de luz laterais.
    const pillarGeo = new THREE.BoxGeometry(0.06, 7.2, 0.06);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.32
    });
    const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
    leftPillar.position.set(-3.4, 1.5, -4.2);
    const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
    rightPillar.position.set(3.4, 1.5, -4.2);
    group.add(leftPillar, rightPillar);

    group.userData.setAccentColor = (color) => {
      archMat.color.set(color);
      archMat.emissive.set(color);
      pillarMat.color.set(color);
    };

    group.userData.updateAtTime = (t) => {
      const pulse = 1.25 + Math.sin(t * 2.4) * 0.35;
      archMat.emissiveIntensity = pulse;
      pillarMat.opacity = 0.24 + Math.sin(t * 1.8) * 0.08;
    };

    return group;
  }

  _createGridNeon({ accentColor = '#38bdf8' } = {}) {
    const group = new THREE.Group();

    const grid = new THREE.GridHelper(26, 34, accentColor, '#1e293b');
    grid.position.y = -2.08;
    grid.material.transparent = true;
    grid.material.opacity = 0.28;
    group.add(grid);

    // Anel radial neon no chão.
    const ringMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.42
    });
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(2.55, 2.62, 96), ringMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = -2.06;
    group.add(outerRing);

    const pulseRingMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.5
    });
    const pulseRing = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.47, 96), pulseRingMat);
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.position.y = -2.05;
    group.add(pulseRing);

    group.userData.setAccentColor = (color) => {
      ringMat.color.set(color);
      pulseRingMat.color.set(color);
    };

    group.userData.updateAtTime = (t) => {
      const cycle = (t * 0.45) % 1;
      const scale = 0.8 + cycle * 2.2;
      pulseRing.scale.setScalar(scale);
      pulseRingMat.opacity = (1 - cycle) * 0.45;
      grid.position.z = (t * 0.85) % (26 / 34);
    };

    return group;
  }

  _createPedestal({ accentColor = '#38bdf8', position = [0, -1.92, 0] } = {}) {
    const group = new THREE.Group();
    group.position.set(position[0], position[1], position[2]);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.22,
      metalness: 0.88
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.75, 0.34, 48), bodyMat);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const topPlate = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.42, 0.09, 48), bodyMat);
    topPlate.position.y = 0.21;
    topPlate.castShadow = true;
    topPlate.receiveShadow = true;
    group.add(topPlate);

    const ringMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 2.2,
      roughness: 0.18,
      metalness: 0.4
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.028, 16, 96), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.16;
    group.add(ring);

    const haloMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.3
    });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.014, 12, 96), haloMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.05;
    group.add(halo);

    group.userData.setAccentColor = (color) => {
      ringMat.color.set(color);
      ringMat.emissive.set(color);
      haloMat.color.set(color);
    };

    group.userData.updateAtTime = (t) => {
      ringMat.emissiveIntensity = 1.9 + Math.sin(t * 3.2) * 0.45;
      halo.position.y = 0.05 + Math.sin(t * 2.0) * 0.08;
    };

    return group;
  }

  _createParticles({ accentColor = '#38bdf8', count = 180 } = {}) {
    const group = new THREE.Group();
    const positions = new Float32Array(count * 3);
    const seeds = [];

    for (let i = 0; i < count; i++) {
      const angle = seededRandom(i * 3 + 1) * Math.PI * 2;
      const radius = 2.1 + seededRandom(i * 3 + 2) * 5.2;
      const baseY = (seededRandom(i * 3 + 3) - 0.35) * 9.5;
      const speedY = 0.45 + seededRandom(i * 7 + 4) * 1.1;
      const sway = 0.16 + seededRandom(i * 11 + 5) * 0.42;
      const offset = seededRandom(i * 13 + 6) * Math.PI * 2;

      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius - 1.2;

      positions[i * 3] = x;
      positions[i * 3 + 1] = baseY;
      positions[i * 3 + 2] = z;

      seeds.push({ baseX: x, baseY, baseZ: z, speedY, sway, offset });
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const tex = this._createGlowDotTexture();
    const material = new THREE.PointsMaterial({
      color: accentColor,
      size: 0.13,
      map: tex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    const points = new THREE.Points(geometry, material);
    group.add(points);

    group.userData.setAccentColor = (color) => {
      material.color.set(color);
    };

    group.userData.updateAtTime = (t) => {
      const attr = geometry.getAttribute('position');
      const arr = attr.array;
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i];
        const rawY = s.baseY + t * s.speedY * 0.55;
        const wrappedY = ((((rawY + 4.0) % 9.5) + 9.5) % 9.5) - 4.0;
        arr[i * 3] = s.baseX + Math.sin(t * 0.9 + s.offset) * s.sway;
        arr[i * 3 + 1] = wrappedY;
        arr[i * 3 + 2] = s.baseZ + Math.cos(t * 0.8 + s.offset) * s.sway;
      }
      attr.needsUpdate = true;
    };

    return group;
  }

  _createCardGlass({
    accentColor = '#38bdf8',
    title = 'CINEAS ENGINE',
    subtitle = '60 FPS • DETERMINÍSTICO',
    metric = '1080×1920',
    position = [1.45, 2.0, -0.4],
    scale = 1,
    rotationY = -0.18
  } = {}) {
    const group = new THREE.Group();
    group.position.set(position[0], position[1], position[2]);

    const cardW = 1.95 * scale;
    const cardH = 1.12 * scale;

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 294;
    const ctx = canvas.getContext('2d');

    const drawCard = (hex) => {
      ctx.clearRect(0, 0, 512, 294);
      ctx.fillStyle = 'rgba(10, 17, 34, 0.84)';
      ctx.fillRect(0, 0, 512, 294);

      ctx.fillStyle = hex;
      ctx.fillRect(24, 24, 10, 56);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 28px Inter, system-ui, sans-serif';
      ctx.fillText(title.toUpperCase().slice(0, 24), 50, 54);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 18px Inter, system-ui, sans-serif';
      ctx.fillText(subtitle.slice(0, 34), 50, 82);

      const cleanMetric = String(metric || '').slice(0, 24);
      const metricSize = cleanMetric.length > 16 ? 32 : cleanMetric.length > 12 ? 38 : 44;
      ctx.fillStyle = hex;
      ctx.font = `800 ${metricSize}px Inter, system-ui, sans-serif`;
      ctx.fillText(cleanMetric, 28, 172);

      // Barras estilizadas de telemetria.
      for (let b = 0; b < 14; b++) {
        const h = 18 + Math.round(seededRandom(b * 9 + 2) * 46);
        ctx.fillStyle = b % 3 === 0 ? hex : 'rgba(255,255,255,0.2)';
        ctx.fillRect(28 + b * 32, 260 - h, 20, h);
      }
    };

    drawCard(accentColor);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    const glassGeo = new THREE.BoxGeometry(cardW, cardH, 0.06);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#0f172a',
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 1,
      transparent: true,
      opacity: 0.78
    });
    const body = new THREE.Mesh(glassGeo, glassMat);
    body.castShadow = true;
    group.add(body);

    const faceMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.96
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(cardW - 0.06, cardH - 0.06), faceMat);
    face.position.z = 0.036;
    group.add(face);

    const borderMat = new THREE.LineBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.85
    });
    const border = new THREE.LineSegments(new THREE.EdgesGeometry(glassGeo), borderMat);
    group.add(border);

    const basePos = group.position.clone();
    let lastColorHex = new THREE.Color(accentColor).getHexString();

    group.userData.setAccentColor = (color) => {
      const c = new THREE.Color(color);
      borderMat.color.copy(c);
      const hex = c.getHexString();
      if (hex !== lastColorHex) {
        lastColorHex = hex;
        drawCard(`#${hex}`);
        tex.needsUpdate = true;
      }
    };

    group.userData.updateAtTime = (t) => {
      group.position.y = basePos.y + Math.sin(t * 2.1 + basePos.x) * 0.08;
      group.rotation.y = rotationY + Math.sin(t * 1.15 + basePos.x) * 0.06;
      group.rotation.x = Math.cos(t * 1.4) * 0.03;
    };

    return group;
  }

  _createEnergySphere({ accentColor = '#38bdf8', position = [0, 0.45, 0], scale = 1 } = {}) {
    const group = new THREE.Group();
    group.position.set(position[0], position[1], position[2]);
    group.scale.setScalar(scale);

    const coreMat = new THREE.MeshPhysicalMaterial({
      color: '#111827',
      metalness: 0.9,
      roughness: 0.14,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      emissive: accentColor,
      emissiveIntensity: 0.35
    });
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.84, 1), coreMat);
    core.castShadow = true;
    core.receiveShadow = true;
    group.add(core);

    const wireMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      wireframe: true,
      transparent: true,
      opacity: 0.32
    });
    const cage = new THREE.Mesh(new THREE.IcosahedronGeometry(1.06, 1), wireMat);
    group.add(cage);

    const ringMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 2.1,
      roughness: 0.2,
      metalness: 0.4
    });

    const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.026, 16, 96), ringMat);
    ringA.rotation.x = Math.PI / 2.6;
    group.add(ringA);

    const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.018, 16, 96), ringMat);
    ringB.rotation.x = -Math.PI / 3;
    ringB.rotation.y = Math.PI / 4;
    group.add(ringB);

    const satGroup = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const sat = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), ringMat);
      sat.position.set(Math.cos(a) * 1.36, Math.sin(a) * 0.45, Math.sin(a) * 1.36);
      satGroup.add(sat);
    }
    group.add(satGroup);

    const baseY = position[1];

    group.userData.setAccentColor = (color) => {
      coreMat.emissive.set(color);
      wireMat.color.set(color);
      ringMat.color.set(color);
      ringMat.emissive.set(color);
    };

    group.userData.updateAtTime = (t) => {
      group.position.y = baseY + Math.sin(t * 2.2) * 0.14;
      core.rotation.y = t * 0.9;
      core.rotation.x = t * 0.45;
      cage.rotation.y = -t * 0.65;
      ringA.rotation.z = t * 1.3;
      ringB.rotation.z = -t * 1.05;
      satGroup.rotation.y = t * 1.6;
    };

    return group;
  }

  _createGlowDotTexture() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.65)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
}
