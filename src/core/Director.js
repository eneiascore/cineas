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
    this.defaultFov = camera.fov;

    this._lookVec = new THREE.Vector3();
    this._unregisterSync = this.timeline.registerSyncHandler((time) => this.syncAtTime(time));
  }

  registerTake(name, takeFn) {
    this.takes.set(name, takeFn);
  }

  clearShots() {
    this.shots = [];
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
