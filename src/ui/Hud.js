export class Hud {
  constructor(
    container,
    {
      timeline,
      recorder,
      roteiro,
      storytelling,
      audioSync = null,
      projectName = 'exemplo-storytelling',
      availableProjects = []
    }
  ) {
    this.container = container;
    this.timeline = timeline;
    this.recorder = recorder;
    this.roteiro = roteiro;
    this.storytelling = storytelling;
    this.audioSync = audioSync;
    this.projectName = projectName;
    this.availableProjects = availableProjects.length > 0 ? availableProjects : [projectName];

    this.isScrubbing = false;
    this.wasPlayingBeforeScrub = false;

    this._render();
    this._bindEvents();
    this._unsubscribe = this.timeline.subscribe((state) => this._updateUI(state));
  }

  _render() {
    this.el = document.createElement('aside');
    this.el.className = 'cineas-hud';
    this.el.setAttribute('aria-label', 'Controles do motor narrativo 3D');

    const cenas = this.roteiro?.cenas || [];
    const duration = this.timeline.duration || 1;
    const markersHtml = cenas
      .filter((c) => c.inicio > 0 && c.inicio < duration)
      .map((c) => {
        const pct = (c.inicio / duration) * 100;
        return `<span class="hud-marker" style="left: ${pct.toFixed(2)}%" title="${this._escapeHtml((c.beat || c.id).toUpperCase())}"></span>`;
      })
      .join('');

    const projectOptions = Array.from(new Set([this.projectName, ...this.availableProjects]))
      .sort()
      .map((proj) => {
        const selected = proj === this.projectName ? ' selected' : '';
        return `<option value="${this._escapeHtml(proj)}"${selected}>${this._escapeHtml(proj)}</option>`;
      })
      .join('');

    const rig = this.storytelling?.characterRig;
    const modelTag = rig?.modelType === 'js-module'
      ? 'JS 3D'
      : rig?.modelType === 'glb'
        ? 'GLB'
        : 'Fallback';

    this.el.innerHTML = `
      <div class="hud-top">
        <div class="hud-meta">
          <label class="hud-project-wrap" title="Projeto ativo em projects/">
            <span class="hud-project-label">PROJETO</span>
            <select class="hud-project-select" data-el="project-select" aria-label="Selecionar projeto">
              ${projectOptions}
            </select>
          </label>
          <span class="hud-beat-pill" data-el="beat">GANCHO</span>
          <span class="hud-chip" data-el="module-take">motion • dollyIn</span>
          <span class="hud-chip hud-chip-dim" title="Origem do personagem 3D">${modelTag}</span>
        </div>
        <div class="hud-readout">
          <span class="hud-time" data-el="time">00:00.00 / 00:10.00</span>
          <span class="hud-sep">•</span>
          <span class="hud-frame" data-el="frame">Frame 000 / 600 @ 60fps</span>
        </div>
      </div>

      <div class="hud-caption-row" data-el="caption-wrap">
        <span class="hud-caption-label">FALA</span>
        <span class="hud-caption-text" data-el="caption"></span>
      </div>

      <div class="hud-scrubber-wrap">
        <div class="hud-markers">${markersHtml}</div>
        <input
          type="range"
          class="hud-scrubber"
          data-el="scrubber"
          min="0"
          max="1000"
          step="1"
          value="0"
          aria-label="Linha do tempo"
        />
      </div>

      <div class="hud-controls">
        <div class="hud-transport">
          <button type="button" class="hud-btn hud-btn-primary" data-el="play" title="Play / Pause (Espaço)">
            <span class="hud-icon" data-el="play-icon"></span>
            <span data-el="play-label">Play</span>
          </button>
          <button type="button" class="hud-btn hud-btn-ghost" data-el="prev-frame" title="Frame anterior (←)">-1f</button>
          <button type="button" class="hud-btn hud-btn-ghost" data-el="next-frame" title="Próximo frame (→)">+1f</button>
          <button type="button" class="hud-btn hud-btn-ghost" data-el="mute" title="Ativar/Silenciar narração (M)">
            <span data-el="mute-label">🔊 Voz</span>
          </button>
        </div>

        <button type="button" class="hud-btn hud-btn-export" data-el="export">
          <span class="hud-rec-dot" data-el="rec-dot"></span>
          <span data-el="export-label">Exportar Protótipo</span>
        </button>
      </div>
    `;

    this.container.appendChild(this.el);

    this.projectSelect = this.el.querySelector('[data-el="project-select"]');
    this.beatEl = this.el.querySelector('[data-el="beat"]');
    this.moduleTakeEl = this.el.querySelector('[data-el="module-take"]');
    this.captionEl = this.el.querySelector('[data-el="caption"]');
    this.playBtn = this.el.querySelector('[data-el="play"]');
    this.playIcon = this.el.querySelector('[data-el="play-icon"]');
    this.playLabel = this.el.querySelector('[data-el="play-label"]');
    this.prevFrameBtn = this.el.querySelector('[data-el="prev-frame"]');
    this.nextFrameBtn = this.el.querySelector('[data-el="next-frame"]');
    this.muteBtn = this.el.querySelector('[data-el="mute"]');
    this.muteLabel = this.el.querySelector('[data-el="mute-label"]');
    if (!this.audioSync?.hasAudio) {
      this.muteBtn.style.display = 'none';
    }
    this.scrubber = this.el.querySelector('[data-el="scrubber"]');
    this.timeEl = this.el.querySelector('[data-el="time"]');
    this.frameEl = this.el.querySelector('[data-el="frame"]');
    this.exportBtn = this.el.querySelector('[data-el="export"]');
    this.exportLabel = this.el.querySelector('[data-el="export-label"]');
  }

  _bindEvents() {
    this.projectSelect.addEventListener('change', () => {
      const nextProject = this.projectSelect.value;
      if (!nextProject || nextProject === this.projectName) return;
      const url = new URL(window.location.href);
      url.searchParams.set('project', nextProject);
      window.location.href = url.toString();
    });

    this.playBtn.addEventListener('click', () => {
      if (this.recorder.isRecording) return;
      this.audioSync?.ensureContext();
      this.timeline.togglePlay();
    });

    this.muteBtn.addEventListener('click', () => {
      if (!this.audioSync) return;
      this.audioSync.ensureContext();
      const muted = this.audioSync.toggleMute();
      this.muteLabel.textContent = muted ? '🔇 Mudo' : '🔊 Voz';
    });

    this.prevFrameBtn.addEventListener('click', () => {
      if (this.recorder.isRecording) return;
      const prev = Math.max(0, this.timeline.getCurrentFrame() - 1);
      this.timeline.seekFrame(prev);
    });

    this.nextFrameBtn.addEventListener('click', () => {
      if (this.recorder.isRecording) return;
      const next = Math.min(this.timeline.getTotalFrames(), this.timeline.getCurrentFrame() + 1);
      this.timeline.seekFrame(next);
    });

    this.scrubber.addEventListener('pointerdown', () => {
      if (this.recorder.isRecording) return;
      this.isScrubbing = true;
      this.wasPlayingBeforeScrub = this.timeline.isPlaying();
      this.timeline.pause();
    });

    this.scrubber.addEventListener('input', () => {
      if (this.recorder.isRecording) return;
      const progress = Number(this.scrubber.value) / 1000;
      this.timeline.seekProgress(progress);
    });

    const endScrub = () => {
      if (!this.isScrubbing) return;
      this.isScrubbing = false;
      if (this.wasPlayingBeforeScrub && !this.recorder.isRecording) {
        this.timeline.play();
      }
    };

    window.addEventListener('pointerup', endScrub);
    this._endScrub = endScrub;

    this.exportBtn.addEventListener('click', () => this._handleExportClick());

    this._onKeyDown = (e) => {
      if (this.recorder.isRecording) return;
      if (
        e.target &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) &&
        e.target !== this.scrubber
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        this.audioSync?.ensureContext();
        this.timeline.togglePlay();
      } else if (e.code === 'KeyM' && this.audioSync?.hasAudio) {
        e.preventDefault();
        this.audioSync.ensureContext();
        const muted = this.audioSync.toggleMute();
        this.muteLabel.textContent = muted ? '🔇 Mudo' : '🔊 Voz';
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        const prev = Math.max(0, this.timeline.getCurrentFrame() - 1);
        this.timeline.seekFrame(prev);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        const next = Math.min(this.timeline.getTotalFrames(), this.timeline.getCurrentFrame() + 1);
        this.timeline.seekFrame(next);
      }
    };
    window.addEventListener('keydown', this._onKeyDown);
  }

  _handleExportClick() {
    if (this.recorder.isRecording) {
      this.recorder.cancel();
      return;
    }

    this.audioSync?.ensureContext();
    this._setExportingState(true, 0);

    this.recorder.startExport({
      filename: `${this.projectName}-prototipo.webm`,
      onProgress: (progress) => {
        this._setExportingState(true, progress);
      },
      onComplete: ({ cancelled } = {}) => {
        this._setExportingState(false, 0);
        if (!cancelled) {
          this.exportLabel.textContent = 'WebM Baixado ✓';
          setTimeout(() => {
            if (!this.recorder.isRecording) {
              this.exportLabel.textContent = 'Exportar Protótipo';
            }
          }, 2200);
        }
      },
      onError: (err) => {
        this._setExportingState(false, 0);
        console.error('[Recorder]', err);
        alert(err.message || 'Não foi possível exportar o protótipo WebM.');
      }
    });
  }

  _setExportingState(recording, progress) {
    this.el.classList.toggle('is-recording', recording);
    this.projectSelect.disabled = recording;
    this.playBtn.disabled = recording;
    this.prevFrameBtn.disabled = recording;
    this.nextFrameBtn.disabled = recording;
    this.scrubber.disabled = recording;

    if (recording) {
      const pct = Math.round(progress * 100);
      this.exportLabel.textContent = `Exportando ${pct}% (Cancelar)`;
    } else {
      this.exportLabel.textContent = 'Exportar Protótipo';
    }
  }

  _updateUI(state) {
    const { time, duration, frame, totalFrames, fps, progress, isPlaying } = state;

    if (!this.isScrubbing) {
      this.scrubber.value = String(Math.round(progress * 1000));
    }
    this.scrubber.style.setProperty('--progress', `${(progress * 100).toFixed(2)}%`);

    this.timeEl.textContent = `${this._formatTime(time)} / ${this._formatTime(duration)}`;
    const padLen = String(totalFrames).length;
    this.frameEl.textContent = `Frame ${String(frame).padStart(padLen, '0')} / ${totalFrames} @ ${fps}fps`;

    const narrative = this.storytelling?.getNarrativeStateAtTime(time);
    if (narrative) {
      this.beatEl.textContent = narrative.beatLabel;
      this.beatEl.style.setProperty('--beat-color', narrative.corDestaque);
      this.el.style.setProperty('--accent', narrative.corDestaque);
      this.moduleTakeEl.textContent = `${narrative.modulo} • ${narrative.take}`;
      this.captionEl.textContent = narrative.fala || '—';
    }

    this.playLabel.textContent = isPlaying ? 'Pause' : 'Play';
    this.playIcon.innerHTML = isPlaying
      ? '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor"><rect x="3" y="2.5" width="3.5" height="11" rx="1"/><rect x="9.5" y="2.5" width="3.5" height="11" rx="1"/></svg>'
      : '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor"><path d="M4 2.8a.8.8 0 0 1 1.22-.68l8.1 5.2a.8.8 0 0 1 0 1.36l-8.1 5.2A.8.8 0 0 1 4 13.2V2.8Z"/></svg>';
  }

  _formatTime(sec) {
    const safe = Math.max(0, sec);
    const mins = Math.floor(safe / 60);
    const rem = safe - mins * 60;
    return `${String(mins).padStart(2, '0')}:${rem.toFixed(2).padStart(5, '0')}`;
  }

  _escapeHtml(str) {
    return String(str)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  }

  dispose() {
    this._unsubscribe?.();
    window.removeEventListener('pointerup', this._endScrub);
    window.removeEventListener('keydown', this._onKeyDown);
    this.el.remove();
  }
}
