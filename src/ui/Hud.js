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

    this.cenas = this.roteiro?.cenas || [];
    this.isScrubbing = false;
    this.wasPlayingBeforeScrub = false;
    this.inspectorOpen = window.innerWidth >= 1080;
    this.lastSceneIndex = -1;

    this._render();
    this._bindEvents();
    this._unsubscribe = this.timeline.subscribe((state) => this._updateUI(state));
  }

  _render() {
    this.container.classList.add('editor-shell');
    this.stageContainer = this.container.querySelector('#stage-container');

    const duration = this.timeline.duration || 1;
    const projectTitle = this.roteiro?.meta?.titulo || this.projectName;

    const projectOptions = Array.from(new Set([this.projectName, ...this.availableProjects]))
      .sort()
      .map((proj) => {
        const selected = proj === this.projectName ? ' selected' : '';
        return `<option value="${this._escapeHtml(proj)}"${selected}>${this._escapeHtml(proj)}</option>`;
      })
      .join('');

    const markersHtml = this.cenas
      .map((c, idx) => {
        const pct = Math.max(0, Math.min(100, ((c.inicio || 0) / duration) * 100));
        const label = (c.beat || c.id || `C${idx + 1}`).toUpperCase();
        return `
          <button
            type="button"
            class="timeline-marker"
            data-scene-jump="${idx}"
            style="left: ${pct.toFixed(2)}%"
            title="Cena ${idx + 1}: ${this._escapeHtml(label)} (${this._formatTime(c.inicio || 0)})"
          >
            <span class="timeline-marker-tick"></span>
            <span class="timeline-marker-tag">C${idx + 1}</span>
          </button>
        `;
      })
      .join('');

    const scenesListHtml = this.cenas
      .map((c, idx) => {
        const beat = (c.beat || 'cena').toUpperCase();
        const range = `${this._formatTime(c.inicio || 0)} – ${this._formatTime(c.fim || 0)}`;
        return `
          <button type="button" class="inspector-scene-item" data-scene-jump="${idx}">
            <div class="inspector-scene-top">
              <span class="inspector-scene-num">Cena ${idx + 1}</span>
              <span class="inspector-scene-beat">${this._escapeHtml(beat)}</span>
            </div>
            <div class="inspector-scene-range">${range}</div>
          </button>
        `;
      })
      .join('');

    // 1. Top bar fina (44px)
    this.topbarEl = document.createElement('header');
    this.topbarEl.className = 'editor-topbar';
    this.topbarEl.innerHTML = `
      <div class="topbar-left">
        <span class="topbar-brand-dot"></span>
        <span class="topbar-title" title="${this._escapeHtml(projectTitle)}">${this._escapeHtml(projectTitle)}</span>
        <label class="topbar-project-wrap" title="Projeto ativo em projects/">
          <span class="topbar-project-label">PROJETO</span>
          <select class="topbar-project-select" data-el="project-select" aria-label="Selecionar projeto">
            ${projectOptions}
          </select>
        </label>
      </div>

      <div class="topbar-center">
        <span class="topbar-scene-pill" data-el="scene-indicator">Cena 1/${this.cenas.length || 1}</span>
        <span class="topbar-beat-pill" data-el="beat">GANCHO</span>
        <span class="topbar-chip" data-el="module-take">motion • dollyIn</span>
      </div>

      <div class="topbar-right">
        <a href="/models" class="topbar-link" title="Abrir biblioteca de modelos 3D">
          Modelos 3D
        </a>
        <button
          type="button"
          class="topbar-btn"
          data-el="toggle-inspector"
          aria-pressed="${String(this.inspectorOpen)}"
          title="Recolher ou expandir painel lateral (I)"
        >
          Inspetor
        </button>
      </div>
    `;

    // 2. Área Central: Stage (viewport 100% limpo) + Painel Lateral Direito Recolhível
    this.workspaceEl = document.createElement('div');
    this.workspaceEl.className = 'editor-workspace';

    this.inspectorEl = document.createElement('aside');
    this.inspectorEl.className = 'editor-inspector';
    this.inspectorEl.setAttribute('aria-label', 'Inspetor de cenas e roteiro');
    this.inspectorEl.innerHTML = `
      <div class="inspector-section">
        <div class="inspector-heading">FALA ATUAL</div>
        <p class="inspector-speech" data-el="caption">—</p>
      </div>

      <div class="inspector-section">
        <div class="inspector-heading">CENAS (${this.cenas.length})</div>
        <div class="inspector-scene-list" data-el="scene-list">
          ${scenesListHtml}
        </div>
      </div>

      <div class="inspector-section inspector-beats-section">
        <div class="inspector-heading">BEATS &amp; SFX DA CENA</div>
        <div class="inspector-beat-list" data-el="beat-list">
          <div class="inspector-empty">Nenhum beat nesta cena.</div>
        </div>
      </div>
    `;

    // 3. Rodapé Fixo: Timeline (Scrubber + Marcadores) & Transport Bar
    this.footerEl = document.createElement('footer');
    this.footerEl.className = 'editor-timeline';
    this.footerEl.setAttribute('aria-label', 'Timeline e controles de reprodução');
    this.footerEl.innerHTML = `
      <div class="timeline-track-row">
        <div class="timeline-markers" data-el="markers">${markersHtml}</div>
        <div class="timeline-scrubber-wrap">
          <input
            type="range"
            class="timeline-scrubber"
            data-el="scrubber"
            min="0"
            max="1000"
            step="1"
            value="0"
            aria-label="Linha do tempo"
          />
        </div>
      </div>

      <div class="timeline-transport-row">
        <div class="transport-group">
          <button type="button" class="ed-btn ed-btn-ghost" data-el="prev-scene" title="Cena anterior (Shift+←)">
            ⏮
          </button>
          <button type="button" class="ed-btn ed-btn-ghost" data-el="prev-frame" title="Frame anterior (←)">
            -1f
          </button>
          <button type="button" class="ed-btn ed-btn-primary" data-el="play" title="Play / Pause (Espaço)">
            <span class="ed-icon" data-el="play-icon"></span>
            <span data-el="play-label">Play</span>
          </button>
          <button type="button" class="ed-btn ed-btn-ghost" data-el="next-frame" title="Próximo frame (→)">
            +1f
          </button>
          <button type="button" class="ed-btn ed-btn-ghost" data-el="next-scene" title="Próxima cena (Shift+→)">
            ⏭
          </button>
          <button type="button" class="ed-btn ed-btn-ghost" data-el="mute" title="Ativar/Silenciar áudio (M)">
            <span data-el="mute-label">🔊 Voz</span>
          </button>
        </div>

        <div class="transport-readout">
          <span class="readout-time" data-el="time">00:00.00 / 00:10.00</span>
          <span class="readout-sep">•</span>
          <span class="readout-frame" data-el="frame">Frame 000 / 600 @ 60fps</span>
        </div>

        <div class="transport-actions">
          <button type="button" class="ed-btn ed-btn-export" data-el="export">
            <span class="ed-rec-dot" data-el="rec-dot"></span>
            <span data-el="export-label">Exportar WebM</span>
          </button>
        </div>
      </div>
    `;

    // Monta estrutura no #app envolvendo o #stage-container existente (sem recriar o canvas WebGL)
    this.container.insertBefore(this.topbarEl, this.stageContainer);
    this.container.insertBefore(this.workspaceEl, this.stageContainer);
    this.workspaceEl.appendChild(this.stageContainer);
    this.workspaceEl.appendChild(this.inspectorEl);
    this.container.appendChild(this.footerEl);

    // Referências DOM
    this.projectSelect = this.topbarEl.querySelector('[data-el="project-select"]');
    this.sceneIndicatorEl = this.topbarEl.querySelector('[data-el="scene-indicator"]');
    this.beatEl = this.topbarEl.querySelector('[data-el="beat"]');
    this.moduleTakeEl = this.topbarEl.querySelector('[data-el="module-take"]');
    this.toggleInspectorBtn = this.topbarEl.querySelector('[data-el="toggle-inspector"]');

    this.captionEl = this.inspectorEl.querySelector('[data-el="caption"]');
    this.sceneListEl = this.inspectorEl.querySelector('[data-el="scene-list"]');
    this.beatListEl = this.inspectorEl.querySelector('[data-el="beat-list"]');

    this.scrubber = this.footerEl.querySelector('[data-el="scrubber"]');
    this.prevSceneBtn = this.footerEl.querySelector('[data-el="prev-scene"]');
    this.nextSceneBtn = this.footerEl.querySelector('[data-el="next-scene"]');
    this.prevFrameBtn = this.footerEl.querySelector('[data-el="prev-frame"]');
    this.nextFrameBtn = this.footerEl.querySelector('[data-el="next-frame"]');
    this.playBtn = this.footerEl.querySelector('[data-el="play"]');
    this.playIcon = this.footerEl.querySelector('[data-el="play-icon"]');
    this.playLabel = this.footerEl.querySelector('[data-el="play-label"]');
    this.muteBtn = this.footerEl.querySelector('[data-el="mute"]');
    this.muteLabel = this.footerEl.querySelector('[data-el="mute-label"]');
    if (!this.audioSync?.hasAudio) {
      this.muteBtn.style.display = 'none';
    }
    this.timeEl = this.footerEl.querySelector('[data-el="time"]');
    this.frameEl = this.footerEl.querySelector('[data-el="frame"]');
    this.exportBtn = this.footerEl.querySelector('[data-el="export"]');
    this.exportLabel = this.footerEl.querySelector('[data-el="export-label"]');

    this._syncInspectorVisibility();
  }

  _syncInspectorVisibility() {
    this.workspaceEl.classList.toggle('inspector-collapsed', !this.inspectorOpen);
    this.toggleInspectorBtn.classList.toggle('is-active', this.inspectorOpen);
    this.toggleInspectorBtn.setAttribute('aria-pressed', String(this.inspectorOpen));
  }

  _jumpToScene(index) {
    if (this.recorder.isRecording || this.cenas.length === 0) return;
    const clamped = Math.max(0, Math.min(this.cenas.length - 1, index));
    const target = this.cenas[clamped];
    if (!target) return;
    const targetTime = Math.min(this.timeline.duration, Math.max(0, Number(target.inicio || 0) + 0.001));
    this.timeline.seekTime(targetTime);
  }

  _getCurrentSceneIndex(time) {
    for (let i = 0; i < this.cenas.length; i++) {
      const c = this.cenas[i];
      const isLast = i === this.cenas.length - 1;
      if (time >= c.inicio && (time < c.fim || (isLast && time <= c.fim + 0.001))) {
        return i;
      }
    }
    return 0;
  }

  _renderBeatsForScene(sceneIndex, currentTime) {
    const cena = this.cenas[sceneIndex];
    const beats = Array.isArray(cena?.beats) ? cena.beats : [];
    const sceneStart = Number(cena?.inicio || 0);

    if (beats.length === 0) {
      this.beatListEl.innerHTML = '<div class="inspector-empty">Nenhum beat nesta cena.</div>';
      return;
    }

    this.beatListEl.innerHTML = beats
      .map((b, idx) => {
        const at = Number(b.at ?? 0);
        const globalAt = sceneStart + at;
        const fired = currentTime >= globalAt;
        const tags = [];
        if (b.sfx?.file) tags.push(`SFX: ${b.sfx.file}`);
        if (b.camera?.action) tags.push(`CAM: ${b.camera.action}`);
        const gName = typeof b.gesto === 'string' ? b.gesto : b.gesto?.name || b.gesto?.action;
        if (gName) tags.push(`GESTO: ${gName}`);
        const fxList = Array.isArray(b.fx) ? b.fx : b.fx ? [b.fx] : [];
        for (const fx of fxList) {
          if (fx?.action) tags.push(`FX: ${fx.action}`);
        }
        return `
          <button
            type="button"
            class="inspector-beat-item${fired ? ' is-fired' : ''}"
            data-beat-time="${globalAt.toFixed(3)}"
            title="Ir para +${at.toFixed(2)}s"
          >
            <span class="beat-time-tag">+${at.toFixed(2)}s</span>
            <span class="beat-desc">${this._escapeHtml(tags.join(' • ') || `Beat ${idx + 1}`)}</span>
          </button>
        `;
      })
      .join('');
  }

  _bindEvents() {
    this.projectSelect.addEventListener('change', () => {
      const nextProject = this.projectSelect.value;
      if (!nextProject || nextProject === this.projectName) return;
      const url = new URL(window.location.href);
      url.searchParams.set('project', nextProject);
      window.location.href = url.toString();
    });

    this.toggleInspectorBtn.addEventListener('click', () => {
      this.inspectorOpen = !this.inspectorOpen;
      this._syncInspectorVisibility();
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
      this.timeline.seekFrame(Math.max(0, this.timeline.getCurrentFrame() - 1));
    });

    this.nextFrameBtn.addEventListener('click', () => {
      if (this.recorder.isRecording) return;
      this.timeline.seekFrame(Math.min(this.timeline.getTotalFrames(), this.timeline.getCurrentFrame() + 1));
    });

    this.prevSceneBtn.addEventListener('click', () => {
      const currIdx = this._getCurrentSceneIndex(this.timeline.getCurrentTime());
      const currStart = Number(this.cenas[currIdx]?.inicio || 0);
      // Se já avançou mais de 0.4s na cena atual, volta ao início dela; senão vai para a anterior
      if (this.timeline.getCurrentTime() - currStart > 0.4) {
        this._jumpToScene(currIdx);
      } else {
        this._jumpToScene(currIdx - 1);
      }
    });

    this.nextSceneBtn.addEventListener('click', () => {
      const currIdx = this._getCurrentSceneIndex(this.timeline.getCurrentTime());
      this._jumpToScene(currIdx + 1);
    });

    // Clique nos marcadores de cena da timeline e na lista lateral de cenas
    const onSceneJumpClick = (e) => {
      const btn = e.target.closest('[data-scene-jump]');
      if (!btn) return;
      this._jumpToScene(Number(btn.dataset.sceneJump));
    };
    this.footerEl.addEventListener('click', onSceneJumpClick);
    this.sceneListEl.addEventListener('click', onSceneJumpClick);

    this.beatListEl.addEventListener('click', (e) => {
      if (this.recorder.isRecording) return;
      const btn = e.target.closest('[data-beat-time]');
      if (!btn) return;
      this.timeline.seekTime(Number(btn.dataset.beatTime) || 0);
    });

    this.scrubber.addEventListener('pointerdown', () => {
      if (this.recorder.isRecording) return;
      this.isScrubbing = true;
      this.wasPlayingBeforeScrub = this.timeline.isPlaying();
      this.timeline.pause();
    });

    this.scrubber.addEventListener('input', () => {
      if (this.recorder.isRecording) return;
      this.timeline.seekProgress(Number(this.scrubber.value) / 1000);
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
      } else if (e.code === 'KeyI') {
        e.preventDefault();
        this.inspectorOpen = !this.inspectorOpen;
        this._syncInspectorVisibility();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        if (e.shiftKey) {
          this.prevSceneBtn.click();
        } else {
          this.timeline.seekFrame(Math.max(0, this.timeline.getCurrentFrame() - 1));
        }
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        if (e.shiftKey) {
          this.nextSceneBtn.click();
        } else {
          this.timeline.seekFrame(
            Math.min(this.timeline.getTotalFrames(), this.timeline.getCurrentFrame() + 1)
          );
        }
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
      onProgress: (progress) => this._setExportingState(true, progress),
      onComplete: ({ cancelled } = {}) => {
        this._setExportingState(false, 0);
        if (!cancelled) {
          this.exportLabel.textContent = 'WebM Baixado ✓';
          setTimeout(() => {
            if (!this.recorder.isRecording) {
              this.exportLabel.textContent = 'Exportar WebM';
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
    this.container.classList.toggle('is-recording', recording);
    this.projectSelect.disabled = recording;
    this.playBtn.disabled = recording;
    this.prevFrameBtn.disabled = recording;
    this.nextFrameBtn.disabled = recording;
    this.prevSceneBtn.disabled = recording;
    this.nextSceneBtn.disabled = recording;
    this.scrubber.disabled = recording;

    if (recording) {
      const pct = Math.round(progress * 100);
      this.exportLabel.textContent = `Exportando ${pct}% (Cancelar)`;
    } else {
      this.exportLabel.textContent = 'Exportar WebM';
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
      const sceneNum = (narrative.sceneIndex ?? 0) + 1;
      const total = narrative.totalScenes || this.cenas.length || 1;
      this.sceneIndicatorEl.textContent = `Cena ${sceneNum}/${total}`;
      this.beatEl.textContent = narrative.beatLabel;
      this.beatEl.style.setProperty('--beat-color', narrative.corDestaque);
      this.container.style.setProperty('--accent', narrative.corDestaque);
      this.moduleTakeEl.textContent = `${narrative.modulo} • ${narrative.take}`;
      this.captionEl.textContent = narrative.fala || '—';

      if (narrative.sceneIndex !== this.lastSceneIndex) {
        this.lastSceneIndex = narrative.sceneIndex;
        for (const item of this.sceneListEl.querySelectorAll('.inspector-scene-item')) {
          item.classList.toggle('is-active', Number(item.dataset.sceneJump) === narrative.sceneIndex);
        }
        for (const m of this.footerEl.querySelectorAll('.timeline-marker')) {
          m.classList.toggle('is-active', Number(m.dataset.sceneJump) === narrative.sceneIndex);
        }
        this._renderBeatsForScene(narrative.sceneIndex, time);
      } else {
        // Atualiza apenas o estado `is-fired` dos beats sem recriar o DOM a cada frame
        for (const bEl of this.beatListEl.querySelectorAll('.inspector-beat-item')) {
          const bt = Number(bEl.dataset.beatTime || 0);
          bEl.classList.toggle('is-fired', time >= bt);
        }
      }
    }

    this.playLabel.textContent = isPlaying ? 'Pause' : 'Play';
    this.playIcon.innerHTML = isPlaying
      ? '<svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor"><rect x="3" y="2.5" width="3.5" height="11" rx="1"/><rect x="9.5" y="2.5" width="3.5" height="11" rx="1"/></svg>'
      : '<svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor"><path d="M4 2.8a.8.8 0 0 1 1.22-.68l8.1 5.2a.8.8 0 0 1 0 1.36l-8.1 5.2A.8.8 0 0 1 4 13.2V2.8Z"/></svg>';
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
    if (this.stageContainer && this.workspaceEl?.contains(this.stageContainer)) {
      this.container.appendChild(this.stageContainer);
    }
    this.topbarEl?.remove();
    this.workspaceEl?.remove();
    this.footerEl?.remove();
    this.container.classList.remove('editor-shell');
  }
}
