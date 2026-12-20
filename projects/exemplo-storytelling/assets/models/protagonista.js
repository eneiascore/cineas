/**
 * Modelo 3D Procedural de Referência (Contrato CLI-First)
 * Projeto: exemplo-storytelling
 *
 * CONTRATO OBRIGATÓRIO:
 * - Exportar `createModel(THREE)`
 * - Retornar `{ group: THREE.Group, controls?: { setPose, setMouthOpen, setAccentColor, updateAtTime } }`
 *
 * Este exemplo demonstra um apresentador futurista de estúdio (jaqueta escura com lapela neon,
 * fones de ouvido iluminados, visor expressivo com piscar determinístico e boca articulada).
 * Use este arquivo como referência técnica ao modelar novos personagens a partir de `references/`.
 */

const POSES = {
  idle: {
    torsoY: 0.94,
    torsoRotX: 0,
    torsoRotY: 0,
    headRotX: 0,
    headRotY: 0,
    headRotZ: 0,
    leftArmX: 0.14,
    leftArmZ: 0.2,
    leftForearmX: -0.22,
    rightArmX: 0.14,
    rightArmZ: -0.2,
    rightForearmX: -0.22
  },
  apresentacao: {
    torsoY: 0.98,
    torsoRotX: -0.04,
    torsoRotY: 0.18,
    headRotX: -0.05,
    headRotY: -0.14,
    headRotZ: 0.04,
    leftArmX: -0.32,
    leftArmZ: 0.36,
    leftForearmX: -0.58,
    rightArmX: -0.82,
    rightArmZ: -0.52,
    rightForearmX: -0.35
  },
  tensao: {
    torsoY: 0.88,
    torsoRotX: 0.15,
    torsoRotY: -0.15,
    headRotX: 0.12,
    headRotY: 0.14,
    headRotZ: -0.07,
    leftArmX: -0.92,
    leftArmZ: -0.26,
    leftForearmX: -0.95,
    rightArmX: -0.92,
    rightArmZ: 0.26,
    rightForearmX: -0.95
  },
  revelacao: {
    torsoY: 1.0,
    torsoRotX: -0.06,
    torsoRotY: -0.3,
    headRotX: -0.04,
    headRotY: 0.24,
    headRotZ: 0.03,
    leftArmX: -0.18,
    leftArmZ: 0.24,
    leftForearmX: -0.38,
    rightArmX: -1.16,
    rightArmZ: -0.82,
    rightForearmX: -0.18
  },
  celebracao: {
    torsoY: 1.04,
    torsoRotX: -0.08,
    torsoRotY: 0.08,
    headRotX: -0.09,
    headRotY: -0.05,
    headRotZ: 0.05,
    leftArmX: -1.28,
    leftArmZ: 0.68,
    leftForearmX: -0.32,
    rightArmX: -1.28,
    rightArmZ: -0.68,
    rightForearmX: -0.32
  }
};

export function createModel(THREE) {
  const group = new THREE.Group();
  group.name = 'cli-model:protagonista';

  // Materiais PBR inspirados em estética de estúdio criativo / host tech.
  const jacketMat = new THREE.MeshPhysicalMaterial({
    color: '#131c2e',
    metalness: 0.55,
    roughness: 0.3,
    clearcoat: 0.65,
    clearcoatRoughness: 0.2
  });

  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: '#cbd5e1',
    metalness: 0.85,
    roughness: 0.2,
    clearcoat: 0.8
  });

  const skinVisorMat = new THREE.MeshPhysicalMaterial({
    color: '#060a16',
    metalness: 0.25,
    roughness: 0.08,
    clearcoat: 1.0
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#38bdf8',
    emissiveIntensity: 2.2,
    roughness: 0.18,
    metalness: 0.35
  });

  // Base flutuante de estúdio.
  const hoverRing = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.028, 16, 64), accentMat);
  hoverRing.rotation.x = Math.PI / 2;
  hoverRing.position.y = 0.08;
  group.add(hoverRing);

  const hoverDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.32, 0.06, 32),
    jacketMat
  );
  hoverDisc.position.y = 0.08;
  hoverDisc.receiveShadow = true;
  group.add(hoverDisc);

  // Nó separado de respiração determinística (não disputa propriedades com tweens de pose GSAP).
  const breathNode = new THREE.Group();
  group.add(breathNode);

  // Tronco articulado (alvo de pose GSAP).
  const torso = new THREE.Group();
  torso.position.y = POSES.idle.torsoY;
  breathNode.add(torso);

  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.54, 14, 28), jacketMat);
  chest.castShadow = true;
  chest.receiveShadow = true;
  torso.add(chest);

  // Gola estruturada e lapelas neon da jaqueta.
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 12, 32), titaniumMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.42;
  torso.add(collar);

  const lapelGeo = new THREE.BoxGeometry(0.038, 0.44, 0.04);
  const leftLapel = new THREE.Mesh(lapelGeo, accentMat);
  leftLapel.position.set(-0.13, 0.12, 0.34);
  leftLapel.rotation.z = -0.22;
  const rightLapel = new THREE.Mesh(lapelGeo, accentMat);
  rightLapel.position.set(0.13, 0.12, 0.34);
  rightLapel.rotation.z = 0.22;
  torso.add(leftLapel, rightLapel);

  // Emblema holográfico no peito.
  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), accentMat);
  chestCore.position.set(0, 0.08, 0.37);
  torso.add(chestCore);

  // Cabeça articulada com crista estilizada, fones de estúdio, olhos e boca.
  const head = new THREE.Group();
  head.position.set(0, 0.78, 0);
  torso.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.33, 32, 24), titaniumMat);
  skull.scale.set(0.98, 1.07, 0.96);
  skull.castShadow = true;
  head.add(skull);

  // Crista/cabelo estilizado no topo da cabeça.
  const crest = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.24, 10, 18), jacketMat);
  crest.rotation.x = Math.PI / 2.25;
  crest.position.set(0, 0.32, -0.02);
  crest.castShadow = true;
  head.add(crest);

  // Fone de ouvido de estúdio (arco + conchas com anel neon).
  const headband = new THREE.Mesh(
    new THREE.TorusGeometry(0.355, 0.032, 12, 48, Math.PI),
    jacketMat
  );
  headband.position.y = 0.04;
  head.add(headband);

  const earcupGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 24);
  const earRingGeo = new THREE.TorusGeometry(0.095, 0.015, 10, 32);

  for (const side of [-1, 1]) {
    const cup = new THREE.Mesh(earcupGeo, jacketMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(side * 0.35, 0.02, 0);
    cup.castShadow = true;
    head.add(cup);

    const earRing = new THREE.Mesh(earRingGeo, accentMat);
    earRing.rotation.y = Math.PI / 2;
    earRing.position.set(side * 0.392, 0.02, 0);
    head.add(earRing);
  }

  // Visor frontal escuro.
  const visor = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.22, 10, 24), skinVisorMat);
  visor.rotation.z = Math.PI / 2;
  visor.position.set(0, 0.02, 0.21);
  visor.scale.set(0.96, 1.0, 0.52);
  head.add(visor);

  // Olhos luminosos com piscar determinístico.
  const eyeGeo = new THREE.CapsuleGeometry(0.034, 0.048, 8, 12);
  const leftEye = new THREE.Mesh(eyeGeo, accentMat);
  leftEye.position.set(-0.1, 0.07, 0.312);
  const rightEye = new THREE.Mesh(eyeGeo, accentMat);
  rightEye.position.set(0.1, 0.07, 0.312);
  head.add(leftEye, rightEye);

  // Boca articulada (barra central + 2 barras laterais de equalizador de voz).
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.072, 0.312);
  head.add(mouthGroup);

  const mouthCenter = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.11, 8, 12), accentMat);
  mouthCenter.rotation.z = Math.PI / 2;
  mouthGroup.add(mouthCenter);

  const eqBarGeo = new THREE.CapsuleGeometry(0.014, 0.036, 6, 10);
  const mouthLeftBar = new THREE.Mesh(eqBarGeo, accentMat);
  mouthLeftBar.position.set(-0.105, 0, 0);
  const mouthRightBar = new THREE.Mesh(eqBarGeo, accentMat);
  mouthRightBar.position.set(0.105, 0, 0);
  mouthGroup.add(mouthLeftBar, mouthRightBar);

  // Helper para criar braço + antebraço articulados.
  function createArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.48, 0.24, 0);
    torso.add(shoulder);

    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.125, 18, 16), titaniumMat);
    pauldron.castShadow = true;
    shoulder.add(pauldron);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.28, 8, 16), jacketMat);
    upperArm.position.y = -0.19;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const forearm = new THREE.Group();
    forearm.position.y = -0.38;
    shoulder.add(forearm);

    const lowerArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.25, 8, 16), titaniumMat);
    lowerArm.position.y = -0.16;
    lowerArm.castShadow = true;
    forearm.add(lowerArm);

    const wristCuff = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.014, 10, 24), accentMat);
    wristCuff.rotation.x = Math.PI / 2;
    wristCuff.position.y = -0.27;
    forearm.add(wristCuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), jacketMat);
    hand.position.y = -0.34;
    forearm.add(hand);

    return { shoulder, forearm };
  }

  const left = createArm(-1);
  const right = createArm(1);

  function applyPoseImmediate(pose) {
    torso.position.y = pose.torsoY;
    torso.rotation.set(pose.torsoRotX, pose.torsoRotY, 0);
    head.rotation.set(pose.headRotX, pose.headRotY, pose.headRotZ);
    left.shoulder.rotation.set(pose.leftArmX, 0, pose.leftArmZ);
    left.forearm.rotation.set(pose.leftForearmX, 0, 0);
    right.shoulder.rotation.set(pose.rightArmX, 0, pose.rightArmZ);
    right.forearm.rotation.set(pose.rightForearmX, 0, 0);
  }

  // Controles determinísticos padronizados pelo contrato CLI.
  const controls = {
    /**
     * Aplica ou agenda transição de pose na Timeline GSAP de forma determinística.
     */
    setPose(poseName, tl = null, inicio = 0) {
      const target = POSES[poseName] || POSES.idle;

      if (!tl) {
        applyPoseImmediate(target);
        return;
      }

      const isStart = inicio <= 0.001;
      const dur = isStart ? 0.001 : 0.85;
      const ease = isStart ? 'none' : 'power3.inOut';

      if (isStart) {
        applyPoseImmediate(target);
      }

      tl.to(torso.position, { y: target.torsoY, duration: dur, ease }, inicio);
      tl.to(torso.rotation, { x: target.torsoRotX, y: target.torsoRotY, duration: dur, ease }, inicio);
      tl.to(head.rotation, { x: target.headRotX, y: target.headRotY, z: target.headRotZ, duration: dur, ease }, inicio);
      tl.to(left.shoulder.rotation, { x: target.leftArmX, z: target.leftArmZ, duration: dur, ease }, inicio);
      tl.to(left.forearm.rotation, { x: target.leftForearmX, duration: dur, ease }, inicio);
      tl.to(right.shoulder.rotation, { x: target.rightArmX, z: target.rightArmZ, duration: dur, ease }, inicio);
      tl.to(right.forearm.rotation, { x: target.rightForearmX, duration: dur, ease }, inicio);
    },

    /**
     * Controla a abertura da boca (0..1) sincronizada com a fala na timeline.
     */
    setMouthOpen(valor = 0) {
      const v = Math.max(0, Math.min(1, Number(valor) || 0));
      // mouthCenter tem rotation.z = PI/2, logo scale.x abre verticalmente.
      mouthCenter.scale.set(0.8 + v * 1.9, 0.92 + v * 0.25, 1);
      const eqScaleY = 0.45 + v * 1.45;
      mouthLeftBar.scale.set(1, eqScaleY, 1);
      mouthRightBar.scale.set(1, eqScaleY, 1);
    },

    /**
     * Sincroniza os detalhes luminosos do personagem com a paleta do beat atual.
     */
    setAccentColor(color) {
      accentMat.color.set(color);
      accentMat.emissive.set(color);
    },

    /**
     * Micro-animações determinísticas (respiração, piscar e rotação do núcleo) sem drift.
     */
    updateAtTime(time) {
      breathNode.position.y = Math.sin(time * 2.7) * 0.038;
      chestCore.rotation.y = time * 1.9;
      hoverRing.scale.setScalar(0.96 + Math.sin(time * 3.4) * 0.05);

      const blinkCycle = time % 3.2;
      const blinkY = blinkCycle > 3.04 && blinkCycle < 3.15 ? 0.14 : 1.0;
      leftEye.scale.y = blinkY;
      rightEye.scale.y = blinkY;
    }
  };

  return { group, controls };
}
