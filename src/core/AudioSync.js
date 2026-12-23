const ENVELOPE_FPS = 60;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Sincronizador determinístico de áudio (Web Audio API: AudioContext + AudioBuffer + AnalyserNode).
 * - Carrega os arquivos `.wav` (ou `.mp3`) definidos nas cenas do `roteiro.json` do projeto ativo.
 * - Sincroniza Play, Pause e Scrubbing com a `Timeline.js` a partir do offset exato.
 * - Silencia automaticamente ao pausar ou no modo headless (`?mode=render`).
 * - Expõe `getAmplitudeAt(timeInSeconds)` com RMS pré-analisado do `AudioBuffer` (100% determinístico
 *   para lip-sync em tempo real, scrubbing e render frame a frame).
 */
export class AudioSync {
  constructor({ renderMode = false } = {}) {
    this.renderMode = renderMode;
    this.ctx = null;
    this.masterGain = null;
    this.analyser = null;
    this.analyserData = null;
    this.mediaStreamDest = null;

    this.clips = [];
    this.sfxEvents = [];
    this.ambienceTracks = [];
    this.activePlayback = null;
    this.activeSfxSources = new Set();
    this.activeAmbience = null;
    this.lastSyncTime = -1;
    this.firedBeatIds = new Set();
    this.muted = false;
    this.hasAudio = false;
    this._sfxBufferCache = new Map();
  }

  ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !this.renderMode) {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 1;

    // AnalyserNode integrado ao grafo de áudio (disponível para telemetria/visualizadores em tempo real).
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.65;
    this.analyserData = new Uint8Array(this.analyser.frequencyBinCount);

    this.masterGain.connect(this.analyser);

    if (!this.renderMode) {
      this.analyser.connect(this.ctx.destination);
    }

    if (typeof this.ctx.createMediaStreamDestination === 'function') {
      this.mediaStreamDest = this.ctx.createMediaStreamDestination();
      this.analyser.connect(this.mediaStreamDest);
    }

    return this.ctx;
  }

  async _resolveAndDecodeSfx(file, assetLoader, ctx) {
    if (!file) return null;
    const clean = String(file).replace(/^\.?\//, '');
    const cacheKey = `${assetLoader.projectName}:${clean}`;
    if (this._sfxBufferCache.has(cacheKey)) {
      return this._sfxBufferCache.get(cacheKey);
    }

    const projectUrl = assetLoader.getProjectAssetUrl('assets/sfx', clean);
    const globalUrl = `/assets/sfx/${encodeURIComponent(clean)}`;

    for (const url of [projectUrl, globalUrl]) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const arrBuf = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
        this._sfxBufferCache.set(cacheKey, decoded);
        return decoded;
      } catch {
        // Tenta próximo fallback
      }
    }

    console.warn(`[AudioSync] SFX/ambiência não encontrado: "${clean}" (nem no projeto nem em assets/sfx/).`);
    return null;
  }

  /**
   * Carrega e decodifica os arquivos de áudio das cenas (`.wav` do Gemini TTS ou `.mp3`),
   * além de SFX pontuais (`beats[].sfx`) e ambiências contínuas (`cena.ambience`).
   */
  async loadClips(cenas, assetLoader) {
    this.stopAll();
    this.clips = [];
    this.sfxEvents = [];
    this.ambienceTracks = [];
    this.firedBeatIds.clear();
    this.lastSyncTime = -1;
    this.hasAudio = false;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const loads = (cenas || []).map(async (cena) => {
      if (!cena.audio) return null;
      const asset = await assetLoader.loadAudio(cena.audio);
      if (!asset?.loaded || !asset.buffer) return null;

      try {
        const audioBuffer = await ctx.decodeAudioData(asset.buffer.slice(0));
        const envelope = this._precomputeRmsEnvelope(audioBuffer);
        const delay = Number(cena.audioDelay ?? 0.08);
        const playStart = Number(cena.inicio || 0) + delay;
        const playEnd = Math.min(
          Number(cena.fim || playStart + audioBuffer.duration),
          playStart + audioBuffer.duration
        );

        return {
          id: cena.id,
          sceneStart: Number(cena.inicio || 0),
          sceneEnd: Number(cena.fim || 0),
          playStart,
          playEnd,
          duration: audioBuffer.duration,
          buffer: audioBuffer,
          envelope
        };
      } catch (error) {
        console.warn(`[AudioSync] Falha ao decodificar áudio "${cena.audio}":`, error?.message || error);
        return null;
      }
    });

    const results = await Promise.all(loads);
    this.clips = results.filter(Boolean).sort((a, b) => a.playStart - b.playStart);

    // Carrega SFX pontuais declarados em `cena.beats[].sfx`
    const sfxPromises = [];
    const ambPromises = [];

    for (const cena of cenas || []) {
      const sceneStart = Number(cena.inicio || 0);
      const sceneEnd = Number(cena.fim || sceneStart + 5);

      if (Array.isArray(cena.beats)) {
        cena.beats.forEach((beat, bIdx) => {
          if (!beat?.sfx?.file) return;
          const at = Math.max(0, Number(beat.at ?? 0));
          const globalTime = sceneStart + at;
          const gain = clamp(Number(beat.sfx.gain ?? 0.45), 0, 2);
          const id = `${cena.id}:beat:${bIdx}:${beat.sfx.file}`;
          sfxPromises.push(
            this._resolveAndDecodeSfx(beat.sfx.file, assetLoader, ctx).then((buffer) =>
              buffer ? { id, globalTime, gain, buffer } : null
            )
          );
        });
      }

      if (cena.ambience?.file) {
        const amb = cena.ambience;
        const gain = clamp(Number(amb.gain ?? 0.18), 0, 1.5);
        const fadeIn = Math.max(0, Number(amb.fadeIn ?? 0.4));
        const fadeOutAt = amb.fadeOutAt != null ? Math.max(0, Number(amb.fadeOutAt)) : null;
        const fadeOutDuration = Math.max(0.05, Number(amb.fadeOutDuration ?? 0.25));
        const effectiveEnd =
          fadeOutAt != null ? Math.min(sceneEnd, sceneStart + fadeOutAt + fadeOutDuration) : sceneEnd;

        ambPromises.push(
          this._resolveAndDecodeSfx(amb.file, assetLoader, ctx).then((buffer) =>
            buffer
              ? {
                  id: `${cena.id}:amb:${amb.file}`,
                  sceneStart,
                  sceneEnd,
                  effectiveEnd,
                  gain,
                  fadeIn,
                  fadeOutAt,
                  fadeOutDuration,
                  buffer
                }
              : null
          )
        );
      }
    }

    const [sfxLoaded, ambLoaded] = await Promise.all([
      Promise.all(sfxPromises),
      Promise.all(ambPromises)
    ]);
    this.sfxEvents = sfxLoaded.filter(Boolean).sort((a, b) => a.globalTime - b.globalTime);
    this.ambienceTracks = ambLoaded.filter(Boolean).sort((a, b) => a.sceneStart - b.sceneStart);

    this.hasAudio =
      this.clips.length > 0 || this.sfxEvents.length > 0 || this.ambienceTracks.length > 0;
  }

  /**
   * Pré-analisa o RMS do `AudioBuffer` em 60 amostras/s para retorno 100% determinístico em `getAmplitudeAt(t)`.
   */
  _precomputeRmsEnvelope(audioBuffer) {
    const channelData = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    const step = Math.max(1, Math.floor(sampleRate / ENVELOPE_FPS));
    const numFrames = Math.max(1, Math.ceil(channelData.length / step));
    const raw = new Float32Array(numFrames);

    let peak = 0.001;
    for (let i = 0; i < numFrames; i++) {
      const start = i * step;
      const end = Math.min(channelData.length, start + step);
      let sumSq = 0;
      for (let j = start; j < end; j++) {
        const sample = channelData[j];
        sumSq += sample * sample;
      }
      const rms = Math.sqrt(sumSq / Math.max(1, end - start));
      raw[i] = rms;
      if (rms > peak) peak = rms;
    }

    const out = new Float32Array(numFrames);
    let smooth = 0;
    for (let i = 0; i < numFrames; i++) {
      let norm = raw[i] / (peak * 0.72);
      if (norm < 0.07) norm = 0;
      norm = clamp(Math.pow(clamp(norm, 0, 1.25), 0.78), 0, 1);
      smooth = norm > smooth ? smooth * 0.35 + norm * 0.65 : smooth * 0.62 + norm * 0.38;
      out[i] = clamp(smooth, 0, 1);
    }

    return out;
  }

  /**
   * Retorna os limites exatos de fala ativa (`speechStart`, `speechEnd`) do áudio da cena,
   * detectados a partir do envelope RMS pré-calculado (100% determinístico).
   */
  getClipSpeechBounds(sceneId) {
    const clip = this.clips.find((c) => c.id === sceneId);
    if (!clip || !clip.envelope || clip.envelope.length === 0) return null;

    let firstIdx = 0;
    let lastIdx = clip.envelope.length - 1;
    for (let i = 0; i < clip.envelope.length; i++) {
      if (clip.envelope[i] > 0.05) {
        firstIdx = i;
        break;
      }
    }
    for (let i = clip.envelope.length - 1; i >= firstIdx; i--) {
      if (clip.envelope[i] > 0.05) {
        lastIdx = i;
        break;
      }
    }

    const speechStart = clip.playStart + firstIdx / ENVELOPE_FPS;
    const speechEnd = Math.min(clip.playEnd, clip.playStart + (lastIdx + 1) / ENVELOPE_FPS);
    return {
      playStart: clip.playStart,
      playEnd: clip.playEnd,
      speechStart,
      speechEnd: Math.max(speechStart + 0.1, speechEnd)
    };
  }

  /**
   * Retorna a amplitude RMS pré-analisada (0..1) no instante exato `timeInSeconds`,
   * ou `null` quando a cena não possui áudio carregado (permitindo fallback limpo no CharacterRig).
   */
  getAmplitudeAt(timeInSeconds) {
    if (!this.hasAudio) return null;

    let clipInScene = null;
    for (const clip of this.clips) {
      if (timeInSeconds >= clip.sceneStart && timeInSeconds <= clip.sceneEnd + 0.001) {
        clipInScene = clip;
        break;
      }
    }

    if (!clipInScene) return null;

    const localAudioTime = timeInSeconds - clipInScene.playStart;
    if (localAudioTime < 0 || localAudioTime > clipInScene.duration) {
      return 0;
    }

    const idxFloat = localAudioTime * ENVELOPE_FPS;
    const idx0 = Math.floor(idxFloat);
    const idx1 = Math.min(clipInScene.envelope.length - 1, idx0 + 1);
    const frac = idxFloat - idx0;

    if (idx0 < 0 || idx0 >= clipInScene.envelope.length) return 0;
    return clipInScene.envelope[idx0] * (1 - frac) + clipInScene.envelope[idx1] * frac;
  }

  /**
   * Leitura instantânea do AnalyserNode em tempo real (opcional para medidores na UI).
   */
  getLiveAnalyserLevel() {
    if (!this.analyser || !this.analyserData || !this.activePlayback) return 0;
    this.analyser.getByteTimeDomainData(this.analyserData);
    let sumSq = 0;
    for (let i = 0; i < this.analyserData.length; i++) {
      const v = (this.analyserData[i] - 128) / 128;
      sumSq += v * v;
    }
    return clamp(Math.sqrt(sumSq / this.analyserData.length) * 2.5, 0, 1);
  }

  /**
   * Sincroniza reprodução de voz, SFX pontuais (`beats[].sfx`) e ambiências (`ambience`)
   * com Play, Pause e Scrubbing da Timeline.
   */
  syncPlayback(timeInSeconds, isPlaying) {
    if (this.renderMode || !this.hasAudio) return;

    if (!isPlaying) {
      this.stopAll();
      this.lastSyncTime = timeInSeconds;
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    // Se houve scrub/salto para trás ou salto grande para frente, reseta o controle de beats disparados.
    const jumped =
      this.lastSyncTime < 0 ||
      timeInSeconds < this.lastSyncTime - 0.02 ||
      timeInSeconds - this.lastSyncTime > 0.45;
    if (jumped) {
      this.firedBeatIds.clear();
      for (const ev of this.sfxEvents) {
        if (ev.globalTime < timeInSeconds - 0.05) {
          this.firedBeatIds.add(ev.id);
        }
      }
    }

    // 1. Disparo único por passagem para SFX pontuais (`beats[].sfx`).
    for (const ev of this.sfxEvents) {
      if (this.firedBeatIds.has(ev.id)) continue;
      const crossedForward =
        this.lastSyncTime >= 0 &&
        this.lastSyncTime < ev.globalTime &&
        timeInSeconds >= ev.globalTime;
      const nearStart =
        jumped && timeInSeconds >= ev.globalTime && timeInSeconds <= ev.globalTime + 0.08;

      if (crossedForward || nearStart) {
        this.firedBeatIds.add(ev.id);
        this._triggerSfx(ev);
      }
    }

    // 2. Ambiência contínua em loop com fadeIn e fadeOut determinísticos.
    this._syncAmbience(timeInSeconds, ctx);

    // 3. Voz principal (narração da cena).
    const targetClip = this.clips.find(
      (c) => timeInSeconds >= c.playStart && timeInSeconds < c.playEnd - 0.03
    );
    if (!targetClip) {
      this._stopVoiceOnly();
    } else if (this.activePlayback && this.activePlayback.clipId === targetClip.id) {
      const elapsed = ctx.currentTime - this.activePlayback.startedAtCtxTime;
      const expectedTimelineTime = this.activePlayback.startedAtTimelineTime + elapsed;
      const drift = Math.abs(expectedTimelineTime - timeInSeconds);
      if (drift >= 0.14) {
        this._startClipAt(targetClip, timeInSeconds);
      }
    } else {
      this._startClipAt(targetClip, timeInSeconds);
    }

    this.lastSyncTime = timeInSeconds;
  }

  _triggerSfx(ev) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const source = ctx.createBufferSource();
    source.buffer = ev.buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = ev.gain;
    source.connect(gainNode);
    gainNode.connect(this.masterGain);

    const handle = { source, gainNode };
    this.activeSfxSources.add(handle);
    source.onended = () => {
      this.activeSfxSources.delete(handle);
      try {
        source.disconnect();
        gainNode.disconnect();
      } catch {
        // Ignora desconexão duplicada
      }
    };
    source.start(0);
  }

  _syncAmbience(timeInSeconds, ctx) {
    const target = this.ambienceTracks.find(
      (a) => timeInSeconds >= a.sceneStart && timeInSeconds < a.effectiveEnd
    );

    if (!target) {
      this._stopAmbience();
      return;
    }

    const localTime = Math.max(0, timeInSeconds - target.sceneStart);
    let env = 1.0;
    if (target.fadeIn > 0 && localTime < target.fadeIn) {
      env *= clamp(localTime / target.fadeIn, 0, 1);
    }
    if (target.fadeOutAt != null && localTime >= target.fadeOutAt) {
      const outProgress = clamp((localTime - target.fadeOutAt) / target.fadeOutDuration, 0, 1);
      env *= 1 - outProgress;
    }
    const desiredGain = target.gain * env;

    if (!this.activeAmbience || this.activeAmbience.trackId !== target.id) {
      this._stopAmbience();
      const source = ctx.createBufferSource();
      source.buffer = target.buffer;
      source.loop = true;
      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(desiredGain, ctx.currentTime);
      source.connect(gainNode);
      gainNode.connect(this.masterGain);
      const offset = localTime % Math.max(0.1, target.buffer.duration);
      source.start(0, offset);
      this.activeAmbience = { trackId: target.id, source, gainNode };
    } else {
      this.activeAmbience.gainNode.gain.setTargetAtTime(desiredGain, ctx.currentTime, 0.03);
    }
  }

  _stopVoiceOnly() {
    if (this.activePlayback) {
      try {
        this.activePlayback.source.onended = null;
        this.activePlayback.source.stop();
        this.activePlayback.source.disconnect();
      } catch {
        // Ignora caso já tenha encerrado.
      }
      this.activePlayback = null;
    }
  }

  _stopAmbience() {
    if (this.activeAmbience) {
      try {
        this.activeAmbience.source.stop();
        this.activeAmbience.source.disconnect();
        this.activeAmbience.gainNode.disconnect();
      } catch {
        // Ignora
      }
      this.activeAmbience = null;
    }
  }

  _startClipAt(clip, timelineTime) {
    this._stopVoiceOnly();
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const offset = clamp(timelineTime - clip.playStart, 0, Math.max(0, clip.duration - 0.02));
    const remaining = Math.max(0, clip.duration - offset);
    if (remaining <= 0.02) return;

    const source = ctx.createBufferSource();
    source.buffer = clip.buffer;
    source.connect(this.masterGain);

    const record = {
      clipId: clip.id,
      source,
      startedAtCtxTime: ctx.currentTime,
      startedAtTimelineTime: timelineTime
    };

    source.onended = () => {
      if (this.activePlayback === record) {
        this.activePlayback = null;
      }
    };

    source.start(0, offset, remaining);
    this.activePlayback = record;
  }

  stopAll() {
    this._stopVoiceOnly();
    this._stopAmbience();
    for (const handle of this.activeSfxSources) {
      try {
        handle.source.onended = null;
        handle.source.stop();
        handle.source.disconnect();
        handle.gainNode.disconnect();
      } catch {
        // Ignora
      }
    }
    this.activeSfxSources.clear();
  }

  isMuted() {
    return this.muted;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : 1, this.ctx.currentTime);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  getRecordingStream() {
    this.ensureContext();
    return this.mediaStreamDest?.stream || null;
  }

  dispose() {
    this.stopAll();
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
