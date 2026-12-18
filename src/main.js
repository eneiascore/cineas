import './style.css';
import roteiro from './roteiros/exemplo.json';
import { Engine } from './core/Engine.js';
import { Timeline } from './core/Timeline.js';
import { AssetLoader } from './core/AssetLoader.js';
import { Recorder } from './core/Recorder.js';
import { SceneBuilder } from './scenes/SceneBuilder.js';
import { Hud } from './ui/Hud.js';

async function bootstrap() {
  const params = new URLSearchParams(window.location.search);
  const renderMode = params.get('mode') === 'render';

  if (renderMode) {
    document.body.classList.add('render-mode');
  }

  const appRoot = document.getElementById('app');
  const stageContainer = document.getElementById('stage-container');

  const fps = roteiro.fps || 60;
  const duration = roteiro.duration || 6;

  const engine = new Engine(stageContainer, { renderMode });
  const assetLoader = new AssetLoader(engine.renderer);

  let sceneBuilder = null;

  const timeline = new Timeline({
    fps,
    duration,
    onRender: (state) => {
      if (sceneBuilder) {
        sceneBuilder.syncAtTime(state.time);
      }
      engine.render();
    }
  });

  sceneBuilder = new SceneBuilder(engine, timeline, assetLoader);
  await sceneBuilder.build(roteiro);

  const recorder = new Recorder(engine.canvas, timeline);

  // API determinística global para renderização headless (Puppeteer + FFmpeg).
  window.renderFrame = (frameNumber, targetFps = fps) => {
    const safeFps = Number(targetFps) > 0 ? Number(targetFps) : fps;
    const frame = Math.max(0, Number(frameNumber) || 0);
    const targetTime = Math.max(0, Math.min(timeline.duration, frame / safeFps));

    timeline.pause();
    timeline.seekTime(targetTime);
    sceneBuilder.syncAtTime(targetTime);
    engine.render();

    return {
      frame,
      fps: safeFps,
      time: targetTime,
      duration: timeline.duration
    };
  };

  // Referência de inspeção para debug e scripts de automação futuros.
  window.__CINEAS__ = {
    engine,
    timeline,
    sceneBuilder,
    recorder,
    roteiro,
    renderMode
  };

  // Monta HUD apenas fora do modo ?mode=render.
  if (!renderMode) {
    new Hud(appRoot, { timeline, recorder, roteiro });
  }

  // Renderiza o quadro inicial exato (frame 0).
  window.renderFrame(0, fps);
}

bootstrap().catch((error) => {
  console.error('[Cineas 3D] Erro na inicialização:', error);
});
