import gsap from 'gsap';

// Desativa compensação temporal automática para preservar determinismo absoluto.
gsap.ticker.lagSmoothing(0);

export class Timeline {
  constructor({ fps = 60, duration = 10, onRender = null } = {}) {
    this.fps = fps;
    this.duration = duration;
    this.onRender = onRender;

    this.listeners = new Set();
    this.completeListeners = new Set();
    this.syncHandlers = new Set();
    this.mixers = new Set();

    this.tl = gsap.timeline({
      paused: true,
      onUpdate: () => this._notifyUpdate(),
      onComplete: () => this._notifyComplete()
    });

    // Âncora silenciosa garante duração exata do roteiro na timeline do GSAP.
    this._anchor = { progress: 0 };
    this.tl.to(
      this._anchor,
      {
        progress: 1,
        duration: this.duration,
        ease: 'none'
      },
      0
    );
  }

  get gsapTimeline() {
    return this.tl;
  }

  /**
   * Registra um THREE.AnimationMixer para sincronização 100% determinística via setTime().
   * NUNCA utiliza mixer.update(delta).
   */
  registerMixer(mixer, { startTime = 0, timeScale = 1, clipDuration = null, loop = true } = {}) {
    const entry = { mixer, startTime, timeScale, clipDuration, loop };
    this.mixers.add(entry);
    this._syncSingleMixer(entry, this.getCurrentTime());
    return () => this.mixers.delete(entry);
  }

  /**
   * Registra um handler determinístico invocado antes do render a cada mudança de tempo.
   */
  registerSyncHandler(handler) {
    this.syncHandlers.add(handler);
    return () => this.syncHandlers.delete(handler);
  }

  _syncSingleMixer(entry, globalTime) {
    const { mixer, startTime, timeScale, clipDuration, loop } = entry;
    let localTime = Math.max(0, (globalTime - startTime) * timeScale);
    if (clipDuration && clipDuration > 0) {
      localTime = loop ? (localTime % clipDuration) : Math.min(localTime, clipDuration);
    }
    mixer.setTime(localTime);
  }

  _syncAllMixers(globalTime) {
    for (const entry of this.mixers) {
      this._syncSingleMixer(entry, globalTime);
    }
  }

  getTotalFrames(fps = this.fps) {
    return Math.round(this.duration * fps);
  }

  getCurrentTime() {
    return this.tl.time();
  }

  getCurrentFrame(fps = this.fps) {
    return Math.round(this.tl.time() * fps);
  }

  getProgress() {
    return this.duration > 0 ? this.tl.time() / this.duration : 0;
  }

  isPlaying() {
    return !this.tl.paused() && this.tl.time() < this.duration;
  }

  getState() {
    const time = this.getCurrentTime();
    return {
      time,
      duration: this.duration,
      frame: Math.round(time * this.fps),
      totalFrames: this.getTotalFrames(),
      fps: this.fps,
      progress: this.getProgress(),
      isPlaying: this.isPlaying()
    };
  }

  seekTime(seconds) {
    const clamped = Math.max(0, Math.min(this.duration, Number(seconds) || 0));
    this.tl.time(clamped, false);
    this._notifyUpdate();
  }

  seekProgress(progress) {
    const clamped = Math.max(0, Math.min(1, Number(progress) || 0));
    this.seekTime(clamped * this.duration);
  }

  seekFrame(frameNumber, fps = this.fps) {
    const safeFps = fps > 0 ? fps : this.fps;
    const targetTime = frameNumber / safeFps;
    this.tl.pause();
    this.seekTime(targetTime);
    return this.getState();
  }

  play() {
    if (this.tl.time() >= this.duration - 0.001) {
      this.tl.time(0, false);
    }
    this.tl.play();
    this._notifyUpdate();
  }

  pause() {
    this.tl.pause();
    this._notifyUpdate();
  }

  togglePlay() {
    if (this.isPlaying()) {
      this.pause();
    } else {
      this.play();
    }
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.getState());
    return () => this.listeners.delete(listener);
  }

  onComplete(listener) {
    this.completeListeners.add(listener);
    return () => this.completeListeners.delete(listener);
  }

  _notifyUpdate() {
    const state = this.getState();
    this._syncAllMixers(state.time);

    for (const handler of this.syncHandlers) {
      handler(state.time, state);
    }

    if (this.onRender) {
      this.onRender(state);
    }

    for (const listener of this.listeners) {
      listener(state);
    }
  }

  _notifyComplete() {
    this.tl.pause();
    this._notifyUpdate();
    const state = this.getState();
    for (const listener of this.completeListeners) {
      listener(state);
    }
  }

  dispose() {
    this.tl.kill();
    this.listeners.clear();
    this.completeListeners.clear();
    this.syncHandlers.clear();
    this.mixers.clear();
  }
}
