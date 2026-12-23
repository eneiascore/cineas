/**
 * Avatar 3D Estilizado V2.1 — Alta Fidelidade Estilizada (Low-Poly Moderno / Estúdio Pixar-Tech)
 * Referências diretas:
 * - `references/rosto-real.jpg` (rosto oval quase quadrado 100% convexo, maxilar estruturado sem bochechas
 *   estufadas, barba rala/cavanhaque curto suave no queixo e linha da mandíbula, lábios masculinos definidos,
 *   nariz esculpido com ponte e abas, sobrancelhas densas afiladas, óculos Wayfarer pretos sem reflexo branco
 *   lavando os olhos, e cabelo curto escuro com contorno de barbearia limpo nas têmporas e orelhas).
 * - `references/avatar-3d-ref.jpg` (proporção atlética ~1:5, camiseta verde-oliva facetada low-poly com ombros
 *   contínuos, braços anatômicos, mãos com dedos, calça chino cáqui sem Z-fighting e tênis court bicolores).
 * - Relógio metálico prateado na mão esquerda da tela (`side === -1`).
 *
 * Contrato CLI-First: exporta `createModel(THREE)` -> `{ group, controls }`
 * 100% determinístico (sem Clock/Date.now/Math.random).
 */

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / Math.max(0.0001, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function seededHash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

const POSES = {
  neutro: {
    torsoY: 1.04,
    torsoRotX: 0,
    torsoRotY: 0,
    headRotX: 0,
    headRotY: 0,
    headRotZ: 0,
    leftArmX: 0.03,
    leftArmZ: -0.13,
    leftForearmX: -0.16,
    rightArmX: 0.03,
    rightArmZ: 0.13,
    rightForearmX: -0.16,
    leftBrowY: 0.076,
    leftBrowZ: 0.03,
    rightBrowY: 0.076,
    rightBrowZ: -0.03,
    smile: 0.55
  },
  idle: {
    torsoY: 1.04,
    torsoRotX: 0,
    torsoRotY: 0,
    headRotX: 0,
    headRotY: 0,
    headRotZ: 0,
    leftArmX: 0.03,
    leftArmZ: -0.13,
    leftForearmX: -0.16,
    rightArmX: 0.03,
    rightArmZ: 0.13,
    rightForearmX: -0.16,
    leftBrowY: 0.076,
    leftBrowZ: 0.03,
    rightBrowY: 0.076,
    rightBrowZ: -0.03,
    smile: 0.55
  },
  apresentacao: {
    torsoY: 1.045,
    torsoRotX: -0.015,
    torsoRotY: 0.05,
    headRotX: -0.015,
    headRotY: -0.04,
    headRotZ: 0.025,
    leftArmX: -0.06,
    leftArmZ: -0.15,
    leftForearmX: -0.26,
    rightArmX: -0.36,
    rightArmZ: 0.2,
    rightForearmX: -0.5,
    leftBrowY: 0.08,
    leftBrowZ: 0.045,
    rightBrowY: 0.08,
    rightBrowZ: -0.045,
    smile: 0.68
  },
  curioso: {
    torsoY: 1.04,
    torsoRotX: 0.015,
    torsoRotY: -0.06,
    headRotX: -0.01,
    headRotY: 0.07,
    headRotZ: -0.045,
    leftArmX: -0.32,
    leftArmZ: -0.19,
    leftForearmX: -0.46,
    rightArmX: 0.02,
    rightArmZ: 0.13,
    rightForearmX: -0.2,
    leftBrowY: 0.086,
    leftBrowZ: 0.08,
    rightBrowY: 0.074,
    rightBrowZ: -0.015,
    smile: 0.52
  },
  tensao: {
    torsoY: 1.03,
    torsoRotX: 0.03,
    torsoRotY: -0.04,
    headRotX: 0.03,
    headRotY: 0.04,
    headRotZ: -0.03,
    leftArmX: -0.26,
    leftArmZ: -0.15,
    leftForearmX: -0.44,
    rightArmX: -0.26,
    rightArmZ: 0.15,
    rightForearmX: -0.44,
    leftBrowY: 0.07,
    leftBrowZ: -0.045,
    rightBrowY: 0.07,
    rightBrowZ: 0.045,
    smile: 0.35
  },
  revelacao: {
    torsoY: 1.05,
    torsoRotX: -0.02,
    torsoRotY: -0.08,
    headRotX: -0.03,
    headRotY: 0.08,
    headRotZ: 0.02,
    leftArmX: -0.1,
    leftArmZ: -0.15,
    leftForearmX: -0.24,
    rightArmX: -0.46,
    rightArmZ: 0.24,
    rightForearmX: -0.56,
    leftBrowY: 0.083,
    leftBrowZ: 0.06,
    rightBrowY: 0.083,
    rightBrowZ: -0.06,
    smile: 0.76
  },
  animado: {
    torsoY: 1.055,
    torsoRotX: -0.025,
    torsoRotY: 0.03,
    headRotX: -0.03,
    headRotY: -0.02,
    headRotZ: 0.025,
    leftArmX: -0.38,
    leftArmZ: -0.22,
    leftForearmX: -0.46,
    rightArmX: -0.38,
    rightArmZ: 0.22,
    rightForearmX: -0.46,
    leftBrowY: 0.084,
    leftBrowZ: 0.065,
    rightBrowY: 0.084,
    rightBrowZ: -0.065,
    smile: 0.85
  },
  celebracao: {
    torsoY: 1.055,
    torsoRotX: -0.025,
    torsoRotY: 0.03,
    headRotX: -0.03,
    headRotY: -0.02,
    headRotZ: 0.025,
    leftArmX: -0.42,
    leftArmZ: -0.24,
    leftForearmX: -0.48,
    rightArmX: -0.42,
    rightArmZ: 0.24,
    rightForearmX: -0.48,
    leftBrowY: 0.085,
    leftBrowZ: 0.07,
    rightBrowY: 0.085,
    rightBrowZ: -0.07,
    smile: 0.88
  }
};

/**
 * Superfície do crânio masculino "oval quase quadrado" (`rosto-real.jpg` + `avatar-3d-ref.jpg`).
 * Perfil 100% contínuo (C1), sem degraus nem "orelhas" no queixo:
 *  - Vertical: super-elipse (testa/têmporas largas e retas, queixo firme e achatado, sem bico de ovo).
 *  - Horizontal: seção levemente "quadrada" (expoente HEAD_E < 1) -> face frontal mais plana e maxilar definido.
 *  - Um único afunilamento monotônico do zigomático até o queixo (sem máscaras opostas = sem dentes/entalhes).
 * ATENÇÃO: smoothstep exige edge0 < edge1 (nunca passe bordas invertidas!).
 */
const HEAD_RX = 0.2;
const HEAD_RY = 0.242;
const HEAD_RY_LOW = 0.224; // metade inferior mais curta -> proporção facial mais compacta
const HEAD_RZ = 0.204;
const HEAD_E = 0.74; // < 1 -> seção horizontal mais quadrada (face plana, maxilar definido)

function evalHeadPoint(ux, uy, uz) {
  const y = uy * (uy >= 0 ? HEAD_RY : HEAD_RY_LOW);
  const horizLen = Math.hypot(ux, uz);
  if (horizLen < 1e-5) return [0, y, 0];

  const sx = ux / horizLen;
  const sz = uz / horizLen;

  const p = uy >= 0 ? 0.36 : 0.3; // metade inferior mais cheia -> maxilar marcado, queixo largo e firme
  const superR = Math.pow(Math.max(0, 1 - uy * uy), p);
  let effR = lerp(horizLen, superR, 0.65);

  // Afunilamento único: 0 acima das bochechas -> 12% no queixo
  const taper = 1 - (1 - smoothstep(-1.0, 0.35, uy)) * 0.075;
  effR *= taper;

  // Ângulo mandibular marcado: leve ressalto na altura do maxilar e fechamento mais firme rumo ao queixo
  const jawBell = Math.exp(-Math.pow((uy + 0.5) / 0.17, 2));
  const chinClose = 1 - smoothstep(-1.0, -0.62, uy);
  const jawShape = 1 + jawBell * 0.045 - chinClose * 0.05;
  effR *= jawShape;

  let x = Math.sign(sx) * Math.pow(Math.abs(sx), HEAD_E) * effR * HEAD_RX;
  let z = Math.sign(sz) * Math.pow(Math.abs(sz), HEAD_E) * effR * HEAD_RZ;

  if (sz > 0) {
    // Queixo masculino firme levemente projetado (centro apenas)
    const chinProj =
      smoothstep(-1.0, -0.7, uy) *
      (1 - smoothstep(-0.7, -0.45, uy)) *
      (1 - smoothstep(0.05, 0.13, Math.abs(x)));
    z += chinProj * 0.011;
  } else if (uy < -0.18) {
    const napeTuck = 1 - smoothstep(-0.95, -0.18, uy);
    z *= 1 - napeTuck * 0.18;
  }

  return [x, y, z];
}

/** Z da superfície frontal da cabeça em (x, y) locais — usado para colar feições sem flutuar/afundar. */
function headSurfaceZ(x, y) {
  const ax = Math.abs(x);
  const uy = clamp(y >= 0 ? y / HEAD_RY : y / HEAD_RY_LOW, -0.999, 0.999);
  const h = Math.sqrt(1 - uy * uy);
  let lo = 0;
  let hi = Math.PI / 2;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) * 0.5;
    const px = evalHeadPoint(Math.sin(mid) * h, uy, Math.cos(mid) * h)[0];
    if (px < ax) lo = mid;
    else hi = mid;
  }
  const az = (lo + hi) * 0.5;
  return evalHeadPoint(Math.sin(az) * h, uy, Math.cos(az) * h)[2];
}

function createOvalSquareHeadGeometry(THREE) {
  const geo = new THREE.SphereGeometry(1, 56, 44);
  // Alinha u = 0.5 da textura exatamente com +Z (frente do rosto)
  geo.rotateY(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const [x, y, z] = evalHeadPoint(ux, uy, uz);
    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Gera malha paramétrica de cabelo curto masculino low-poly seguindo exatamente a superfície do crânio!
 * - ZERO vértices dobrados nas bochechas!
 * - Linha frontal limpa e levemente quadrada nas têmporas (corte social/fade real de `rosto-real.jpg`),
 *   arco limpo contornando as orelhas e degradê curto na nuca.
 */
function createParametricShortHairGeometry(THREE) {
  // Facetas grandes e nítidas (low-poly escultural, como `avatar-3d-ref.jpg`)
  const radialSegs = 22;
  const ringSegs = 9;

  // Limite inferior `uy` (-1..+1) da linha do cabelo por ângulo azimutal (0 = frente, PI = nuca)
  function getHairlineUy(az) {
    const absAz = Math.abs(az);

    // Testa aberta, linha frontal levemente quadrada
    const frontUy = 0.56 - smoothstep(0.34, 0.64, absAz) * 0.03;
    // Têmpora: desce até a altura da armação
    const templeUy = 0.1;
    // Arco sobre a orelha
    const earArch = Math.exp(-Math.pow((absAz - 1.56) / 0.28, 2)) * 0.12;
    const sideUy = 0.09 + earArch;
    // Nuca
    const napeUy = -0.3;

    let uy = frontUy;
    uy = lerp(uy, templeUy, smoothstep(0.56, 0.88, absAz));
    uy = lerp(uy, sideUy, smoothstep(1.05, 1.32, absAz));
    uy = lerp(uy, napeUy, smoothstep(1.88, 2.45, absAz));
    return uy;
  }

  const positions = [];
  const indices = [];

  for (let r = 0; r <= ringSegs; r++) {
    const v = r / ringSegs;
    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const az = (u - 0.5) * Math.PI * 2;

      const edgeUy = clamp(getHairlineUy(az), -0.85, 0.88);
      const edgeTheta = Math.acos(edgeUy);
      const theta = v * edgeTheta;

      const sinT = Math.sin(theta);
      const ux = sinT * Math.sin(az);
      const uy = Math.cos(theta);
      const uz = sinT * Math.cos(az);

      const [hx, hy, hz] = evalHeadPoint(ux, uy, uz);

      const edgeTaper = 1 - Math.pow(v, 3.0);
      const facet = (Math.sin(az * 9 + v * 11) * 0.0045 + Math.cos(az * 13 - v * 8) * 0.0035) * edgeTaper;
      // Volume lateral/superior mantendo largura aprovada, mas topo mais baixo e rente ao crânio
      const sideBulge = smoothstep(0.35, 0.95, Math.abs(Math.sin(az))) * Math.sqrt(1 - v) * 0.035;
      const thickness = 1.016 + 0.082 * edgeTaper + sideBulge + facet;

      // Altura do topo reduzida (largura aprovada permanece igual; 1.098 * 0.925 > 1 -> sem atravessar o crânio)
      const topBoost = 1 - smoothstep(0.35, 0.95, uy) * 0.075;

      positions.push(hx * thickness, hy * thickness * topBoost + 0.002 * edgeTaper, hz * thickness);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < ringSegs; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = a + stride;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c);
      indices.push(c, b, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Textura PBR facial 1024x1024 calibrada para `rosto-real.jpg` + `avatar-3d-ref.jpg`:
 * - Pele pardo-dourada rica (mais profunda para não estourar sob luz frontal)
 * - Barba rala / cavanhaque curto integrado suavemente ao queixo e mandíbula (sem mancha dura!)
 */
function createFaceSkinTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');

  // Tom pardo-dourado quente levemente mais escuro e equilibrado sob ACESFilmic
  ctx.fillStyle = '#774223';
  ctx.fillRect(0, 0, 1024, 1024);

  const cx = 512;

  // Luz natural suave na testa e centro do rosto
  const centerGlow = ctx.createRadialGradient(cx, 390, 20, cx, 420, 220);
  centerGlow.addColorStop(0, 'rgba(176, 114, 74, 0.10)');
  centerGlow.addColorStop(1, 'rgba(143, 89, 59, 0)');
  ctx.fillStyle = centerGlow;
  ctx.fillRect(0, 0, 1024, 1024);

  // Sombra suave sob a linha do cabelo
  const hairAO = ctx.createLinearGradient(0, 175, 0, 275);
  hairAO.addColorStop(0, 'rgba(42, 24, 15, 0.32)');
  hairAO.addColorStop(1, 'rgba(42, 24, 15, 0)');
  ctx.fillStyle = hairAO;
  ctx.fillRect(cx - 250, 175, 500, 100);

  // Profundidade natural das órbitas oculares + leve calor nas maçãs
  for (const side of [-1, 1]) {
    const orbit = ctx.createRadialGradient(cx + side * 44, 470, 10, cx + side * 44, 474, 50);
    orbit.addColorStop(0, 'rgba(64, 35, 22, 0.32)');
    orbit.addColorStop(1, 'rgba(64, 35, 22, 0)');
    ctx.fillStyle = orbit;
    ctx.fillRect(0, 0, 1024, 1024);

    const cheek = ctx.createRadialGradient(cx + side * 62, 548, 10, cx + side * 62, 552, 60);
    cheek.addColorStop(0, 'rgba(176, 94, 66, 0.16)');
    cheek.addColorStop(1, 'rgba(143, 89, 59, 0)');
    ctx.fillStyle = cheek;
    ctx.fillRect(0, 0, 1024, 1024);
  }

  // Sombra muito sutil de bigode ralo
  const mustache = ctx.createRadialGradient(cx, 608, 6, cx, 610, 62);
  mustache.addColorStop(0, 'rgba(44, 30, 22, 0.16)');
  mustache.addColorStop(1, 'rgba(44, 30, 22, 0)');
  ctx.fillStyle = mustache;
  ctx.beginPath();
  ctx.ellipse(cx, 608, 62, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sulco mentolabial (abaixo do lábio inferior)
  const chinSulcus = ctx.createRadialGradient(cx, 676, 4, cx, 676, 38);
  chinSulcus.addColorStop(0, 'rgba(58, 32, 20, 0.28)');
  chinSulcus.addColorStop(1, 'rgba(58, 32, 20, 0)');
  ctx.fillStyle = chinSulcus;
  ctx.fillRect(cx - 52, 650, 104, 48);

  // Barba rala / cavanhaque curto suave e elegante no queixo e linha inferior da mandíbula
  const chinBeard = ctx.createRadialGradient(cx, 762, 16, cx, 748, 155);
  chinBeard.addColorStop(0, 'rgba(34, 24, 18, 0.28)');
  chinBeard.addColorStop(0.55, 'rgba(40, 28, 22, 0.16)');
  chinBeard.addColorStop(1, 'rgba(40, 28, 22, 0)');
  ctx.fillStyle = chinBeard;
  ctx.fillRect(0, 620, 1024, 290);

  // Micro-pontilhado orgânico discreto apenas na ponta/base do queixo
  ctx.fillStyle = 'rgba(28, 19, 14, 0.17)';
  for (let i = 0; i < 620; i++) {
    const a = seededHash(i * 3.17) * Math.PI * 2;
    const r = Math.sqrt(seededHash(i * 7.31));
    const px = cx + Math.cos(a) * r * 126;
    const py = 758 + Math.sin(a) * r * 56;
    const distFromMouth = Math.hypot((px - cx) * 0.85, py - 644);
    if (py > 702 && py < 830 && distFromMouth > 62) {
      ctx.fillRect(px, py, 1.6, 2.2);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createIrisTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  const g = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  g.addColorStop(0, '#050303');
  g.addColorStop(0.36, '#080504');
  g.addColorStop(0.43, '#4c2c19');
  g.addColorStop(0.75, '#2b160c');
  g.addColorStop(0.92, '#120804');
  g.addColorStop(1, '#090403');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(136, 84, 48, 0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 40; i++) {
    const ang = (i / 40) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(ang) * 48, 128 + Math.sin(ang) * 48);
    ctx.lineTo(128 + Math.cos(ang) * 108, 128 + Math.sin(ang) * 108);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWayfarerRimShape(THREE, w, h, r, topFlare = 0.007) {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const bw = hw - topFlare;

  s.moveTo(-bw + r, -hh);
  s.lineTo(bw - r, -hh);
  s.quadraticCurveTo(bw, -hh, bw + topFlare * 0.35, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-bw - topFlare * 0.35, -hh + r);
  s.quadraticCurveTo(-bw, -hh, -bw + r, -hh);
  return s;
}

export function createModel(THREE) {
  const group = new THREE.Group();
  group.name = 'cli-model:avatar-protagonista-v2';

  const breathNode = new THREE.Group();
  breathNode.name = 'avatar-breath-node';
  group.add(breathNode);

  // --- 1. Materiais PBR Calibrados ---
  const faceSkinTex = createFaceSkinTexture(THREE);
  const irisTex = createIrisTexture(THREE);

  const headSkinMat = new THREE.MeshStandardMaterial({
    map: faceSkinTex,
    roughness: 0.66,
    metalness: 0.01,
    envMapIntensity: 0.36
  });

  const skinSmoothMat = new THREE.MeshStandardMaterial({
    color: '#754022',
    roughness: 0.66,
    metalness: 0.01,
    envMapIntensity: 0.36
  });

  const armSkinMat = new THREE.MeshStandardMaterial({
    color: '#764123',
    roughness: 0.65,
    metalness: 0.01,
    envMapIntensity: 0.38,
    flatShading: true
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: '#16110f',
    roughness: 0.94,
    metalness: 0.01,
    envMapIntensity: 0.15,
    flatShading: true,
    side: THREE.DoubleSide
  });

  const browMat = new THREE.MeshStandardMaterial({
    color: '#131010',
    roughness: 0.9,
    metalness: 0.01,
    envMapIntensity: 0.18
  });

  const shirtMat = new THREE.MeshStandardMaterial({
    color: '#485538',
    roughness: 0.86,
    metalness: 0.02,
    envMapIntensity: 0.34,
    flatShading: true
  });

  const shirtCollarMat = new THREE.MeshStandardMaterial({
    color: '#3d492f',
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.3,
    flatShading: true
  });

  const pantsMat = new THREE.MeshStandardMaterial({
    color: '#a88d68',
    roughness: 0.88,
    metalness: 0.01,
    envMapIntensity: 0.34,
    flatShading: true
  });

  const shoeUpperMat = new THREE.MeshStandardMaterial({
    color: '#555a4e',
    roughness: 0.76,
    metalness: 0.03,
    envMapIntensity: 0.36,
    flatShading: true
  });

  const shoeWhiteMat = new THREE.MeshStandardMaterial({
    color: '#e5e7eb',
    roughness: 0.62,
    metalness: 0.02,
    envMapIntensity: 0.38,
    flatShading: true
  });

  const glassesFrameMat = new THREE.MeshStandardMaterial({
    color: '#07080a',
    roughness: 0.74,
    metalness: 0.04,
    envMapIntensity: 0.08
  });

  // Lente anti-reflexo cristalina (MeshBasicMaterial com opacidade 0.05 -> NUNCA lava os olhos de branco!)
  const glassesLensMat = new THREE.MeshBasicMaterial({
    color: '#bae6fd',
    transparent: true,
    opacity: 0.055,
    depthWrite: false
  });

  const watchMetalMat = new THREE.MeshStandardMaterial({
    color: '#d4dce6',
    metalness: 0.9,
    roughness: 0.22,
    flatShading: true
  });

  const watchDialMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    metalness: 0.45,
    roughness: 0.24
  });

  const scleraMat = new THREE.MeshStandardMaterial({
    color: '#f3f0ea',
    roughness: 0.24,
    envMapIntensity: 0.35
  });

  // MeshBasicMaterial na íris garante castanho-escuro profundo 100% nítido sob qualquer luz frontal (sem estourar branco!)
  const irisMat = new THREE.MeshBasicMaterial({
    map: irisTex
  });

  const catchlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  const upperLipMat = new THREE.MeshStandardMaterial({
    color: '#6b3e31',
    roughness: 0.66,
    envMapIntensity: 0.26
  });

  const lowerLipMat = new THREE.MeshStandardMaterial({
    color: '#7f4b3c',
    roughness: 0.6,
    envMapIntensity: 0.28
  });

  const mouthInnerMat = new THREE.MeshStandardMaterial({
    color: '#2b1014',
    roughness: 0.9
  });

  const teethMat = new THREE.MeshStandardMaterial({
    color: '#f3f0ea',
    roughness: 0.26
  });

  const accentRingMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#38bdf8',
    emissiveIntensity: 1.35,
    roughness: 0.28,
    metalness: 0.35
  });

  // --- 2. Base Minimalista de Estúdio ---
  const baseDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.58, 0.045, 36),
    new THREE.MeshStandardMaterial({ color: '#0f1520', roughness: 0.42, metalness: 0.55 })
  );
  baseDisc.position.y = 0.022;
  baseDisc.receiveShadow = true;
  group.add(baseDisc);

  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.012, 12, 64), accentRingMat);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = 0.045;
  group.add(baseRing);

  // --- 3. Pernas Chino Cáqui Low-Poly + Tênis Court Bicolores ---
  const lowerBody = new THREE.Group();
  group.add(lowerBody);

  // Raio superior 0.202 (menor que a barra da camiseta 0.228 -> ZERO Z-fighting na cintura!)
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.22, 12), pantsMat);
  pelvis.scale.set(1.04, 1.0, 0.65);
  pelvis.position.y = 0.85;
  pelvis.castShadow = true;
  lowerBody.add(pelvis);


  for (const side of [-1, 1]) {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.104, 0.8, 0);
    legGroup.rotation.z = side * -0.022;
    lowerBody.add(legGroup);

    const legProfile = [
      new THREE.Vector2(0.072, -0.65),
      new THREE.Vector2(0.078, -0.51),
      new THREE.Vector2(0.088, -0.33),
      new THREE.Vector2(0.102, -0.14),
      new THREE.Vector2(0.108, 0.03),
      new THREE.Vector2(0.106, 0.17)
    ];
    const legGeo = new THREE.LatheGeometry(legProfile, 9);
    legGeo.scale(1.0, 1.0, 1.18);
    legGeo.computeVertexNormals();
    const legMesh = new THREE.Mesh(legGeo, pantsMat);
    legMesh.castShadow = true;
    legGroup.add(legMesh);

    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.685, 0.048);
    shoeGroup.rotation.y = side * 0.12;
    legGroup.add(shoeGroup);

    const shoeMain = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.084, 0.24), shoeUpperMat);
    shoeMain.position.set(0, 0.01, -0.01);
    shoeMain.castShadow = true;
    shoeGroup.add(shoeMain);

    const shoeToeBox = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.064, 10), shoeWhiteMat);
    shoeToeBox.scale.set(1.02, 1.0, 1.18);
    shoeToeBox.position.set(0, -0.002, 0.085);
    shoeGroup.add(shoeToeBox);

    for (let l = 0; l < 3; l++) {
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.01, 0.014), shoeWhiteMat);
      lace.position.set(0, 0.048 - l * 0.008, 0.025 + l * 0.026);
      lace.rotation.x = 0.35;
      shoeGroup.add(lace);
    }

    const midsole = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.028, 0.268), shoeWhiteMat);
    midsole.position.set(0, -0.042, 0.008);
    shoeGroup.add(midsole);
  }

  // --- 4. Tronco Atlético em V com Ombros Contínuos (ZERO "ombreiras de bola") ---
  const torso = new THREE.Group();
  torso.position.y = POSES.neutro.torsoY;
  breathNode.add(torso);

  const torsoProfile = [
    new THREE.Vector2(0.001, -0.125),
    new THREE.Vector2(0.228, -0.12),
    new THREE.Vector2(0.222, 0.01),
    new THREE.Vector2(0.242, 0.17),
    new THREE.Vector2(0.282, 0.33),
    new THREE.Vector2(0.296, 0.435),
    new THREE.Vector2(0.245, 0.495),
    new THREE.Vector2(0.112, 0.532),
    new THREE.Vector2(0.001, 0.532)
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 14);
  torsoGeo.scale(1.06, 1.0, 0.67);
  torsoGeo.computeVertexNormals();
  const chestMesh = new THREE.Mesh(torsoGeo, shirtMat);
  chestMesh.castShadow = true;
  chestMesh.receiveShadow = true;
  torso.add(chestMesh);

  // Barra da camiseta cobrindo folgadamente o topo da calça (ZERO Z-fighting!)
  const hemBand = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.232, 0.036, 14), shirtCollarMat);
  hemBand.scale.set(1.06, 1.0, 0.68);
  hemBand.position.y = -0.11;
  torso.add(hemBand);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.019, 8, 18), shirtCollarMat);
  collar.scale.set(1.02, 0.86, 1.0);
  collar.rotation.x = Math.PI / 2 + 0.08;
  collar.position.set(0, 0.528, 0.008);
  torso.add(collar);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.098, 0.185, 16), skinSmoothMat);
  neck.position.set(0, 0.605, -0.004);
  neck.castShadow = true;
  torso.add(neck);

  // --- 5. Cabeça Oval-Quadrada Convexa + Rosto Esculpido (Escala carismática ~1:4.6 igual ao `avatar-3d-ref.jpg`!) ---
  const head = new THREE.Group();
  head.position.set(0, 0.85, 0.012);
  head.scale.setScalar(1.06);
  torso.add(head);

  const headMesh = new THREE.Mesh(createOvalSquareHeadGeometry(THREE), headSkinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  head.add(headMesh);

  // Orelhas anatômicas bem encaixadas nos planos laterais enxutos
  for (const side of [-1, 1]) {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 0.203, -0.004, -0.012);
    earGroup.rotation.y = side * -0.16;
    earGroup.rotation.z = side * -0.04;
    head.add(earGroup);

    const earOuter = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), skinSmoothMat);
    earOuter.scale.set(0.4, 1.15, 0.72);
    earOuter.castShadow = true;
    earGroup.add(earOuter);

    const earInner = new THREE.Mesh(
      new THREE.SphereGeometry(0.025, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#5e351f', roughness: 0.74, envMapIntensity: 0.25 })
    );
    earInner.scale.set(0.34, 1.04, 0.64);
    earInner.position.set(side * 0.008, 0, 0.004);
    earGroup.add(earInner);
  }

  // Nariz Masculino Esculpido (ponte + ponta + abas nasais)
  const noseGroup = new THREE.Group();
  noseGroup.position.set(0, -0.014, headSurfaceZ(0, -0.014) - 0.004);
  head.add(noseGroup);

  const noseBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.022, 0.072, 12), skinSmoothMat);
  noseBridge.scale.set(1.0, 1.0, 0.85);
  noseBridge.position.set(0, 0.018, 0.004);
  noseBridge.rotation.x = -0.24;
  noseGroup.add(noseBridge);

  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 14), skinSmoothMat);
  noseTip.scale.set(1.16, 0.82, 0.96);
  noseTip.position.set(0, -0.018, 0.02);
  noseGroup.add(noseTip);

  for (const side of [-1, 1]) {
    const nostrilWing = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 12, 10), skinSmoothMat);
    nostrilWing.scale.set(1.05, 0.76, 0.88);
    nostrilWing.position.set(side * 0.021, -0.023, 0.009);
    noseGroup.add(nostrilWing);
  }

  // Cabelo curto paramétrico low-poly (abraça perfeitamente o crânio, ZERO triângulos nas bochechas!)
  const hairMesh = new THREE.Mesh(createParametricShortHairGeometry(THREE), hairMat);
  hairMesh.castShadow = true;
  head.add(hairMesh);

  // Sobrancelhas densas e afiladas
  // Pontos da sobrancelha colados na superfície real da testa (sem flutuar nas laterais)
  function browPoint(side, ax, dy) {
    return new THREE.Vector3(side * ax, dy, headSurfaceZ(ax, 0.076 + dy) + 0.003);
  }

  function createSculptedEyebrow(side) {
    const curve = new THREE.CatmullRomCurve3([
      browPoint(side, 0.026, -0.002),
      browPoint(side, 0.062, 0.006),
      browPoint(side, 0.098, 0.004),
      browPoint(side, 0.126, -0.006)
    ]);
    const browGeo = new THREE.TubeGeometry(curve, 14, 0.0105, 8, false);
    const bPos = browGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const bx = Math.abs(bPos.getX(i));
      const taper = 1 - smoothstep(0.085, 0.128, bx) * 0.52;
      bPos.setY(i, bPos.getY(i) * taper);
    }
    browGeo.computeVertexNormals();
    return new THREE.Mesh(browGeo, browMat);
  }

  const leftBrow = createSculptedEyebrow(-1);
  leftBrow.position.set(0, POSES.neutro.leftBrowY, 0);
  leftBrow.rotation.z = POSES.neutro.leftBrowZ;
  head.add(leftBrow);

  const rightBrow = createSculptedEyebrow(1);
  rightBrow.position.set(0, POSES.neutro.rightBrowY, 0);
  rightBrow.rotation.z = POSES.neutro.rightBrowZ;
  head.add(rightBrow);

  // Olhos castanho-escuros expressivos e nítidos
  function createNaturalEye(side) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.074, 0.028, headSurfaceZ(0.074, 0.028) - 0.013);
    eyeGroup.rotation.y = side * 0.1;

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 16), scleraMat);
    sclera.scale.set(1.22, 0.78, 0.56);
    eyeGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.0188, 24), irisMat);
    iris.position.set(0, 0.001, 0.0182);
    eyeGroup.add(iris);

    const hlMain = new THREE.Mesh(new THREE.CircleGeometry(0.0042, 12), catchlightMat);
    hlMain.position.set(-0.0055, 0.0055, 0.0192);
    eyeGroup.add(hlMain);

    const hlSub = new THREE.Mesh(new THREE.CircleGeometry(0.002, 10), catchlightMat);
    hlSub.position.set(0.005, -0.0045, 0.0192);
    eyeGroup.add(hlSub);

    const upperLid = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      skinSmoothMat
    );
    upperLid.scale.set(1.24, 0.82, 0.64);
    upperLid.position.set(0, 0.004, 0.002);
    upperLid.rotation.x = -0.24;
    eyeGroup.add(upperLid);

    const lashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.036, -0.002, 0.014),
      new THREE.Vector3(-0.016, 0.013, 0.019),
      new THREE.Vector3(0.016, 0.013, 0.019),
      new THREE.Vector3(0.036, -0.002, 0.014)
    ]);
    const lashLine = new THREE.Mesh(
      new THREE.TubeGeometry(lashCurve, 12, 0.0024, 6, false),
      browMat
    );
    eyeGroup.add(lashLine);

    return { eyeGroup, upperLid, lashLine };
  }

  const leftEye = createNaturalEye(-1);
  const rightEye = createNaturalEye(1);
  head.add(leftEye.eyeGroup, rightEye.eyeGroup);

  // Óculos Wayfarer Pretos: lentes envolvem levemente o rosto e as hastes seguem a superfície até a orelha
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(0, 0.024, 0);
  head.add(glassesGroup);

  const rimW = 0.134;
  const rimH = 0.09;
  const rimX = 0.075;
  const rimYaw = 0.15;
  const rimOuter = createWayfarerRimShape(THREE, rimW, rimH, 0.02, 0.007);
  const rimHole = createWayfarerRimShape(THREE, rimW - 0.018, rimH - 0.018, 0.015, 0.006);
  rimOuter.holes.push(rimHole);

  const rimGeo = new THREE.ExtrudeGeometry(rimOuter, {
    depth: 0.009,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.0015,
    bevelSegments: 2
  });
  rimGeo.center();
  const lensGeo = new THREE.ShapeGeometry(
    createWayfarerRimShape(THREE, rimW - 0.017, rimH - 0.017, 0.015, 0.006)
  );

  const rimZ = headSurfaceZ(rimX, 0.024) + 0.013;

  for (const side of [-1, 1]) {
    const rimPivot = new THREE.Group();
    rimPivot.position.set(side * rimX, 0, rimZ);
    rimPivot.rotation.y = side * rimYaw;
    glassesGroup.add(rimPivot);

    const rimMesh = new THREE.Mesh(rimGeo, glassesFrameMat);
    rimPivot.add(rimMesh);

    const lensMesh = new THREE.Mesh(lensGeo, glassesLensMat);
    lensMesh.position.z = 0.001;
    rimPivot.add(lensMesh);

    // Haste: do canto externo da armação, rente ao crânio, até o topo da orelha
    const lugX = rimX + rimW / 2 - 0.004;
    const yStart = 0.024 + 0.03;
    const yEnd = 0.036;
    const xs = [lugX, 0.158, 0.175, 0.187, 0.195, 0.199];
    const pts = xs.map((ax, i) => {
      const t = i / (xs.length - 1);
      const y = lerp(yStart, yEnd, t);
      return new THREE.Vector3(side * ax, y, headSurfaceZ(ax, y) + 0.004);
    });
    pts.push(new THREE.Vector3(side * 0.205, yEnd, -0.026));
    const armGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0055, 6, false);
    const arm = new THREE.Mesh(armGeo, glassesFrameMat);
    head.add(arm);
  }

  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.016, 0.018, 0.0),
    new THREE.Vector3(0, 0.024, 0.003),
    new THREE.Vector3(0.016, 0.018, 0.0)
  ]);
  const bridgeMesh = new THREE.Mesh(
    new THREE.TubeGeometry(bridgeCurve, 10, 0.0055, 8, false),
    glassesFrameMat
  );
  bridgeMesh.position.z = rimZ + 0.0115;
  glassesGroup.add(bridgeMesh);


  // --- Boca Natural Esculpida (Lábios Masculinos Definidos + Sorriso Leve + Lip-Sync) ---
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.094, headSurfaceZ(0, -0.094) + 0.0005);
  head.add(mouthGroup);

  const closedMouthGroup = new THREE.Group();
  mouthGroup.add(closedMouthGroup);

  const closedUpperLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.054, 0.004, -0.01),
    new THREE.Vector3(-0.022, 0.0042, 0.0035),
    new THREE.Vector3(0, 0.0028, 0.0055),
    new THREE.Vector3(0.022, 0.0042, 0.0035),
    new THREE.Vector3(0.054, 0.004, -0.01)
  ]);
  const closedUpperLip = new THREE.Mesh(
    new THREE.TubeGeometry(closedUpperLipCurve, 18, 0.0045, 8, false),
    upperLipMat
  );
  closedUpperLip.scale.set(1, 0.82, 0.88);
  closedMouthGroup.add(closedUpperLip);

  const closedLowerLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.05, 0.0025, -0.009),
    new THREE.Vector3(-0.023, -0.0052, 0.0045),
    new THREE.Vector3(0, -0.007, 0.0065),
    new THREE.Vector3(0.023, -0.0052, 0.0045),
    new THREE.Vector3(0.05, 0.0025, -0.009)
  ]);
  const closedLowerLip = new THREE.Mesh(
    new THREE.TubeGeometry(closedLowerLipCurve, 18, 0.0058, 8, false),
    lowerLipMat
  );
  closedLowerLip.scale.set(1, 0.92, 0.92);
  closedMouthGroup.add(closedLowerLip);

  const smilePartLineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.057, 0.0025, -0.009),
    new THREE.Vector3(-0.026, -0.001, 0.006),
    new THREE.Vector3(0, -0.002, 0.008),
    new THREE.Vector3(0.026, -0.001, 0.006),
    new THREE.Vector3(0.057, 0.0025, -0.009)
  ]);
  const smilePartLine = new THREE.Mesh(
    new THREE.TubeGeometry(smilePartLineCurve, 16, 0.0018, 6, false),
    mouthInnerMat
  );
  closedMouthGroup.add(smilePartLine);

  const openMouthGroup = new THREE.Group();
  openMouthGroup.visible = false;
  mouthGroup.add(openMouthGroup);

  const cavity = new THREE.Mesh(new THREE.SphereGeometry(0.036, 18, 14), mouthInnerMat);
  cavity.scale.set(1.42, 0.68, 0.34);
  cavity.position.set(0, -0.004, -0.004);
  openMouthGroup.add(cavity);

  const upperTeeth = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.011, 0.008), teethMat);
  upperTeeth.position.set(0, 0.005, -0.001);
  openMouthGroup.add(upperTeeth);

  const openUpperLip = new THREE.Mesh(
    new THREE.TubeGeometry(closedUpperLipCurve, 18, 0.005, 8, false),
    upperLipMat
  );
  openUpperLip.position.set(0, 0.011, 0.002);
  openMouthGroup.add(openUpperLip);

  const openLowerLip = new THREE.Mesh(
    new THREE.TubeGeometry(closedLowerLipCurve, 18, 0.0064, 8, false),
    lowerLipMat
  );
  openLowerLip.position.set(0, -0.016, 0.001);
  openMouthGroup.add(openLowerLip);

  // --- 6. Braços Atléticos Integrados ao Deltoide + Pulso Contínuo + Relógio na Esquerda (`side === -1`) ---
  function createAthleticArm(side) {
    // Encaixado mais para dentro (0.242) para fluir organicamente da inclinação do ombro da camiseta!
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.242, 0.422, 0);
    torso.add(shoulder);

    const sleeveProfile = [
      new THREE.Vector2(0.075, -0.205),
      new THREE.Vector2(0.081, -0.095),
      new THREE.Vector2(0.085, 0.0),
      new THREE.Vector2(0.068, 0.042),
      new THREE.Vector2(0.028, 0.055),
      new THREE.Vector2(0.001, 0.055)
    ];
    const sleeveGeo = new THREE.LatheGeometry(sleeveProfile, 11);
    sleeveGeo.scale(0.95, 1.0, 0.92);
    sleeveGeo.computeVertexNormals();
    const sleeve = new THREE.Mesh(sleeveGeo, shirtMat);
    sleeve.position.set(side * 0.032, -0.005, 0);
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    const bicepProfile = [
      new THREE.Vector2(0.052, -0.185),
      new THREE.Vector2(0.064, -0.08),
      new THREE.Vector2(0.066, 0.02)
    ];
    const bicepGeo = new THREE.LatheGeometry(bicepProfile, 9);
    bicepGeo.computeVertexNormals();
    const upperArm = new THREE.Mesh(bicepGeo, armSkinMat);
    upperArm.position.set(side * 0.032, -0.19, 0);
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const forearm = new THREE.Group();
    forearm.position.set(side * 0.032, -0.36, 0);
    shoulder.add(forearm);

    const forearmProfile = [
      new THREE.Vector2(0.039, -0.285),
      new THREE.Vector2(0.052, -0.14),
      new THREE.Vector2(0.058, -0.04),
      new THREE.Vector2(0.053, 0.015)
    ];
    const forearmGeo = new THREE.LatheGeometry(forearmProfile, 9);
    forearmGeo.computeVertexNormals();
    const lowerArm = new THREE.Mesh(forearmGeo, armSkinMat);
    lowerArm.castShadow = true;
    forearm.add(lowerArm);

    // Junta esférica sutil no pulso para ZERO fresta em qualquer rotação da mão!
    const wristJoint = new THREE.Mesh(new THREE.IcosahedronGeometry(0.037, 1), armSkinMat);
    wristJoint.position.y = -0.282;
    forearm.add(wristJoint);

    // Relógio metálico prateado na mão esquerda (`side === -1`)
    if (side === -1) {
      const watchGroup = new THREE.Group();
      watchGroup.position.y = -0.242;
      forearm.add(watchGroup);

      const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.032, 14), watchMetalMat);
      watchGroup.add(strap);

      const lugs = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.046, 0.038), watchMetalMat);
      lugs.position.set(-0.04, 0, 0.012);
      watchGroup.add(lugs);

      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.014, 16), watchMetalMat);
      bezel.rotation.z = Math.PI / 2;
      bezel.position.set(-0.045, 0, 0.012);
      watchGroup.add(bezel);

      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.016, 16), watchDialMat);
      dial.rotation.z = Math.PI / 2;
      dial.position.set(-0.047, 0, 0.012);
      watchGroup.add(dial);
    }

    const hand = new THREE.Group();
    hand.position.y = -0.282;
    hand.rotation.y = side * -1.15;
    forearm.add(hand);

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.078, 0.034), armSkinMat);
    palm.position.y = -0.034;
    palm.castShadow = true;
    hand.add(palm);

    const fingerWidths = [0.014, 0.015, 0.014, 0.012];
    const fingerLengths = [0.054, 0.06, 0.056, 0.045];
    const fingerX = [-0.024, -0.008, 0.008, 0.023];
    for (let f = 0; f < 4; f++) {
      const fMesh = new THREE.Mesh(
        new THREE.BoxGeometry(fingerWidths[f], fingerLengths[f], 0.016),
        armSkinMat
      );
      fMesh.position.set(fingerX[f], -0.07 - fingerLengths[f] * 0.42, 0.006);
      fMesh.rotation.x = 0.28 + f * 0.04;
      hand.add(fMesh);
    }

    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.048, 0.018), armSkinMat);
    thumb.position.set(-0.036, -0.036, 0.018);
    thumb.rotation.z = 0.38;
    thumb.rotation.x = 0.22;
    hand.add(thumb);

    return { shoulder, forearm, hand };
  }

  const leftArm = createAthleticArm(-1);
  const rightArm = createAthleticArm(1);

  leftArm.shoulder.rotation.set(POSES.neutro.leftArmX, 0, POSES.neutro.leftArmZ);
  leftArm.forearm.rotation.x = POSES.neutro.leftForearmX;
  rightArm.shoulder.rotation.set(POSES.neutro.rightArmX, 0, POSES.neutro.rightArmZ);
  rightArm.forearm.rotation.x = POSES.neutro.rightForearmX;

  let currentMouth = 0;
  let currentSmile = POSES.neutro.smile;

  function applyPoseImmediate(p) {
    torso.position.y = p.torsoY;
    torso.rotation.set(p.torsoRotX, p.torsoRotY, 0);
    head.rotation.set(p.headRotX, p.headRotY, p.headRotZ);
    leftArm.shoulder.rotation.set(p.leftArmX, 0, p.leftArmZ);
    leftArm.forearm.rotation.x = p.leftForearmX;
    rightArm.shoulder.rotation.set(p.rightArmX, 0, p.rightArmZ);
    rightArm.forearm.rotation.x = p.rightForearmX;
    leftBrow.position.y = p.leftBrowY;
    leftBrow.rotation.z = p.leftBrowZ;
    rightBrow.position.y = p.rightBrowY;
    rightBrow.rotation.z = p.rightBrowZ;
    currentSmile = p.smile;
  }

  // --- 7. Controles Determinísticos Integrados à Timeline GSAP ---
  const controls = {
    setPose(poseName, tl = null, inicio = 0) {
      const p = POSES[poseName] || POSES.neutro;
      if (!tl) {
        applyPoseImmediate(p);
        return;
      }

      const dur = 0.55;
      const ease = 'power2.inOut';
      tl.to(torso.position, { y: p.torsoY, duration: dur, ease }, inicio);
      tl.to(torso.rotation, { x: p.torsoRotX, y: p.torsoRotY, duration: dur, ease }, inicio);
      tl.to(head.rotation, { x: p.headRotX, y: p.headRotY, z: p.headRotZ, duration: dur, ease }, inicio);
      tl.to(leftArm.shoulder.rotation, { x: p.leftArmX, z: p.leftArmZ, duration: dur, ease }, inicio);
      tl.to(leftArm.forearm.rotation, { x: p.leftForearmX, duration: dur, ease }, inicio);
      tl.to(rightArm.shoulder.rotation, { x: p.rightArmX, z: p.rightArmZ, duration: dur, ease }, inicio);
      tl.to(rightArm.forearm.rotation, { x: p.rightForearmX, duration: dur, ease }, inicio);
      tl.to(leftBrow.position, { y: p.leftBrowY, duration: 0.35, ease }, inicio);
      tl.to(leftBrow.rotation, { z: p.leftBrowZ, duration: 0.35, ease }, inicio);
      tl.to(rightBrow.position, { y: p.rightBrowY, duration: 0.35, ease }, inicio);
      tl.to(rightBrow.rotation, { z: p.rightBrowZ, duration: 0.35, ease }, inicio);
    },

    setMouthOpen(valor = 0) {
      currentMouth = clamp(Number(valor) || 0, 0, 1);
      if (currentMouth < 0.07) {
        closedMouthGroup.visible = true;
        openMouthGroup.visible = false;
        const s = 0.96 + currentSmile * 0.08;
        closedMouthGroup.scale.set(s, 1, 1);
      } else {
        closedMouthGroup.visible = false;
        openMouthGroup.visible = true;
        const openY = 0.42 + currentMouth * 0.88;
        const openX = 0.92 + currentMouth * 0.14;
        openMouthGroup.scale.set(openX, openY, 1);
      }
    },

    setAccentColor(color) {
      accentRingMat.color.set(color);
      accentRingMat.emissive.set(color);
    },

    updateAtTime(time) {
      const breath = Math.sin(time * 2.3);
      breathNode.position.y = breath * 0.009;
      breathNode.rotation.y = Math.sin(time * 0.8) * 0.024;
      // (sem inclinação em X: o pivot na origem deslocava a camiseta em relação à calça ao falar)

      const c1 = time % 3.6;
      const c2 = (time + 1.7) % 8.3;
      const isBlink = (c1 > 3.44 && c1 < 3.57) || (c2 > 8.12 && c2 < 8.24);
      const lidRotX = isBlink ? 0.88 : -0.24;
      leftEye.upperLid.rotation.x = lidRotX;
      rightEye.upperLid.rotation.x = lidRotX;
      leftEye.lashLine.position.y = isBlink ? -0.013 : 0;
      rightEye.lashLine.position.y = isBlink ? -0.013 : 0;
    }
  };

  return { group, controls };
}
