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
        handle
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

    // 3. Registra sincronização determinística mestre na Timeline.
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
    const rimIntensity = lerp(prev.palette.intensidadeRim, active.palette.intensidadeRim, blend);

    this.engine.setAtmosphere({
      bgColor: this._bgColor,
      accentColor: this._accentColor,
      ambientColor: this._ambientColor,
      fogDensity,
      ambientIntensity,
      keyIntensity,
      rimIntensity
    });

    // 2. Direção determinística do CharacterRig.
    if (this.characterRig) {
      this.characterRig.setAccentColor(this._accentColor);
      this.characterRig.syncAtTime(time);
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
        cenas: this.roteiro?.cenas || []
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

    // 4. Overlay 2D in-canvas (badge de beat + legenda sincronizada para WebM e Render Pro).
    this._renderOverlay(time, active);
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

  _renderOverlay(time, active) {
    const { cena, index } = active;
    const segDur = Math.max(0.001, cena.fim - cena.inicio);
    const localT = clamp(time - cena.inicio, 0, segDur);
    const fadeIn = index === 0 ? 1 : smootherstep(0, 0.42, localT);
    const fadeOut =
      index === this.sceneEntries.length - 1
        ? 1
        : 1 - smootherstep(segDur - 0.36, segDur, localT);
    const alpha = Math.min(fadeIn, fadeOut);
    const slideY = (1 - fadeIn) * 16 - (1 - fadeOut) * 10;
    const sceneProgress = clamp(localT / segDur, 0, 1);
    const accentHex = `#${this._accentColor.getHexString()}`;

    const key = `${cena.id}|${alpha.toFixed(3)}|${sceneProgress.toFixed(3)}|${accentHex}`;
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

    // Pill superior indicando o Beat narrativo + Módulo + Take.
    const beatLabel = BEAT_LABELS[cena.beat] || String(cena.beat || 'STORY').toUpperCase();
    const headerText = `${beatLabel}  •  ${(cena.modulo || '').toUpperCase()}  •  ${(cena.take || '').toUpperCase()}`;

    ctx.save();
    ctx.globalAlpha = 0.35 + alpha * 0.65;
    ctx.font = '700 24px "Inter", "Segoe UI", system-ui, sans-serif';
    const textW = ctx.measureText(headerText).width;
    const pillW = textW + 78;
    const pillH = 54;
    const pillX = (VIDEO_WIDTH - pillW) / 2;
    const pillY = 86;

    this._roundRect(ctx, pillX, pillY, pillW, pillH, 27);
    ctx.fillStyle = 'rgba(10, 15, 30, 0.74)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(pillX + 30, pillY + pillH / 2, 7, 0, Math.PI * 2);
    ctx.fillStyle = accentHex;
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(headerText, pillX + 50, pillY + pillH / 2 + 1);
    ctx.restore();

    // Legenda ancorada no terço inferior (respeitando margem segura inferior de 200px para Reels/TikTok).
    if (cena.fala) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(0, slideY);

      const boxW = 940;
      const boxX = (VIDEO_WIDTH - boxW) / 2;
      const padX = 44;
      const padY = 26;
      const lineH = 50;
      const bottomSafeMargin = 200;

      ctx.font = '700 38px "Inter", "Segoe UI", system-ui, sans-serif';
      const lines = this._wrapText(ctx, cena.fala, boxW - padX * 2);
      const boxH = lines.length * lineH + padY * 2 + 16;
      const boxY = VIDEO_HEIGHT - bottomSafeMargin - boxH;

      this._roundRect(ctx, boxX, boxY, boxW, boxH, 26);
      ctx.fillStyle = 'rgba(8, 12, 24, 0.80)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.stroke();

      // Barra de progresso do beat atual.
      this._roundRect(ctx, boxX + 44, boxY + 16, boxW - 88, 5, 3);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fill();
      const fillW = (boxW - 88) * sceneProgress;
      if (fillW > 4) {
        this._roundRect(ctx, boxX + 44, boxY + 16, fillW, 5, 3);
        ctx.fillStyle = accentHex;
        ctx.fill();
      }

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const startY = boxY + padY + 34;
      for (let l = 0; l < lines.length; l++) {
        ctx.fillText(lines[l], VIDEO_WIDTH / 2, startY + l * lineH);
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

  dispose() {
    this._unregisterSync?.();
    this.characterRig?.dispose();
  }
}
