import './style.css';
import roteiro from './roteiros/exemplo-storytelling.json';
import { Engine } from './core/Engine.js';
import { Timeline } from './core/Timeline.js';
import { Director } from './core/Director.js';
import { AssetLoader } from './core/AssetLoader.js';
import { ProceduralFactory } from './core/ProceduralFactory.js';
import { ModuleRegistry } from './core/ModuleRegistry.js';
import { Recorder } from './core/Recorder.js';
import { StorytellingModule } from './modules/storytelling/StorytellingModule.js';
import { ShowcaseModule } from './modules/showcase/ShowcaseModule.js';
import { MotionModule } from './modules/motion/MotionModule.js';
import { Hud } from './ui/Hud.js';

async function bootstrap() {
  const params = new URLSearchParams(window.location.search);
  const renderMode = params.get('mode') === 'render';

  if (renderMode) {
    document.body.classList.add('render-mode');
  }

  const appRoot = document.getElementById('app');
  const stageContainer = document.getElementById('stage-container');

  const fps = roteiro.meta?.fps || roteiro.fps || 60;
  const duration = roteiro.meta?.duracao || roteiro.duration || 10;

  // 1. Núcleo desacoplado (Core).
  const engine = new Engine(stageContainer, { renderMode });
  const timeline = new Timeline({
    fps,
    duration,
    onRender: () => engine.render()
  });
  const assetLoader = new AssetLoader(engine.renderer);
  const proceduralFactory = new ProceduralFactory();
  const director = new Director(engine.camera, timeline);
  const registry = new ModuleRegistry();

  // 2. Registro de especializações (Princípio Aberto/Fechado).
  registry
    .register('storytelling', StorytellingModule)
    .register('showcase', ShowcaseModule)
    .register('motion', MotionModule);

  const coreContext = {
    engine,
    timeline,
    director,
    assetLoader,
    proceduralFactory,
    registry
  };

  // 3. Orquestrador narrativo global (Prioridade Máxima).
  const storytelling = registry.resolve('storytelling', coreContext);
  await storytelling.loadScript(roteiro);

  const recorder = new Recorder(engine.canvas, timeline);

  // 4. API determinística global para renderização headless (Puppeteer + FFmpeg).
  window.renderFrame = (frameNumber, targetFps = fps) => {
    const safeFps = Number(targetFps) > 0 ? Number(targetFps) : fps;
    const frame = Math.max(0, Number(frameNumber) || 0);
    const targetTime = Math.max(0, Math.min(timeline.duration, frame / safeFps));

    timeline.pause();
    timeline.seekTime(targetTime);
    engine.render();

    return {
      frame,
      fps: safeFps,
      time: targetTime,
      duration: timeline.duration,
      narrative: storytelling.getNarrativeStateAtTime(targetTime)
    };
  };

  // Referência pública para inspeção, automação e extensão em runtime.
  window.__CINEAS__ = {
    ...coreContext,
    storytelling,
    recorder,
    roteiro,
    renderMode
  };

  // 5. HUD interativa (oculta automaticamente em ?mode=render).
  if (!renderMode) {
    new Hud(appRoot, {
      timeline,
      recorder,
      roteiro,
      storytelling
    });
  }

  // Renderiza o quadro inicial exato (Frame 0).
  window.renderFrame(0, fps);
}

bootstrap().catch((error) => {
  console.error('[Cineas 3D] Erro na inicialização:', error);
});
