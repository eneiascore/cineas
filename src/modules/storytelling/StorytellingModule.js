import * as THREE from 'three';
import { VIDEO_WIDTH, VIDEO_HEIGHT } from '../../core/Engine.js';
import { CharacterRig } from '../../actors/CharacterRig.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function smootherstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

const BEAT_LABELS = {
  gancho: 'GANCHO',
  conflito: 'CONFLITO',
  virada: 'VIRADA',
  resolucao: 'RESOLUÇÃO'
};

const DEFAULT_PALETTE = {
  gancho: {
    corFundo: '#070e1f',
    corDestaque: '#38bdf8',
    corAmbiente: '#93c5fd',
    fogDensidade: 0.038,
    intensidadeAmbient: 0.58,
    intensidadeKey: 2.35,
    intensidadeRim: 56
  },
  conflito: {
    corFundo: '#1b0918',
    corDestaque: '#f43f5e',
    corAmbiente: '#fda4af',
    fogDensidade: 0.068,
    intensidadeAmbient: 0.42,
    intensidadeKey: 1.85,
    intensidadeRim: 68
  },
  virada: {
    corFundo: '#100a28',
    corDestaque: '#a855f7',
    corAmbiente: '#d8b4fe',
    fogDensidade: 0.044,
    intensidadeAmbient: 0.55,
    intensidadeKey: 2.5,
    intensidadeRim: 64
  },
  resolucao: {
    corFundo: '#051a17',
    corDestaque: '#10b981',
    corAmbiente: '#6ee7b7',
    fogDensidade: 0.032,
    intensidadeAmbient: 0.68,
    intensidadeKey: 2.65,
    intensidadeRim: 58
  }
};

/**
 * StorytellingModule (Prioridade Máxima):
 * Orquestrador narrativo global que lê `contextoNarrativo` e `beats`, controla a evolução
 * contínua de cor de fundo, luzes (`ambient`, `key`, `rim`) e `fog`, dirige `CharacterRig`
 * e `Director`, e delega a montagem de cada cena aos módulos registrados (`motion`, `showcase`, etc.).
 */
export class StorytellingModule {
  constructor(context) {
    this.context = context;
    this.engine = context.engine;
    this.timeline = context.timeline;
    this.director = context.director;
    this.assetLoader = context.assetLoader;
    this.audioSync = context.audioSync || null;
    this.registry = context.registry;

    this.roteiro = null;
    this.sceneEntries = [];
    this.beatTimeline = [];
    this.characterRig = null;
    this.environmentHandle = null;
    this.captionRenderKey = '';

    this._bgColor = new THREE.Color();
    this._accentColor = new THREE.Color();
    this._ambientColor = new THREE.Color();
    this._tmpColorA = new THREE.Color();
    this._tmpColorB = new THREE.Color();

    this._unregisterSync = null;
  }

  async loadScript(roteiro) {
    this.roteiro = roteiro;
    const cenas = roteiro.cenas || [];
    if (cenas.length === 0) {
      throw new Error('[StorytellingModule] O roteiro precisa conter ao menos uma cena em "cenas".');
    }

    this._buildOverlayGraphics();

    const firstPalette = this._getBeatPalette(cenas[0].beat);

    // 1. Carrega e decodifica narrações (.wav / .mp3) das cenas via AudioSync.
    if (this.audioSync) {
      await this.audioSync.loadClips(cenas, this.assetLoader);
    }

    // 2. Inicializa o ator/personagem (busca .js da CLI -> .glb -> avatar procedural fallback).
    const charCfg = roteiro.contextoNarrativo?.personagem || {};
    this.characterRig = new CharacterRig({
      assetLoader: this.assetLoader,
      timeline: this.timeline,
      audioSync: this.audioSync
    });
    await this.characterRig.init({
      modelName: charCfg.modelo || null,
      modelUrl: charCfg.src || null,
      accentColor: firstPalette.corDestaque
    });
    this.engine.scene.add(this.characterRig.root);

    // 2b. Carrega cenário 3D persistente opcional do projeto (`contextoNarrativo.cenario.modelo`).
    const envCfg = roteiro.contextoNarrativo?.cenario || null;
    if (envCfg?.modelo) {
      const envLoaded = await this.assetLoader.loadModel(envCfg.modelo, {
        accentColor: firstPalette.corDestaque
      });
      if (envLoaded && !envLoaded.isFallback && envLoaded.group) {
        this.environmentHandle = {
          group: envLoaded.group,
          controls: envLoaded.controls || null
        };
        if (Array.isArray(envCfg.posicao)) {
          envLoaded.group.position.set(envCfg.posicao[0], envCfg.posicao[1], envCfg.posicao[2]);
        }
        if (typeof envCfg.escala === 'number') {
          envLoaded.group.scale.setScalar(envCfg.escala);
        }
        this.engine.scene.add(envLoaded.group);
        this.environmentHandle.controls?.setAccentColor?.(firstPalette.corDestaque);
      }
    }

    // 3. Configura cues do personagem, takes do Director e delega cada cena à especialização.
    const characterCues = [];
    this.director.clearShots();
    this.director.setCameraPresets(roteiro.contextoNarrativo?.cameraPresets || {});

    for (let i = 0; i < cenas.length; i++) {
      const cena = cenas[i];
      const palette = this._getBeatPalette(cena.beat);

      // Resolve o módulo especialista via ModuleRegistry (Open/Closed Principle).
      const moduleName = cena.modulo || 'motion';
      const specialist = this.registry.resolve(moduleName, this.context);
      const handle = await specialist.buildScene(cena, {
        accentColor: palette.corDestaque,
        beatPalette: palette,
        sceneIndex: i,
        totalScenes: cenas.length
      });

      // Micro-offset vertical de 3mm por cena evita Z-fighting entre pisos durante o crossfade.
      handle.group.position.y = i * 0.003;
      handle.group.visible = i === 0;
      this.engine.scene.add(handle.group);

      this.sceneEntries.push({
        index: i,
        cena,
        palette,
        handle,
        wordTimings: this._buildWordTimings(cena)
      });

      // Posição harmoniosa do personagem por módulo/beat para composição vertical 9:16,
      // mantendo cabeça e boca no terço superior/central e terço inferior livre para legendas.
      const defaultCharPos =
        moduleName === 'showcase'
          ? [-0.9, -0.96, 0.72]
          : [-0.82, -0.92, 0.95];

      characterCues.push({
        start: cena.inicio,
        end: cena.fim,
        pose: cena.personagem?.pose || 'apresentacao',
        boca: cena.personagem?.boca ?? 0.8,
        position: cena.personagem?.posicao || defaultCharPos,
        rotationY: cena.personagem?.rotacaoY ?? (moduleName === 'showcase' ? 0.4 : 0.28),
        scale: cena.personagem?.escala ?? 1.0
      });

      // Agenda Take cinematográfico no Director com lookAt mais baixo para subir o sujeito no quadro.
      const isShowcase = moduleName === 'showcase';
      this.director.scheduleShot({
        id: cena.id,
        take: cena.take || 'dollyIn',
        start: cena.inicio,
        end: cena.fim,
        anchor: cena.camera?.lookAt || (isShowcase ? [0.05, 0.12, 0] : [0, 0.16, 0]),
        distance: cena.camera?.distance ?? (isShowcase ? 6.8 : 7.0),
        elevation: cena.camera?.elevation ?? (isShowcase ? 0.96 : 1.08),
        fov: cena.camera?.fov ?? (isShowcase ? 41 : 42),
        params: cena.takeParams || {}
      });
    }

    this.characterRig.setNarrativeCues(characterCues);

    // 3b. Compila linha do tempo global de `beats` declarativos (câmera + FX) de todas as cenas.
    this.beatTimeline = [];
    for (let i = 0; i < cenas.length; i++) {
      const cena = cenas[i];
      if (!Array.isArray(cena.beats)) continue;
      const sceneStart = Number(cena.inicio || 0);
      const sceneEnd = Number(cena.fim || sceneStart + 5);
      for (const beat of cena.beats) {
        if (!beat) continue;
        const globalAt = sceneStart + Math.max(0, Number(beat.at ?? 0));
        this.beatTimeline.push({
          sceneIndex: i,
          sceneId: cena.id,
          sceneStart,
          sceneEnd,
          at: Number(beat.at ?? 0),
          globalAt,
          camera: beat.camera || null,
          fx: beat.fx || null,
          sfx: beat.sfx || null,
          gesto: beat.gesto || beat.gesture || null
        });
      }
    }
    this.beatTimeline.sort((a, b) => a.globalAt - b.globalAt);
    this.director.setBeats(this.beatTimeline);

    // 4. Registra sincronização determinística mestre na Timeline.
    this._unregisterSync = this.timeline.registerSyncHandler((time, state) => {
      this.syncAtTime(time, state?.isPlaying ?? false);
    });

    // Sincroniza estado inicial no Frame 0.
    this.syncAtTime(0, false);
  }

  _getBeatPalette(beat) {
    const custom = this.roteiro?.contextoNarrativo?.paleta?.[beat];
    const fallback = DEFAULT_PALETTE[beat] || DEFAULT_PALETTE.gancho;
    return { ...fallback, ...(custom || {}) };
  }

  _findActiveEntry(time) {
    for (let i = 0; i < this.sceneEntries.length; i++) {
      const entry = this.sceneEntries[i];
      const isLast = i === this.sceneEntries.length - 1;
      if (time >= entry.cena.inicio && (time < entry.cena.fim || (isLast && time <= entry.cena.fim + 0.001))) {
        return entry;
      }
    }
    return this.sceneEntries[0] || null;
  }

  /**
   * Retorna metadados narrativos exatos para o instante `time` (consumido pela HUD).
   */
  getNarrativeStateAtTime(time) {
    const active = this._findActiveEntry(time);
    if (!active) return null;

    const { cena, palette, index } = active;
    return {
      sceneIndex: index,
      totalScenes: this.sceneEntries.length,
      sceneId: cena.id,
      beat: cena.beat,
      beatLabel: BEAT_LABELS[cena.beat] || String(cena.beat || '').toUpperCase(),
      modulo: cena.modulo,
      take: cena.take,
      fala: cena.fala || '',
      pose: cena.personagem?.pose || 'idle',
      boca: cena.personagem?.boca ?? 0,
      corDestaque: palette.corDestaque,
      tema: this.roteiro?.contextoNarrativo?.tema || ''
    };
  }

  /**
   * Reconstrói 100% deterministicamente atmosfera narrativa, iluminação, fog,
   * visibilidade/estado dos módulos especialistas, personagem e legenda em `time`.
   */
  syncAtTime(time, isPlaying = false) {
    const active = this._findActiveEntry(time);
    if (!active) return;

    this.audioSync?.syncPlayback(time, isPlaying);

    const prev = active.index > 0 ? this.sceneEntries[active.index - 1] : active;
    // Transição atmosférica contínua e longa (1.15s) para fundir cores, luzes e fog organicamente.
    const blend =
      active.index === 0
        ? 1
        : smootherstep(active.cena.inicio - 0.15, active.cena.inicio + 1.0, time);

    // 1. Evolução contínua de fundo, luzes (ambient, key, rim) e fog entre beats.
    this._tmpColorA.set(prev.palette.corFundo);
    this._tmpColorB.set(active.palette.corFundo);
    this._bgColor.copy(this._tmpColorA).lerp(this._tmpColorB, blend);

    this._tmpColorA.set(prev.palette.corDestaque);
    this._tmpColorB.set(active.palette.corDestaque);
    this._accentColor.copy(this._tmpColorA).lerp(this._tmpColorB, blend);

    this._tmpColorA.set(prev.palette.corAmbiente);
    this._tmpColorB.set(active.palette.corAmbiente);
    this._ambientColor.copy(this._tmpColorA).lerp(this._tmpColorB, blend);

    const fogDensity = lerp(prev.palette.fogDensidade, active.palette.fogDensidade, blend);
    const ambientIntensity = lerp(prev.palette.intensidadeAmbient, active.palette.intensidadeAmbient, blend);
    const keyIntensity = lerp(prev.palette.intensidadeKey, active.palette.intensidadeKey, blend);
    let rimIntensity = lerp(prev.palette.intensidadeRim, active.palette.intensidadeRim, blend);

    // 1b. Avalia FX declarativos de `beats` (`rippleTransition`, `lightShift`, `flash`, `freeze`/`unfreeze`, `highlight`).
    const beatState = this._evaluateBeatFxAtTime(time);
    if (beatState.lightTint && beatState.lightShiftWeight > 0) {
      this._tmpColorA.set(beatState.lightTint);
      this._accentColor.lerp(this._tmpColorA, beatState.lightShiftWeight);
      rimIntensity += beatState.rimBoost * beatState.lightShiftWeight;
    }
    if (beatState.highlightPulse > 0) {
      rimIntensity += beatState.highlightPulse * 24;
    }

    this.engine.setAtmosphere({
      bgColor: this._bgColor,
      accentColor: this._accentColor,
      ambientColor: this._ambientColor,
      fogDensity,
      ambientIntensity,
      keyIntensity,
      rimIntensity
    });

    // 2. Direção determinística do CharacterRig (incluindo estado de gestos via beats).
    if (this.characterRig) {
      this.characterRig.setAccentColor(this._accentColor);
      this.characterRig.syncAtTime(time, beatState);
    }

    // 2b. Sincronização determinística do cenário 3D persistente (se definido no roteiro).
    if (this.environmentHandle?.controls) {
      const envDur = Math.max(0.001, active.cena.fim - active.cena.inicio);
      const envLocalTime = clamp(time - active.cena.inicio, 0, envDur);
      this.environmentHandle.controls.setAccentColor?.(this._accentColor);
      this.environmentHandle.controls.updateAtTime?.(time, {
        sceneIndex: active.index,
        sceneId: active.cena.id,
        beat: active.cena.beat,
        localTime: envLocalTime,
        duration: envDur,
        progress: clamp(envLocalTime / envDur, 0, 1),
        cenas: this.roteiro?.cenas || [],
        beatState
      });
    }

    // 3. Handoff limpo de objetos (sem duplicação entre cenas), mantendo câmera, luzes e robô em cross-blend contínuo.
    const total = this.sceneEntries.length;
    for (let i = 0; i < total; i++) {
      const entry = this.sceneEntries[i];
      const isVisible = entry === active;
      entry.handle.group.visible = isVisible;

      if (isVisible) {
        const isFirst = i === 0;
        const isLast = i === total - 1;
        const start = entry.cena.inicio;
        const end = entry.cena.fim;
        const dur = Math.max(0.001, end - start);
        const localTime = clamp(time - start, 0, dur);

        const enter = isFirst ? 1 : smootherstep(0, 0.62, localTime);
        const exit = isLast ? 1 : 1 - smootherstep(dur - 0.42, dur, localTime);
        const visibility = clamp(enter * exit, 0, 1);

        entry.handle.setAccentColor?.(this._accentColor);
        entry.handle.syncAtTime?.(time, localTime, dur, {
          progress: clamp(localTime / dur, 0, 1),
          enter,
          exit,
          visibility
        });
      }
    }

    // 4. Overlay 2D in-canvas (badge de beat + legenda + FX de rippleTransition/flash).
    this._renderOverlay(time, active, beatState);
  }

  /**
   * Avalia de forma 100% determinística o estado de todos os FX declarados em `beats` no instante `time`.
   */
  _evaluateBeatFxAtTime(time) {
    const state = {
      hasFreezeBeats: false,
      frozen: false,
      freezeTime: null,
      unfreezeTime: null,
      sceneStateIndex: 0,
      lastStateSwitchTime: null,
      screenWash: null,
      flash: null,
      lightTint: null,
      lightShiftWeight: 0,
      rimBoost: 0,
      highlightPulse: 0,
      highlightTarget: null,
      highlights: {},
      gestureState: {
        hasGestures: false,
        from: 'neutro',
        to: 'neutro',
        blend: 1,
        elapsed: 0
      }
    };

    for (const b of this.beatTimeline) {
      // Avalia disparos declarativos de gesto do personagem (`beat.gesto`)
      if (b.gesto) {
        state.gestureState.hasGestures = true;
        const gName = typeof b.gesto === 'string' ? b.gesto : b.gesto.name || b.gesto.action || 'neutro';
        const gDur =
          typeof b.gesto === 'object' && b.gesto.duration != null
            ? Math.max(0.08, Number(b.gesto.duration))
            : 0.45;
        const gDt = time - b.globalAt;
        if (gDt >= 0) {
          state.gestureState.from = state.gestureState.to;
          state.gestureState.to = gName;
          state.gestureState.blend = smoothstep(0, gDur, gDt);
          state.gestureState.elapsed = gDt;
        }
      }

      if (!b.fx) continue;
      const fxList = Array.isArray(b.fx) ? b.fx : [b.fx];

      for (const fx of fxList) {
        if (!fx) continue;
        const action = fx.action || '';

        if (action === 'freeze') {
          state.hasFreezeBeats = true;
          if (state.freezeTime === null) state.freezeTime = b.globalAt;
        } else if (action === 'unfreeze') {
          state.hasFreezeBeats = true;
          if (state.unfreezeTime === null) state.unfreezeTime = b.globalAt;
        }

        const dt = time - b.globalAt;
        if (dt < 0) continue;

        if (action === 'freeze') {
          state.frozen = true;
          state.freezeTime = b.globalAt;
          if (fx.lightTint) {
            state.lightTint = fx.lightTint;
            state.lightShiftWeight = Math.max(state.lightShiftWeight, smoothstep(0, 0.35, dt) * 0.72);
          }
        } else if (action === 'unfreeze') {
          state.frozen = false;
          state.unfreezeTime = b.globalAt;
          if (fx.lightTint) {
            state.lightTint = fx.lightTint;
            state.lightShiftWeight = Math.max(state.lightShiftWeight, (1 - smoothstep(0, 0.6, dt)) * 0.5);
          }
        } else if (action === 'screenWash' || action === 'rippleTransition') {
          const dur = Math.max(0.12, Number(fx.duration ?? 0.3));
          const attack = Math.min(dur * 0.4, Math.max(0.03, Number(fx.attack ?? 0.08)));
          // Se o screenWash declara `then: "switchSceneState"`, vira a chave de estado exatamente no pico da cobertura!
          if (fx.then === 'switchSceneState' && dt >= attack) {
            state.sceneStateIndex += 1;
            state.lastStateSwitchTime = b.globalAt + attack;
          }
          if (dt <= dur) {
            const maxOpacity = clamp(Number(fx.maxOpacity ?? 0.9), 0.1, 0.98);
            let washAlpha;
            if (dt < attack) {
              // Sobe rápido (0 -> maxOpacity em ~0.08s)
              const u = clamp(dt / attack, 0, 1);
              washAlpha = maxOpacity * (u * u * (3 - 2 * u));
            } else {
              // Desce suavemente (ease-out em ~0.22s)
              const u = clamp((dt - attack) / Math.max(0.01, dur - attack), 0, 1);
              washAlpha = maxOpacity * Math.pow(1 - u, 2.1);
            }
            state.screenWash = {
              alpha: washAlpha,
              color: fx.color || fx.lightTint || '#e0f2fe'
            };
          }
        } else if (action === 'switchSceneState') {
          state.sceneStateIndex += 1;
          state.lastStateSwitchTime = b.globalAt;
        } else if (action === 'lightShift') {
          if (time < b.sceneEnd) {
            const dur = Math.max(0.1, Number(fx.duration ?? 0.4));
            state.lightTint = fx.lightTint || fx.color || '#f59e0b';
            state.lightShiftWeight = Math.max(
              state.lightShiftWeight,
              smoothstep(0, dur, dt) * clamp(Number(fx.intensity ?? 0.75), 0.1, 1)
            );
            state.rimBoost = Math.max(state.rimBoost, Number(fx.rimBoost ?? 26));
          }
        } else if (action === 'flash') {
          const dur = Math.max(0.08, Number(fx.duration ?? 0.18));
          if (dt <= dur) {
            const p = dt / dur;
            const alpha = (1 - p) * (1 - p) * clamp(Number(fx.intensity ?? 0.42), 0.05, 0.9);
            state.flash = {
              alpha,
              color: fx.color || '#ffffff'
            };
          }
        } else if (action === 'highlight') {
          const dur = Math.max(0.15, Number(fx.duration ?? 1.15));
          if (dt <= dur) {
            const p = dt / dur;
            const pulse = Math.sin(p * Math.PI) * clamp(Number(fx.intensity ?? 0.95), 0.1, 1.5);
            state.highlightPulse = Math.max(state.highlightPulse, pulse);
            if (fx.target) {
              state.highlightTarget = fx.target;
              state.highlights[fx.target] = Math.max(state.highlights[fx.target] || 0, pulse);
            }
          }
        }
      }
    }

    return state;
  }

  _buildOverlayGraphics() {
    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.width = VIDEO_WIDTH;
    this.overlayCanvas.height = VIDEO_HEIGHT;
    this.overlayCtx = this.overlayCanvas.getContext('2d');

    this.overlayTexture = new THREE.CanvasTexture(this.overlayCanvas);
    this.overlayTexture.colorSpace = THREE.SRGBColorSpace;
    this.overlayTexture.minFilter = THREE.LinearFilter;
    this.overlayTexture.magFilter = THREE.LinearFilter;

    const overlayMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(VIDEO_WIDTH, VIDEO_HEIGHT),
      new THREE.MeshBasicMaterial({
        map: this.overlayTexture,
        transparent: true,
        depthTest: false,
        depthWrite: false
      })
    );
    this.engine.overlayScene.add(overlayMesh);
  }

  _renderOverlay(time, active, beatState = null) {
    const { cena, index } = active;
    const segDur = Math.max(0.001, cena.fim - cena.inicio);
    const localT = clamp(time - cena.inicio, 0, segDur);
    const fadeIn = index === 0 ? 1 : smootherstep(0, 0.42, localT);
    const fadeOut =
      index === this.sceneEntries.length - 1
        ? 1
        : 1 - smootherstep(segDur - 0.36, segDur, localT);
    const alpha = Math.min(fadeIn, fadeOut);

    const wordState = this._getActiveWordAtTime(active, time);
    const hasOverlayFx = Boolean(beatState?.screenWash || beatState?.flash);
    const wordKey = wordState
      ? `${wordState.index}:${wordState.pop.toFixed(3)}`
      : 'none';
    const key = hasOverlayFx
      ? `fx:${time.toFixed(3)}|${wordKey}`
      : `${cena.id}|${alpha.toFixed(3)}|${wordKey}`;
    if (key === this.captionRenderKey) return;
    this.captionRenderKey = key;

    const ctx = this.overlayCtx;
    ctx.clearRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);

    // Vinheta cinematográfica superior e inferior.
    const topGrad = ctx.createLinearGradient(0, 0, 0, 300);
    topGrad.addColorStop(0, 'rgba(3, 6, 16, 0.62)');
    topGrad.addColorStop(1, 'rgba(3, 6, 16, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, VIDEO_WIDTH, 300);

    const botGrad = ctx.createLinearGradient(0, VIDEO_HEIGHT - 560, 0, VIDEO_HEIGHT);
    botGrad.addColorStop(0, 'rgba(3, 6, 16, 0)');
    botGrad.addColorStop(0.5, 'rgba(3, 6, 16, 0.54)');
    botGrad.addColorStop(1, 'rgba(3, 6, 16, 0.88)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, VIDEO_HEIGHT - 560, VIDEO_WIDTH, 560);

    // (Proibido desenhar badges/pills técnicos de debug sobre o vídeo — metadados de beat/módulo/take vivem apenas na barra superior da HUD fora do canvas.)

    // Legenda dinâmica palavra por palavra (somente a palavra falada, sem caixa de fundo nem barra de progresso).
    if (wordState?.text) {
      ctx.save();
      const popEase = 1 - Math.pow(1 - wordState.pop, 3);
      const popScale = 0.88 + popEase * 0.12 + Math.sin(wordState.pop * Math.PI) * 0.04;
      const wordAlpha = alpha * clamp(wordState.pop * 4, 0, 1);
      const captionY = VIDEO_HEIGHT - 280;

      ctx.globalAlpha = wordAlpha;
      ctx.translate(VIDEO_WIDTH / 2, captionY + (1 - popEase) * 8);
      ctx.scale(popScale, popScale);

      let fontSize = 84;
      ctx.font = `900 ${fontSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
      const maxWordW = 920;
      const measured = ctx.measureText(wordState.text).width;
      if (measured > maxWordW) {
        fontSize = Math.max(46, Math.floor((fontSize * maxWordW) / measured));
        ctx.font = `900 ${fontSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;

      // Sombra suave + contorno escuro nítido para leitura imediata sem placeholder/caixa atrás
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 6;
      ctx.lineWidth = Math.max(10, Math.round(fontSize * 0.17));
      ctx.strokeStyle = 'rgba(4, 8, 18, 0.92)';
      ctx.strokeText(wordState.text, 0, 0);

      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(wordState.text, 0, 0);

      ctx.restore();
    }

    // Efeito `screenWash`: cobertura limpa de tela cheia (sobe rápido em ~0.08s e desce com ease-out em ~0.22s).
    if (beatState?.screenWash && beatState.screenWash.alpha > 0.005) {
      ctx.save();
      ctx.globalAlpha = beatState.screenWash.alpha;
      ctx.fillStyle = beatState.screenWash.color;
      ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
      ctx.restore();
    }

    // Efeito `flash`: pulso curto de exposição/brilho sincronizado ao impacto.
    if (beatState?.flash && beatState.flash.alpha > 0.005) {
      ctx.save();
      ctx.globalAlpha = beatState.flash.alpha;
      ctx.fillStyle = beatState.flash.color;
      ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
      ctx.restore();
    }

    this.overlayTexture.needsUpdate = true;
  }

  /**
   * Gera a linha do tempo determinística palavra por palavra para a legenda dinâmica da cena.
   * Usa limites reais da fala do áudio (`AudioSync.getClipSpeechBounds`) quando disponíveis,
   * ou distribui proporcionalmente pelo peso silábico + pausas de pontuação na janela da cena.
   */
  _buildWordTimings(cena) {
    if (Array.isArray(cena.palavras) && cena.palavras.length > 0) {
      const base = Number(cena.inicio || 0);
      return cena.palavras
        .filter((p) => p && String(p.text || p.palavra || '').trim())
        .map((p) => ({
          text: String(p.text || p.palavra).trim(),
          start: base + Number(p.start ?? p.inicio ?? 0),
          end: base + Number(p.end ?? p.fim ?? 0.25)
        }));
    }

    const rawText = String(cena.fala || '').trim();
    if (!rawText) return [];

    // Remove pontuação isolada (ex.: travessão "—") para nunca aparecer sozinha como palavra
    const tokens = rawText
      .split(/\s+/)
      .map((w) => w.trim())
      .filter((w) => /[A-Za-zÀ-ÖØ-öø-ÿ0-9]/.test(w));
    if (tokens.length === 0) return [];

    const sceneStart = Number(cena.inicio || 0);
    const sceneEnd = Math.max(sceneStart + 0.1, Number(cena.fim || sceneStart + 4));
    const bounds = this.audioSync?.getClipSpeechBounds?.(cena.id) || null;
    const speechStart = bounds ? bounds.speechStart : sceneStart + Math.min(0.08, (sceneEnd - sceneStart) * 0.05);
    const speechEnd = bounds ? bounds.speechEnd : sceneEnd - Math.min(0.12, (sceneEnd - sceneStart) * 0.05);
    const totalDur = Math.max(0.15, speechEnd - speechStart);

    const weights = tokens.map((word) => {
      const letters = word.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ0-9]/g, '').length;
      let w = Math.max(2.2, letters * 0.95);
      if (/\.\.\.|…|—$/.test(word)) w += 3.2;
      else if (/[.!?]$/.test(word)) w += 2.4;
      else if (/[,;:]$/.test(word)) w += 1.3;
      return w;
    });

    const sumW = weights.reduce((acc, v) => acc + v, 0) || 1;
    let cursor = speechStart;
    return tokens.map((text, idx) => {
      const dur = (weights[idx] / sumW) * totalDur;
      const start = cursor;
      const end = idx === tokens.length - 1 ? speechEnd : cursor + dur;
      cursor = end;
      return { text, start, end };
    });
  }

  _getActiveWordAtTime(entry, time) {
    const words = entry?.wordTimings;
    if (!words || words.length === 0) return null;

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (time >= w.start && time < w.end) {
        const pop = clamp((time - w.start) / 0.09, 0, 1);
        return { index: i, text: w.text, pop };
      }
    }

    // Mantém a última palavra brevemente até o fim da cena sem piscar
    const last = words[words.length - 1];
    if (time >= last.start && time <= (entry.cena.fim ?? last.end) + 0.001) {
      const pop = clamp((time - last.start) / 0.09, 0, 1);
      return { index: words.length - 1, text: last.text, pop };
    }

    return null;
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

  dispose() {
    this._unregisterSync?.();
    this.characterRig?.dispose();
  }
}
