import gsap from 'gsap';

// Evita saltos artificiais do ticker quando a aba perde foco ou em máquinas lentas.
gsap.ticker.lagSmoothing(0);

export class Timeline {
  constructor({ fps = 60, duration = 6, onRender = null } = {}) {
    this.fps = fps;
    this.duration = duration;
    this.onRender = onRender;
    this.listeners = new Set();
    this.completeListeners = new Set();

    this.tl = gsap.timeline({
      paused: true,
      onUpdate: () => this._notifyUpdate(),
      onComplete: () => this._notifyComplete()
    });

    // Âncora silenciosa que garante a duração exata definida no roteiro.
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

  restart() {
    this.tl.time(0, false);
    this.tl.play();
    this._notifyUpdate();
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
    if (this.onRender) {
      this.onRender(this.getState());
    }
    const state = this.getState();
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
  }
}
