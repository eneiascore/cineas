export class Recorder {
  constructor(canvas, timeline) {
    this.canvas = canvas;
    this.timeline = timeline;
    this.mediaRecorder = null;
    this.stream = null;
    this.chunks = [];
    this.isRecording = false;
    this._cleanupFns = [];
  }

  static getSupportedMimeType() {
    const candidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm'
    ];
    for (const mime of candidates) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    }
    return '';
  }

  startExport({ filename = null, bitrate = 10_000_000, onProgress = null, onComplete = null, onError = null } = {}) {
    if (this.isRecording) {
      return;
    }

    if (typeof this.canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      const err = new Error('Este navegador não suporta canvas.captureStream ou MediaRecorder.');
      onError?.(err);
      return;
    }

    const mimeType = Recorder.getSupportedMimeType();
    if (!mimeType) {
      const err = new Error('Nenhum codec WebM suportado foi encontrado neste navegador.');
      onError?.(err);
      return;
    }

    try {
      this.isRecording = true;
      this.chunks = [];

      // Reinicia no frame 0 de forma determinística antes de iniciar a gravação.
      this.timeline.pause();
      this.timeline.seekTime(0);

      this.stream = this.canvas.captureStream(this.timeline.fps);
      this.mediaRecorder = new MediaRecorder(this.stream, {
        mimeType,
        videoBitsPerSecond: bitrate
      });

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.chunks.push(event.data);
        }
      };

      this.mediaRecorder.onerror = (event) => {
        this._cleanup();
        onError?.(event.error || new Error('Erro durante a gravação WebM.'));
      };

      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: mimeType });
        const wasCancelled = this._cancelled;
        this._cleanup();

        if (!wasCancelled && blob.size > 0) {
          const outName = filename || this._buildFilename();
          this._downloadBlob(blob, outName);
          onComplete?.({ blob, filename: outName });
        } else {
          onComplete?.({ cancelled: true });
        }
      };

      this._cancelled = false;

      const unsubProgress = this.timeline.subscribe((state) => {
        if (this.isRecording) {
          onProgress?.(state.progress, state);
        }
      });

      const unsubComplete = this.timeline.onComplete(() => {
        if (this.isRecording && this.mediaRecorder?.state === 'recording') {
          // Aguarda um breve frame extra para garantir que o último quadro seja gravado no stream.
          requestAnimationFrame(() => {
            if (this.mediaRecorder?.state === 'recording') {
              this.mediaRecorder.stop();
            }
          });
        }
      });

      this._cleanupFns.push(unsubProgress, unsubComplete);

      this.mediaRecorder.start(100);
      this.timeline.play();
    } catch (error) {
      this._cleanup();
      onError?.(error);
    }
  }

  cancel() {
    if (!this.isRecording) return;
    this._cancelled = true;
    this.timeline.pause();
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    } else {
      this._cleanup();
    }
  }

  _buildFilename() {
    const pad = (n) => String(n).padStart(2, '0');
    const now = new Date();
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    return `cineas-prototipo-${stamp}.webm`;
  }

  _downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  _cleanup() {
    this.isRecording = false;
    for (const fn of this._cleanupFns) {
      fn();
    }
    this._cleanupFns = [];

    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    this.mediaRecorder = null;
  }
}
