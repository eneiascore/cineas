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
    this.activePlayback = null;
    this.muted = false;
    this.hasAudio = false;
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

  /**
   * Carrega e decodifica os arquivos de áudio das cenas (`.wav` do Gemini TTS ou `.mp3`).
   * Projetos sem TTS rodado seguem normalmente sem erros (`hasAudio = false`).
   */
  async loadClips(cenas, assetLoader) {
    this.stopAll();
    this.clips = [];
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
    this.hasAudio = this.clips.length > 0;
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
   * Sincroniza reprodução com Play, Pause e Scrubbing da Timeline.
   */
  syncPlayback(timeInSeconds, isPlaying) {
    if (this.renderMode || !this.hasAudio) return;

    if (!isPlaying) {
      this.stopAll();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const targetClip = this.clips.find(
      (c) => timeInSeconds >= c.playStart && timeInSeconds < c.playEnd - 0.03
    );
    if (!targetClip) {
      this.stopAll();
      return;
    }

    if (this.activePlayback && this.activePlayback.clipId === targetClip.id) {
      const elapsed = ctx.currentTime - this.activePlayback.startedAtCtxTime;
      const expectedTimelineTime = this.activePlayback.startedAtTimelineTime + elapsed;
      const drift = Math.abs(expectedTimelineTime - timeInSeconds);
      if (drift < 0.14) {
        return;
      }
    }

    this._startClipAt(targetClip, timeInSeconds);
  }

  _startClipAt(clip, timelineTime) {
    this.stopAll();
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
    if (this.activePlayback) {
      try {
        this.activePlayback.source.onended = null;
        this.activePlayback.source.stop();
        this.activePlayback.source.disconnect();
      } catch {
        // Ignora caso o AudioBufferSourceNode já tenha encerrado.
      }
      this.activePlayback = null;
    }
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
