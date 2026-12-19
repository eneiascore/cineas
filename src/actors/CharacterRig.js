import * as THREE from 'three';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

const FALLBACK_POSES = {
  idle: {
    torsoY: 0,
    torsoRotX: 0,
    torsoRotY: 0,
    headRotX: 0,
    headRotY: 0,
    headRotZ: 0,
    leftArmX: 0.15,
    leftArmZ: 0.18,
    rightArmX: 0.15,
    rightArmZ: -0.18
  },
  apresentacao: {
    torsoY: 0.04,
    torsoRotX: -0.03,
    torsoRotY: 0.16,
    headRotX: -0.04,
    headRotY: -0.12,
    headRotZ: 0.04,
    leftArmX: -0.35,
    leftArmZ: 0.42,
    rightArmX: -0.82,
    rightArmZ: -0.52
  },
  tensao: {
    torsoY: -0.05,
    torsoRotX: 0.14,
    torsoRotY: -0.14,
    headRotX: 0.12,
    headRotY: 0.14,
    headRotZ: -0.06,
    leftArmX: -0.95,
    leftArmZ: -0.22,
    rightArmX: -0.95,
    rightArmZ: 0.22
  },
  revelacao: {
    torsoY: 0.06,
    torsoRotX: -0.06,
    torsoRotY: -0.28,
    headRotX: -0.05,
    headRotY: 0.22,
    headRotZ: 0.03,
    leftArmX: -0.2,
    leftArmZ: 0.25,
    rightArmX: -1.18,
    rightArmZ: -0.78
  },
  celebracao: {
    torsoY: 0.09,
    torsoRotX: -0.07,
    torsoRotY: 0.06,
    headRotX: -0.08,
    headRotY: -0.04,
    headRotZ: 0.05,
    leftArmX: -1.25,
    leftArmZ: 0.65,
    rightArmX: -1.25,
    rightArmZ: -0.65
  }
};

/**
 * Controlador determinístico de personagem 3D (AI-Native / CLI-First).
 * Ordem de resolução de modelo:
 * 1. Módulo procedural `.js` em `projects/<projeto>/assets/models/<nome>.js` (contrato `createModel(THREE)`).
 * 2. Arquivo `.glb` com `AnimationMixer` sincronizado via `setTime()` e morph targets.
 * 3. Fallback automático para avatar 3D minimalista estilizado articulado.
 */
export class CharacterRig {
  constructor({ assetLoader, timeline, audioSync = null }) {
    this.assetLoader = assetLoader;
    this.timeline = timeline;
    this.audioSync = audioSync;

    this.root = new THREE.Group();
    this.root.name = 'character-rig';

    this.isFallback = true;
    this.modelType = 'fallback';
    this.modelSource = null;
    this.customControls = null;
    this.mixer = null;
    this.unregisterMixer = null;
    this.morphTargets = [];
    this.parts = null;
    this.accentMaterials = [];
    this.cues = [];
  }

  async init({ modelName = null, modelUrl = null, accentColor = '#38bdf8' } = {}) {
    const modelRef = modelName || modelUrl;

    if (modelRef) {
      const loaded = await this.assetLoader.loadModel(modelRef, {
        targetSize: 2.8,
        centerY: false,
        accentColor
      });

      if (loaded.type === 'js-module' && loaded.group) {
        this.isFallback = false;
        this.modelType = 'js-module';
        this.modelSource = loaded.source;
        this.customControls = loaded.controls || null;
        this.root.add(loaded.group);
        this.customControls?.setAccentColor?.(accentColor);
        return this.root;
      }

      if (loaded.type === 'glb' && !loaded.isFallback) {
        this.isFallback = false;
        this.modelType = 'glb';
        this.modelSource = loaded.source;
        this.root.add(loaded.scene);
        this._setupGLBAnimations(loaded);
        this._collectMorphTargets(loaded.scene);
        return this.root;
      }
    }

    this.isFallback = true;
    this.modelType = 'fallback';
    this.modelSource = null;
    this._buildStylizedAvatar(accentColor);
    return this.root;
  }

  _setupGLBAnimations(loaded) {
    if (!loaded.animations || loaded.animations.length === 0) return;
    this.mixer = new THREE.AnimationMixer(loaded.rawRoot || loaded.scene);
    const clip = loaded.animations[0];
    const action = this.mixer.clipAction(clip);
    action.play();

    // Sincronização 100% determinística via mixer.setTime() na Timeline mestre.
    this.unregisterMixer = this.timeline.registerMixer(this.mixer, {
      startTime: 0,
      clipDuration: clip.duration,
      loop: true
    });
  }

  _collectMorphTargets(rootObj) {
    const mouthKeys = ['jawopen', 'mouthopen', 'viseme_aa', 'boca', 'mouth_open'];
    rootObj.traverse((child) => {
      if (child.isMesh && child.morphTargetDictionary && child.morphTargetInfluences) {
        for (const [name, idx] of Object.entries(child.morphTargetDictionary)) {
          if (mouthKeys.some((k) => name.toLowerCase().includes(k))) {
            this.morphTargets.push({ mesh: child, index: idx });
          }
        }
      }
    });
  }

  _buildStylizedAvatar(accentColor) {
    const avatar = new THREE.Group();
    avatar.name = 'stylized-avatar-fallback';

    const shellMat = new THREE.MeshPhysicalMaterial({
      color: '#111827',
      metalness: 0.72,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12
    });

    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 2.1,
      roughness: 0.2,
      metalness: 0.3
    });
    this.accentMaterials.push(accentMat);

    const visorMat = new THREE.MeshPhysicalMaterial({
      color: '#050814',
      metalness: 0.2,
      roughness: 0.08,
      clearcoat: 1.0
    });

    const hoverBase = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.03, 14, 48), accentMat);
    hoverBase.rotation.x = Math.PI / 2;
    hoverBase.position.y = 0.08;
    avatar.add(hoverBase);

    const torso = new THREE.Group();
    torso.position.y = 0.92;
    avatar.add(torso);

    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.56, 12, 24), shellMat);
    chest.castShadow = true;
    chest.receiveShadow = true;
    torso.add(chest);

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), accentMat);
    core.position.set(0, 0.08, 0.34);
    torso.add(core);

    const head = new THREE.Group();
    head.position.set(0, 0.78, 0);
    torso.add(head);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.32, 32, 24), shellMat);
    skull.scale.set(1.0, 1.08, 0.96);
    skull.castShadow = true;
    head.add(skull);

    const visor = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.22, 8, 20), visorMat);
    visor.rotation.z = Math.PI / 2;
    visor.position.set(0, 0.03, 0.2);
    visor.scale.set(0.95, 1.0, 0.55);
    head.add(visor);

    const eyeGeo = new THREE.CapsuleGeometry(0.032, 0.045, 6, 12);
    const leftEye = new THREE.Mesh(eyeGeo, accentMat);
    leftEye.position.set(-0.1, 0.06, 0.305);
    const rightEye = new THREE.Mesh(eyeGeo, accentMat);
    rightEye.position.set(0.1, 0.06, 0.305);
    head.add(leftEye, rightEye);

    const mouth = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.13, 6, 12), accentMat);
    mouth.rotation.z = Math.PI / 2;
    mouth.position.set(0, -0.075, 0.305);
    head.add(mouth);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.47, 0.22, 0);
    torso.add(leftArm);

    const leftUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.44, 8, 16), shellMat);
    leftUpper.position.y = -0.26;
    leftUpper.castShadow = true;
    leftArm.add(leftUpper);

    const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 16), accentMat);
    leftHand.position.y = -0.56;
    leftArm.add(leftHand);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.47, 0.22, 0);
    torso.add(rightArm);

    const rightUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.44, 8, 16), shellMat);
    rightUpper.position.y = -0.26;
    rightUpper.castShadow = true;
    rightArm.add(rightUpper);

    const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 16), accentMat);
    rightHand.position.y = -0.56;
    rightArm.add(rightHand);

    this.root.add(avatar);
    this.parts = {
      avatar,
      hoverBase,
      torso,
      core,
      head,
      leftEye,
      rightEye,
      mouth,
      leftArm,
      rightArm
    };
  }

  /**
   * Registra a sequência de cues do roteiro e agenda `controls.setPose(pose, tl, inicio)`
   * diretamente na Timeline GSAP quando o modelo `.js` da CLI fornecer controles.
   */
  setNarrativeCues(cues) {
    this.cues = cues.map((c) => ({
      start: c.start,
      end: c.end,
      pose: c.pose || 'idle',
      boca: clamp(Number(c.boca ?? 0), 0, 1),
      position: c.position || [-1.05, -1.65, 0.85],
      rotationY: c.rotationY ?? 0.34,
      scale: c.scale ?? 1.0
    }));

    if (typeof this.customControls?.setPose === 'function') {
      const tl = this.timeline.gsapTimeline;
      for (const cue of this.cues) {
        this.customControls.setPose(cue.pose, tl, cue.start);
      }
    }
  }

  setAccentColor(color) {
    this.customControls?.setAccentColor?.(color);
    for (const mat of this.accentMaterials) {
      mat.color.set(color);
      mat.emissive.set(color);
    }
  }

  syncAtTime(time) {
    if (this.cues.length === 0) return;

    let activeIdx = 0;
    for (let i = 0; i < this.cues.length; i++) {
      const cue = this.cues[i];
      const isLast = i === this.cues.length - 1;
      if (time >= cue.start && (time < cue.end || (isLast && time <= cue.end + 0.001))) {
        activeIdx = i;
        break;
      }
    }

    const curr = this.cues[activeIdx];
    const prev = activeIdx > 0 ? this.cues[activeIdx - 1] : curr;
    const blend = activeIdx === 0 ? 1 : smoothstep(curr.start, curr.start + 0.42, time);

    const posX = lerp(prev.position[0], curr.position[0], blend);
    const posY = lerp(prev.position[1], curr.position[1], blend);
    const posZ = lerp(prev.position[2], curr.position[2], blend);
    const rotY = lerp(prev.rotationY, curr.rotationY, blend);
    const sc = lerp(prev.scale, curr.scale, blend);

    this.root.position.set(posX, posY, posZ);
    this.root.rotation.y = rotY;
    this.root.scale.setScalar(sc);

    // Lip-sync determinístico: usa o RMS pré-analisado do AudioSync (`getAmplitudeAt(t)`)
    // para reagir ao volume real da voz gerada pelo Gemini TTS, com fallback procedural limpo.
    const voiceAmp = this.audioSync?.getAmplitudeAt(time);
    let mouthOpen;
    if (typeof voiceAmp === 'number') {
      mouthOpen = clamp(voiceAmp * Math.max(0.7, curr.boca), 0, 1);
    } else {
      const speakWindow =
        smoothstep(curr.start + 0.08, curr.start + 0.2, time) *
        (1 - smoothstep(curr.end - 0.24, curr.end - 0.06, time));
      const syllableWave =
        Math.abs(Math.sin(time * 13.5)) * 0.62 +
        Math.abs(Math.sin(time * 22.0 + 1.3)) * 0.38;
      mouthOpen = clamp(curr.boca * speakWindow * syllableWave, 0, 1);
    }

    // 1. Controles do modelo procedural `.js` gerado pela CLI.
    if (this.customControls) {
      this.customControls.setMouthOpen?.(mouthOpen);
      this.customControls.updateAtTime?.(time);
    }

    // 2. Morph targets de modelos `.glb`.
    for (const mt of this.morphTargets) {
      mt.mesh.morphTargetInfluences[mt.index] = mouthOpen;
    }

    // 3. Fallback procedural estilizado embutido.
    if (this.parts) {
      const pPrev = FALLBACK_POSES[prev.pose] || FALLBACK_POSES.idle;
      const pCurr = FALLBACK_POSES[curr.pose] || FALLBACK_POSES.idle;

      const breath = Math.sin(time * 2.8) * 0.04;
      const talkBob = mouthOpen * 0.045;

      this.parts.torso.position.y = 0.92 + lerp(pPrev.torsoY, pCurr.torsoY, blend) + breath;
      this.parts.torso.rotation.x = lerp(pPrev.torsoRotX, pCurr.torsoRotX, blend);
      this.parts.torso.rotation.y = lerp(pPrev.torsoRotY, pCurr.torsoRotY, blend);

      this.parts.head.rotation.x = lerp(pPrev.headRotX, pCurr.headRotX, blend) - talkBob;
      this.parts.head.rotation.y = lerp(pPrev.headRotY, pCurr.headRotY, blend) + Math.sin(time * 1.4) * 0.05;
      this.parts.head.rotation.z = lerp(pPrev.headRotZ, pCurr.headRotZ, blend);

      const gesturePulse = Math.sin(time * 4.2) * 0.07 * curr.boca * (0.35 + mouthOpen * 0.65);
      this.parts.leftArm.rotation.x = lerp(pPrev.leftArmX, pCurr.leftArmX, blend) + gesturePulse;
      this.parts.leftArm.rotation.z = lerp(pPrev.leftArmZ, pCurr.leftArmZ, blend);
      this.parts.rightArm.rotation.x = lerp(pPrev.rightArmX, pCurr.rightArmX, blend) - gesturePulse;
      this.parts.rightArm.rotation.z = lerp(pPrev.rightArmZ, pCurr.rightArmZ, blend);

      const blinkCycle = time % 3.1;
      const eyeScaleY = blinkCycle > 2.96 && blinkCycle < 3.07 ? 0.14 : 1.0;
      this.parts.leftEye.scale.y = eyeScaleY;
      this.parts.rightEye.scale.y = eyeScaleY;

      this.parts.mouth.scale.set(0.85 + mouthOpen * 1.65, 0.9 + mouthOpen * 0.35, 1);
      this.parts.core.rotation.y = time * 1.8;
      this.parts.hoverBase.scale.setScalar(0.95 + Math.sin(time * 3.5) * 0.06);
    }
  }

  dispose() {
    this.unregisterMixer?.();
  }
}
