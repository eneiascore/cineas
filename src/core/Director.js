import * as THREE from 'three';
import { BUILTIN_TAKES } from '../takes/index.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Curva quíntica C2 contínua (aceleração e desaceleração ultra-suaves em transições de câmera).
function smootherstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Director cinematográfico determinístico.
 * Aplica Takes de câmera na timeline com cross-blend suave entre cenas consecutivas,
 * mantendo reconstrução 100% determinística ao arrastar o scrubber ou renderizar frame a frame.
 */
export class Director {
  constructor(camera, timeline, { transitionDuration = 0.85 } = {}) {
    this.camera = camera;
    this.timeline = timeline;
    this.transitionDuration = transitionDuration;
    this.takes = new Map(Object.entries(BUILTIN_TAKES));
    this.shots = [];
    this.cameraBeats = [];
    this.cameraPresets = new Map();
    this.defaultFov = camera.fov;

    this._lookVec = new THREE.Vector3();
    this._unregisterSync = this.timeline.registerSyncHandler((time) => this.syncAtTime(time));
  }

  registerTake(name, takeFn) {
    this.takes.set(name, takeFn);
  }

  clearShots() {
    this.shots = [];
    this.cameraBeats = [];
    this.cameraPresets.clear();
  }

  /**
   * Registra presets nomeados de enquadramento declarados no `roteiro.json`
   * (`contextoNarrativo.cameraPresets`), permitindo `snapAngle` por `target` sem acoplar nomes ao motor.
   */
  setCameraPresets(presetsObj = {}) {
    this.cameraPresets.clear();
    if (!presetsObj || typeof presetsObj !== 'object') return;
    for (const [name, cfg] of Object.entries(presetsObj)) {
      if (!cfg || typeof cfg !== 'object') continue;
      this.cameraPresets.set(name, {
        position: Array.isArray(cfg.position) ? cfg.position : null,
        lookAt: Array.isArray(cfg.lookAt) ? cfg.lookAt : null,
        fov: typeof cfg.fov === 'number' ? cfg.fov : null,
        orbitSpeed: Number(cfg.orbitSpeed ?? 0),
        driftX: Number(cfg.driftX ?? 0),
        driftY: Number(cfg.driftY ?? 0)
      });
    }
  }

  /**
   * Registra beats declarativos de câmera (`punchIn`, `snapAngle`, `microShake`)
   * com timestamp global `globalAt`, 100% determinísticos em preview, scrubbing e render.
   */
  setBeats(beats = []) {
    this.cameraBeats = (beats || [])
      .filter((b) => b && b.camera && b.camera.action)
      .map((b) => ({
        globalAt: Number(b.globalAt || 0),
        sceneEnd: Number(b.sceneEnd ?? b.globalAt + 5),
        action: String(b.camera.action),
        target: b.camera.target ? String(b.camera.target) : null,
        position: Array.isArray(b.camera.position) ? b.camera.position : null,
        lookAt: Array.isArray(b.camera.lookAt) ? b.camera.lookAt : null,
        fov: typeof b.camera.fov === 'number' ? b.camera.fov : null,
        intensity: Number(b.camera.intensity ?? 0.08),
        duration: Math.max(0.05, Number(b.camera.duration ?? 0.22)),
        offsetX: Number(b.camera.offsetX ?? 0),
        offsetY: Number(b.camera.offsetY ?? 0),
        offsetZ: Number(b.camera.offsetZ ?? 0),
        angleY: Number(b.camera.angleY ?? 0)
      }))
      .sort((a, b) => a.globalAt - b.globalAt);
  }

  scheduleShot({
    id,
    take = 'dollyIn',
    start = 0,
    end = 2.5,
    anchor = [0, 0.85, 0],
    distance = 7.0,
    elevation = 1.45,
    fov = this.defaultFov,
    params = {}
  }) {
    this.shots.push({
      id,
      take,
      start,
      end,
      anchor: new THREE.Vector3(anchor[0], anchor[1], anchor[2]),
      distance,
      elevation,
      fov,
      params
    });
    this.shots.sort((a, b) => a.start - b.start);
  }

  _findActiveShotIndex(time) {
    for (let i = 0; i < this.shots.length; i++) {
      const shot = this.shots[i];
      const isLast = i === this.shots.length - 1;
      if (time >= shot.start && (time < shot.end || (isLast && time <= shot.end + 0.001))) {
        return i;
      }
    }
    return this.shots.length > 0 ? 0 : -1;
  }

  _evaluateShot(shot, time) {
    const takeFn = this.takes.get(shot.take) || this.takes.get('dollyIn');
    const duration = Math.max(0.001, shot.end - shot.start);
    const localTime = clamp(time - shot.start, 0, duration);
    const progress = clamp(localTime / duration, 0, 1);

    const state = takeFn({
      progress,
      time,
      localTime,
      duration,
      anchor: shot.anchor,
      distance: shot.distance,
      elevation: shot.elevation,
      baseFov: shot.fov,
      params: shot.params
    });

    return {
      position: state.position,
      lookAt: state.lookAt,
      fov: typeof state.fov === 'number' ? state.fov : shot.fov,
      roll: typeof state.roll === 'number' ? state.roll : 0
    };
  }

  syncAtTime(time) {
    const idx = this._findActiveShotIndex(time);
    if (idx < 0) return;

    const currShot = this.shots[idx];
    const currState = this._evaluateShot(currShot, time);

    let pos = currState.position;
    let lookAt = currState.lookAt;
    let fov = currState.fov;
    let roll = currState.roll;

    // Cross-blend determinístico com a câmera da cena anterior durante os primeiros `transitionDuration`s.
    if (idx > 0 && this.transitionDuration > 0) {
      const localTime = time - currShot.start;
      if (localTime >= 0 && localTime < this.transitionDuration) {
        const prevShot = this.shots[idx - 1];
        const prevState = this._evaluateShot(prevShot, prevShot.end);
        const blend = smootherstep(0, this.transitionDuration, localTime);

        pos = [
          lerp(prevState.position[0], currState.position[0], blend),
          lerp(prevState.position[1], currState.position[1], blend),
          lerp(prevState.position[2], currState.position[2], blend)
        ];
        lookAt = [
          lerp(prevState.lookAt[0], currState.lookAt[0], blend),
          lerp(prevState.lookAt[1], currState.lookAt[1], blend),
          lerp(prevState.lookAt[2], currState.lookAt[2], blend)
        ];
        fov = lerp(prevState.fov, currState.fov, blend);
        roll = lerp(prevState.roll, currState.roll, blend);
      }
    }

    // Aplica modificadores determinísticos de beats de câmera (`punchIn`, `snapAngle`, `microShake`).
    if (this.cameraBeats.length > 0) {
      pos = [pos[0], pos[1], pos[2]];
      lookAt = [lookAt[0], lookAt[1], lookAt[2]];

      for (const cb of this.cameraBeats) {
        const dt = time - cb.globalAt;
        if (dt < 0) continue;

        if (cb.action === 'punchIn' && dt <= cb.duration * 1.4) {
          // Zoom rápido e curto com ataque ágil e ease-out suave
          const attack = clamp(dt / Math.max(0.03, cb.duration * 0.28), 0, 1);
          const release = 1 - smootherstep(cb.duration * 0.28, cb.duration * 1.4, dt);
          const pulse = attack * release;
          const zoomAmt = clamp(cb.intensity, 0.01, 0.45) * pulse;
          fov = fov * (1 - zoomAmt * 1.35);
          // Aproxima levemente ao longo do vetor câmera -> alvo
          const dx = lookAt[0] - pos[0];
          const dy = lookAt[1] - pos[1];
          const dz = lookAt[2] - pos[2];
          pos[0] += dx * zoomAmt * 0.45;
          pos[1] += dy * zoomAmt * 0.45;
          pos[2] += dz * zoomAmt * 0.45;
        } else if (cb.action === 'snapAngle' && time < cb.sceneEnd) {
          // Corte seco para outro ângulo/preset nomeado ou offset relativo (mantém até o fim da cena ou próximo snapAngle)
          const preset = cb.target ? this.cameraPresets.get(cb.target) : null;
          const targetPos = cb.position || preset?.position || null;
          const targetLook = cb.lookAt || preset?.lookAt || null;
          const targetFov = cb.fov ?? preset?.fov ?? null;

          if (targetLook) {
            lookAt = [targetLook[0], targetLook[1], targetLook[2]];
          }
          if (targetPos) {
            let px = targetPos[0];
            let py = targetPos[1];
            let pz = targetPos[2];
            if (preset?.orbitSpeed) {
              const ang = dt * preset.orbitSpeed;
              const rx = px - lookAt[0];
              const rz = pz - lookAt[2];
              px = lookAt[0] + rx * Math.cos(ang) - rz * Math.sin(ang);
              pz = lookAt[2] + rx * Math.sin(ang) + rz * Math.cos(ang);
            }
            if (preset?.driftX || preset?.driftY) {
              px += Math.sin(dt * 0.7) * (preset.driftX || 0);
              py += Math.sin(dt * 0.55) * (preset.driftY || 0);
            }
            pos = [px, py, pz];
          } else if (cb.angleY !== 0) {
            const relX = pos[0] - lookAt[0];
            const relZ = pos[2] - lookAt[2];
            const cosA = Math.cos(cb.angleY);
            const sinA = Math.sin(cb.angleY);
            pos[0] = lookAt[0] + relX * cosA - relZ * sinA;
            pos[2] = lookAt[2] + relX * sinA + relZ * cosA;
          } else if (cb.offsetX !== 0 || cb.offsetY !== 0 || cb.offsetZ !== 0) {
            pos[0] += cb.offsetX;
            pos[1] += cb.offsetY;
            pos[2] += cb.offsetZ;
          }
          if (typeof targetFov === 'number') {
            fov = targetFov;
          }
          roll = 0;
        } else if (cb.action === 'microShake' && dt <= cb.duration) {
          // Tremor sutil e breve 100% determinístico
          const env = (1 - dt / cb.duration) ** 1.5;
          const amp = clamp(cb.intensity, 0.01, 0.3) * env;
          pos[0] += Math.sin(dt * 95) * amp * 0.55;
          pos[1] += Math.cos(dt * 118) * amp * 0.42;
          roll += Math.sin(dt * 82) * amp * 0.14;
        }
      }
    }

    this.camera.position.set(pos[0], pos[1], pos[2]);

    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    this._lookVec.set(lookAt[0], lookAt[1], lookAt[2]);
    this.camera.lookAt(this._lookVec);

    if (roll !== 0) {
      this.camera.rotateZ(roll);
    }
  }

  dispose() {
    this._unregisterSync?.();
  }
}
