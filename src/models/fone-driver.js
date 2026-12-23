/**
 * Biblioteca de Modelos Cineas — Fone Studio Over-Ear + Driver Dinâmico (`fone-driver`)
 *
 * Peças nomeadas preservadas para animação e highlight:
 * - `ima-fixo`: anel magnético + placa traseira + núcleo polar central
 * - `bobina-cobre`: carretel + espiras de cobre + fios de corrente elétrica
 * - `membrana`: cone/diafragma translúcido + suspensão periférica
 *
 * Suporta estado montado (`exploded: false`) e vista explodida (`exploded: true`),
 * além de controle contínuo (`explode` de 0 a 1) via `controls.applyState(...)`.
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

function createPartBadgeTexture(THREE, title, subtitle, accentHex) {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 112;
  const ctx = c.getContext('2d');

  ctx.clearRect(0, 0, 384, 112);
  ctx.fillStyle = 'rgba(8, 15, 28, 0.88)';
  ctx.beginPath();
  ctx.roundRect(6, 6, 372, 100, 18);
  ctx.fill();

  ctx.lineWidth = 3;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  ctx.fillStyle = accentHex;
  ctx.fillRect(24, 24, 8, 64);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 28px Inter, system-ui, sans-serif';
  ctx.fillText(title, 46, 52);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 19px Inter, system-ui, sans-serif';
  ctx.fillText(subtitle, 46, 82);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFoneDriver(THREE, options = {}) {
  const { exploded = false, showCallouts = false } = options;

  const group = new THREE.Group();
  group.name = 'model:fone-driver';

  // --- Materiais de Design Industrial ---
  const shellMat = new THREE.MeshStandardMaterial({
    color: '#1b2636',
    roughness: 0.32,
    metalness: 0.58
  });

  const darkAccentMat = new THREE.MeshStandardMaterial({
    color: '#0f1724',
    roughness: 0.45,
    metalness: 0.4
  });

  const cushionMat = new THREE.MeshStandardMaterial({
    color: '#121720',
    roughness: 0.86,
    metalness: 0.04
  });

  const innerClothMat = new THREE.MeshStandardMaterial({
    color: '#090d14',
    roughness: 0.94,
    metalness: 0.02
  });

  const aluminumMat = new THREE.MeshStandardMaterial({
    color: '#a3b3c6',
    roughness: 0.26,
    metalness: 0.88
  });

  // Peça 1: `ima-fixo`
  const magnetMat = new THREE.MeshStandardMaterial({
    color: '#243040',
    emissive: '#0ea5e9',
    emissiveIntensity: 0.08,
    roughness: 0.3,
    metalness: 0.86
  });

  const magnetPoleMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    emissive: '#38bdf8',
    emissiveIntensity: 0.22,
    roughness: 0.25,
    metalness: 0.9
  });

  // Peça 2: `bobina-cobre`
  const copperMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    emissive: '#f59e0b',
    emissiveIntensity: 0.18,
    roughness: 0.24,
    metalness: 0.88
  });

  // Peça 3: `membrana`
  const membraneMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    emissive: '#0284c7',
    emissiveIntensity: 0.16,
    roughness: 0.12,
    metalness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.74,
    side: THREE.DoubleSide
  });

  const membraneRimMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.62,
    metalness: 0.2
  });

  function createOuterCupShellMesh() {
    const profile = [
      new THREE.Vector2(0.226, 0.0),
      new THREE.Vector2(0.222, 0.055),
      new THREE.Vector2(0.195, 0.105),
      new THREE.Vector2(0.12, 0.132),
      new THREE.Vector2(0.0, 0.136)
    ];
    const geo = new THREE.LatheGeometry(profile, 36);
    geo.rotateX(Math.PI / 2);
    geo.scale(0.88, 1.14, 1.0);
    geo.computeVertexNormals();
    const mat = shellMat.clone();
    mat.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    return mesh;
  }

  // --- A. Estrutura Externa do Headphone (Arco + Espuma + Garfos + Concha Esquerda) ---
  const outerHeadphoneGroup = new THREE.Group();
  outerHeadphoneGroup.name = 'headphone-estrutura-externa';
  group.add(outerHeadphoneGroup);

  const bandCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.308, 0.16, 0),
    new THREE.Vector3(-0.295, 0.31, 0),
    new THREE.Vector3(-0.18, 0.425, 0),
    new THREE.Vector3(0, 0.46, 0),
    new THREE.Vector3(0.18, 0.425, 0),
    new THREE.Vector3(0.295, 0.31, 0),
    new THREE.Vector3(0.308, 0.16, 0)
  ]);
  const headbandArch = new THREE.Mesh(
    new THREE.TubeGeometry(bandCurve, 40, 0.021, 14, false),
    shellMat
  );
  headbandArch.castShadow = true;
  outerHeadphoneGroup.add(headbandArch);

  const padCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.205, 0.405, 0),
    new THREE.Vector3(-0.11, 0.446, 0),
    new THREE.Vector3(0, 0.46, 0),
    new THREE.Vector3(0.11, 0.446, 0),
    new THREE.Vector3(0.205, 0.405, 0)
  ]);
  const topPad = new THREE.Mesh(
    new THREE.TubeGeometry(padCurve, 24, 0.032, 14, false),
    cushionMat
  );
  outerHeadphoneGroup.add(topPad);

  for (const side of [-1, 1]) {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.024, 0.045, 16),
      darkAccentMat
    );
    collar.position.set(side * 0.308, 0.165, 0);
    collar.rotation.z = side * 0.06;
    outerHeadphoneGroup.add(collar);

    const yokeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.308, 0.155, 0),
      new THREE.Vector3(side * 0.328, 0.095, 0),
      new THREE.Vector3(side * 0.335, 0.02, 0),
      new THREE.Vector3(side * 0.305, -0.02, 0)
    ]);
    const yokeArm = new THREE.Mesh(
      new THREE.TubeGeometry(yokeCurve, 18, 0.013, 10, false),
      aluminumMat
    );
    outerHeadphoneGroup.add(yokeArm);

    const pivotCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.024, 16),
      aluminumMat
    );
    pivotCap.rotation.z = Math.PI / 2;
    pivotCap.position.set(side * 0.322, -0.018, 0);
    outerHeadphoneGroup.add(pivotCap);
  }

  const leftCupGroup = new THREE.Group();
  leftCupGroup.name = 'concha-esquerda';
  leftCupGroup.position.set(-0.22, -0.035, 0);
  leftCupGroup.rotation.y = -Math.PI / 2;
  leftCupGroup.rotation.x = 0.1;
  outerHeadphoneGroup.add(leftCupGroup);

  const leftOuterShell = createOuterCupShellMesh();
  leftCupGroup.add(leftOuterShell);

  const leftTrimRing = new THREE.Mesh(new THREE.TorusGeometry(0.222, 0.008, 10, 40), aluminumMat);
  leftTrimRing.scale.set(0.88, 1.14, 1);
  leftTrimRing.position.z = 0.005;
  leftCupGroup.add(leftTrimRing);

  const leftEarPad = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.048, 16, 40), cushionMat);
  leftEarPad.scale.set(0.86, 1.15, 0.95);
  leftEarPad.position.z = -0.038;
  leftCupGroup.add(leftEarPad);

  const leftInnerBaffle = new THREE.Mesh(new THREE.CircleGeometry(0.21, 32), innerClothMat);
  leftInnerBaffle.scale.set(0.86, 1.14, 1);
  leftInnerBaffle.rotation.y = Math.PI;
  leftInnerBaffle.position.z = -0.02;
  leftCupGroup.add(leftInnerBaffle);

  // --- B. Concha Direita / Driver Dinâmico ---
  const driverAssembly = new THREE.Group();
  driverAssembly.name = 'driver-dinamico';
  group.add(driverAssembly);

  const backHousingGroup = new THREE.Group();
  backHousingGroup.name = 'carcaca-traseira';
  driverAssembly.add(backHousingGroup);

  const rightOuterShell = createOuterCupShellMesh();
  rightOuterShell.rotation.y = Math.PI;
  backHousingGroup.add(rightOuterShell);

  const rightTrimRing = new THREE.Mesh(new THREE.TorusGeometry(0.222, 0.008, 10, 40), aluminumMat);
  rightTrimRing.scale.set(0.88, 1.14, 1);
  rightTrimRing.position.z = -0.005;
  backHousingGroup.add(rightTrimRing);

  // PEÇA 1: `ima-fixo`
  const magnetGroup = new THREE.Group();
  magnetGroup.name = 'ima-fixo';
  driverAssembly.add(magnetGroup);

  const magnetBackPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.036, 32), magnetMat);
  magnetBackPlate.rotation.x = Math.PI / 2;
  magnetBackPlate.position.z = -0.032;
  magnetGroup.add(magnetBackPlate);

  const magnetRing = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.036, 16, 40), magnetMat);
  magnetRing.position.z = 0.004;
  magnetGroup.add(magnetRing);

  const magnetCenterPole = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.072, 28), magnetPoleMat);
  magnetCenterPole.rotation.x = Math.PI / 2;
  magnetCenterPole.position.z = 0.004;
  magnetGroup.add(magnetCenterPole);

  const magFieldMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.0
  });
  const magFieldRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.007, 10, 48), magFieldMat);
  magFieldRing.position.z = 0.008;
  magnetGroup.add(magFieldRing);

  // PEÇA 2: `bobina-cobre`
  const coilGroup = new THREE.Group();
  coilGroup.name = 'bobina-cobre';
  driverAssembly.add(coilGroup);

  const coilFormer = new THREE.Mesh(
    new THREE.CylinderGeometry(0.092, 0.092, 0.088, 32, 1, true),
    new THREE.MeshStandardMaterial({
      color: '#78350f',
      roughness: 0.5,
      metalness: 0.4,
      side: THREE.DoubleSide
    })
  );
  coilFormer.rotation.x = Math.PI / 2;
  coilGroup.add(coilFormer);

  for (let w = 0; w < 7; w++) {
    const turn = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.0075, 10, 36), copperMat);
    turn.position.z = -0.028 + w * 0.0095;
    coilGroup.add(turn);
  }

  const wireLeadsGroup = new THREE.Group();
  coilGroup.add(wireLeadsGroup);

  const pulseDots = [];
  for (const side of [-1, 1]) {
    const wireCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.085, -0.26, -0.06),
      new THREE.Vector3(side * 0.1, -0.17, -0.03),
      new THREE.Vector3(side * 0.095, -0.085, -0.008)
    ]);
    const wireMesh = new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 16, 0.005, 8, false), copperMat);
    wireLeadsGroup.add(wireMesh);

    for (let p = 0; p < 3; p++) {
      const dotMat = new THREE.MeshBasicMaterial({
        color: side < 0 ? '#fbbf24' : '#38bdf8',
        transparent: true,
        opacity: 0
      });
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), dotMat);
      wireLeadsGroup.add(dot);
      pulseDots.push({ mesh: dot, mat: dotMat, curve: wireCurve, side, offset: p / 3 });
    }
  }

  // PEÇA 3: `membrana`
  const membraneGroup = new THREE.Group();
  membraneGroup.name = 'membrana';
  driverAssembly.add(membraneGroup);

  const coneProfile = [
    new THREE.Vector2(0.074, 0.0),
    new THREE.Vector2(0.115, 0.026),
    new THREE.Vector2(0.178, 0.06),
    new THREE.Vector2(0.202, 0.066)
  ];
  const coneGeo = new THREE.LatheGeometry(coneProfile, 36);
  coneGeo.rotateX(Math.PI / 2);
  const coneMesh = new THREE.Mesh(coneGeo, membraneMat);
  membraneGroup.add(coneMesh);

  const domeMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.076, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.48),
    membraneMat
  );
  domeMesh.rotation.x = Math.PI / 2;
  domeMesh.position.z = -0.003;
  membraneGroup.add(domeMesh);

  const surroundRing = new THREE.Mesh(new THREE.TorusGeometry(0.204, 0.018, 12, 40), membraneRimMat);
  surroundRing.position.z = 0.066;
  membraneGroup.add(surroundRing);

  // Almofada frontal da concha direita
  const frontPadGroup = new THREE.Group();
  frontPadGroup.name = 'almofada-direita';
  driverAssembly.add(frontPadGroup);

  const rightEarPad = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.048, 16, 40), cushionMat);
  rightEarPad.scale.set(0.86, 1.15, 0.95);
  rightEarPad.position.z = 0.038;
  frontPadGroup.add(rightEarPad);

  const rightInnerBaffle = new THREE.Mesh(
    new THREE.CircleGeometry(0.21, 32),
    new THREE.MeshStandardMaterial({
      color: '#090d14',
      roughness: 0.94,
      metalness: 0.02,
      transparent: true,
      opacity: 0.96
    })
  );
  rightInnerBaffle.scale.set(0.86, 1.14, 1);
  rightInnerBaffle.position.z = 0.02;
  frontPadGroup.add(rightInnerBaffle);

  // --- C. Rótulos Técnicos 3D Opcionais ---
  function buildCallout(title, subtitle, accentHex, pos) {
    const tex = createPartBadgeTexture(THREE, title, subtitle, accentHex);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.125), mat);
    plane.position.set(pos[0], pos[1], pos[2]);
    plane.rotation.y = 0.52;
    driverAssembly.add(plane);
    return { mesh: plane, mat };
  }

  const callouts = showCallouts
    ? {
        magnet: buildCallout('ÍMÃ FIXO', 'CAMPO PERMANENTE', '#38bdf8', [0.02, 0.41, -0.15]),
        coil: buildCallout('BOBINA DE COBRE', 'CORRENTE ELÉTRICA', '#f59e0b', [0.02, 0.29, 0.18]),
        membrane: buildCallout('MEMBRANA', 'EMPURRA O AR', '#67e8f9', [0.02, 0.36, 0.38])
      }
    : null;

  // --- D. Ondas Translúcidas de Pressão de Ar ---
  const WAVE_COUNT = 5;
  const airWaves = [];
  for (let w = 0; w < WAVE_COUNT; w++) {
    const wMat = new THREE.MeshBasicMaterial({
      color: '#67e8f9',
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const wRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.008, 10, 48), wMat);
    driverAssembly.add(wRing);
    airWaves.push({ mesh: wRing, mat: wMat, index: w });
  }

  let currentExplode = exploded ? 1 : 0;

  function applyState({
    explode = currentExplode,
    time = 0,
    sceneIndex = -1,
    localTime = 0,
    beatState = {},
    driverExplodedYaw = -0.24
  } = {}) {
    currentExplode = clamp(Number(explode) || 0, 0, 1);

    const shellAlpha = 1 - smoothstep(0.12, 0.65, currentExplode);
    outerHeadphoneGroup.visible = shellAlpha > 0.02;
    outerHeadphoneGroup.scale.setScalar(0.88 + 0.12 * shellAlpha);

    frontPadGroup.visible = shellAlpha > 0.04;
    frontPadGroup.position.z = currentExplode * 0.42;
    rightInnerBaffle.material.opacity = 0.96 * shellAlpha;

    driverAssembly.position.set(
      lerp(0.22, 0.0, currentExplode),
      lerp(-0.035, 0.0, currentExplode),
      0
    );
    driverAssembly.rotation.set(
      lerp(-0.1, 0.05, currentExplode),
      lerp(-Math.PI / 2, driverExplodedYaw, currentExplode),
      0
    );

    const showInternals = currentExplode > 0.02;
    magnetGroup.visible = showInternals;
    coilGroup.visible = showInternals;
    membraneGroup.visible = showInternals;

    backHousingGroup.position.z = -currentExplode * 0.34;
    magnetGroup.position.z = -currentExplode * 0.11;

    // Vibração eletromagnética (Cena 3 em pulsos fortes ou pulso sutil no modo inspeção)
    let vibrationZ = 0;
    if (sceneIndex === 2) {
      const bassBeat = Math.sin(time * 16.0) * Math.pow(0.5 + 0.5 * Math.sin(time * 4.2), 1.5);
      const midWave = Math.sin(time * 34.0) * 0.35;
      vibrationZ = (bassBeat * 0.042 + midWave * 0.014) * currentExplode;
    } else if (sceneIndex === 1) {
      vibrationZ = Math.sin(time * 22.0) * 0.006 * currentExplode;
    } else if (sceneIndex === -1 && currentExplode > 0.5) {
      vibrationZ = Math.sin(time * 8.0) * 0.008 * currentExplode;
    }

    coilGroup.position.z = currentExplode * 0.13 + vibrationZ;
    membraneGroup.position.z = currentExplode * 0.34 + vibrationZ * 1.25;

    const flex = 1 + vibrationZ * 1.6;
    membraneGroup.scale.set(1, 1, clamp(flex, 0.88, 1.16));

    // Highlights sincronizados
    const hlCoil = beatState.highlights?.['bobina-cobre'] || 0;
    const hlMagnet = beatState.highlights?.['ima-fixo'] || 0;

    copperMat.emissiveIntensity = 0.22 + hlCoil * 2.1 + (sceneIndex === 2 ? 0.45 : 0);
    coilGroup.scale.setScalar(1 + hlCoil * 0.12);

    magnetMat.emissiveIntensity = 0.08 + hlMagnet * 1.65;
    magnetPoleMat.emissiveIntensity = 0.22 + hlMagnet * 1.85;
    magnetGroup.scale.setScalar(1 + hlMagnet * 0.1);
    magFieldMat.opacity = clamp(hlMagnet * 0.78 + (sceneIndex === 2 ? 0.28 : 0), 0, 0.85);
    magFieldRing.scale.setScalar(1 + Math.sin(time * 6) * 0.04);

    membraneMat.emissiveIntensity =
      sceneIndex === 2 ? 0.38 + Math.abs(vibrationZ) * 9.0 : 0.14;

    if (callouts) {
      const baseLabelOpacity = smoothstep(0.55, 0.95, currentExplode);
      const isScene3 = sceneIndex === 2;
      callouts.coil.mat.opacity = isScene3 ? 0 : baseLabelOpacity * (0.62 + hlCoil * 0.38);
      callouts.coil.mesh.scale.setScalar(0.94 + hlCoil * 0.14);

      callouts.magnet.mat.opacity = isScene3 ? 0 : baseLabelOpacity * (0.62 + hlMagnet * 0.38);
      callouts.magnet.mesh.scale.setScalar(0.94 + hlMagnet * 0.14);

      callouts.membrane.mat.opacity = isScene3 ? baseLabelOpacity * 0.95 : 0;
      callouts.membrane.mesh.scale.setScalar(isScene3 ? 1.04 : 0.9);
    }

    const showCurrent =
      sceneIndex === 1 || sceneIndex === 2 ? currentExplode : sceneIndex === -1 ? currentExplode : 0;
    wireLeadsGroup.visible = showCurrent > 0.05;
    const acDirection = Math.sin(time * 7.5) >= 0 ? 1 : -1;
    for (const pd of pulseDots) {
      const rawU = (pd.offset + time * 1.35 * acDirection * pd.side) % 1;
      const u = rawU < 0 ? rawU + 1 : rawU;
      const pt = pd.curve.getPoint(u);
      pd.mesh.position.copy(pt);
      pd.mat.opacity = showCurrent * (0.45 + hlCoil * 0.55);
    }

    const emitAir =
      sceneIndex === 2
        ? smoothstep(0.15, 0.8, localTime) * currentExplode
        : 0;
    for (const aw of airWaves) {
      if (emitAir <= 0.01) {
        aw.mat.opacity = 0;
        continue;
      }
      const cycle = (((time * 0.95 + aw.index / WAVE_COUNT) % 1) + 1) % 1;
      aw.mesh.position.z = membraneGroup.position.z + 0.08 + cycle * 1.05;
      const radiusScale = 1.0 + cycle * 1.55;
      aw.mesh.scale.setScalar(radiusScale);
      aw.mat.opacity = emitAir * Math.sin(cycle * Math.PI) * 0.62;
    }

    return { shellAlpha };
  }

  // Aplica estado inicial pedido nas opções (`exploded: false` por padrão)
  applyState({ explode: currentExplode, time: 0, sceneIndex: -1, driverExplodedYaw: 0 });

  const controls = {
    setExploded(value) {
      const target = typeof value === 'boolean' ? (value ? 1 : 0) : clamp(Number(value) || 0, 0, 1);
      applyState({ explode: target, time: 0, sceneIndex: -1, driverExplodedYaw: 0 });
    },
    getExploded() {
      return currentExplode > 0.5;
    },
    applyState,
    updateAtTime(time) {
      applyState({ explode: currentExplode, time, sceneIndex: -1, driverExplodedYaw: 0 });
    }
  };

  return {
    group,
    parts: {
      'ima-fixo': magnetGroup,
      'bobina-cobre': coilGroup,
      membrana: membraneGroup
    },
    controls
  };
}

export const createModel = createFoneDriver;
