import * as THREE from 'three';
import { BUILTIN_TAKES } from '../takes/index.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Director cinematográfico determinístico.
 * Aplica Takes de câmera na timeline avaliando o estado exato da câmera em qualquer tempo `t`,
 * garantindo reconstrução perfeita ao arrastar o scrubber para frente ou para trás.
 */
export class Director {
  constructor(camera, timeline) {
    this.camera = camera;
    this.timeline = timeline;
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

  /**
   * Agenda um Take cinematográfico para um intervalo [start, end] da timeline.
   */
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

  getActiveShot(time) {
    for (let i = 0; i < this.shots.length; i++) {
      const shot = this.shots[i];
      const isLast = i === this.shots.length - 1;
      if (time >= shot.start && (time < shot.end || (isLast && time <= shot.end + 0.001))) {
        return shot;
      }
    }
    return this.shots[0] || null;
  }

  syncAtTime(time) {
    const shot = this.getActiveShot(time);
    if (!shot) return;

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

    this.camera.position.set(state.position[0], state.position[1], state.position[2]);

    const targetFov = typeof state.fov === 'number' ? state.fov : shot.fov;
    if (Math.abs(this.camera.fov - targetFov) > 0.01) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    this._lookVec.set(state.lookAt[0], state.lookAt[1], state.lookAt[2]);
    this.camera.lookAt(this._lookVec);

    if (typeof state.roll === 'number' && state.roll !== 0) {
      this.camera.rotateZ(state.roll);
    }
  }

  dispose() {
    this._unregisterSync?.();
  }
}
