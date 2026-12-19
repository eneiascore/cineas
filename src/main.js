import './style.css';
import { Engine } from './core/Engine.js';
import { Timeline } from './core/Timeline.js';
import { Director } from './core/Director.js';
import { AssetLoader } from './core/AssetLoader.js';
import { AudioSync } from './core/AudioSync.js';
import { ProceduralFactory } from './core/ProceduralFactory.js';
import { ModuleRegistry } from './core/ModuleRegistry.js';
import { Recorder } from './core/Recorder.js';
import { StorytellingModule } from './modules/storytelling/StorytellingModule.js';
import { ShowcaseModule } from './modules/showcase/ShowcaseModule.js';
import { MotionModule } from './modules/motion/MotionModule.js';
import { Hud } from './ui/Hud.js';

const DEFAULT_PROJECT = 'exemplo-storytelling';

async function fetchAvailableProjects() {
  try {
    const res = await fetch('/__cineas__/projects');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.projects) && data.projects.length > 0) {
        return data.projects;
      }
    }
  } catch {
    // Fallback silencioso caso o endpoint auxiliar não esteja disponível.
  }
  return [DEFAULT_PROJECT];
}

async function loadProjectRoteiro(projectName) {
  const url = `/projects/${encodeURIComponent(projectName)}/roteiro.json`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Projeto "${projectName}" não encontrado (${url} retornou HTTP ${res.status}). ` +
        `Crie com: npm run new-project -- ${projectName}`
    );
  }
  return res.json();
}

async function bootstrap() {
  const params = new URLSearchParams(window.location.search);
  const renderMode = params.get('mode') === 'render';
  const projectName = (params.get('project') || DEFAULT_PROJECT).trim() || DEFAULT_PROJECT;

  if (renderMode) {
    document.body.classList.add('render-mode');
  }

  const appRoot = document.getElementById('app');
  const stageContainer = document.getElementById('stage-container');

  const [availableProjects, roteiro] = await Promise.all([
    fetchAvailableProjects(),
    loadProjectRoteiro(projectName)
  ]);

  document.title = `${roteiro.meta?.titulo || projectName} — Cineas 3D`;

  const fps = roteiro.meta?.fps || roteiro.fps || 60;
  const duration = roteiro.meta?.duracao || roteiro.duration || 10;

  // 1. Núcleo desacoplado (Core).
  const engine = new Engine(stageContainer, { renderMode });
  const timeline = new Timeline({
    fps,
    duration,
    onRender: () => engine.render()
  });
  const assetLoader = new AssetLoader(engine.renderer, { projectName });
  const audioSync = new AudioSync({ renderMode });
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
    audioSync,
    proceduralFactory,
    registry,
    projectName
  };

  // 3. Orquestrador narrativo global (Prioridade Máxima).
  const storytelling = registry.resolve('storytelling', coreContext);
  await storytelling.loadScript(roteiro);

  const recorder = new Recorder(engine.canvas, timeline, audioSync, engine);

  // 4. API determinística global para renderização headless (Puppeteer + FFmpeg).
  window.renderFrame = (frameNumber, targetFps = fps) => {
    const safeFps = Number(targetFps) > 0 ? Number(targetFps) : fps;
    const frame = Math.max(0, Number(frameNumber) || 0);
    const targetTime = Math.max(0, Math.min(timeline.duration, frame / safeFps));

    engine.ensureInternalResolution();
    timeline.pause();
    timeline.seekTime(targetTime);
    engine.render();

    return {
      project: projectName,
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
    renderMode,
    availableProjects
  };

  // 5. HUD interativa com seletor de projeto (oculta automaticamente em ?mode=render).
  if (!renderMode) {
    new Hud(appRoot, {
      timeline,
      recorder,
      roteiro,
      storytelling,
      audioSync,
      projectName,
      availableProjects
    });
  }

  // Renderiza o quadro inicial exato (Frame 0) e sinaliza prontidão para Puppeteer.
  window.renderFrame(0, fps);
  window.__CINEAS_READY__ = true;
}

bootstrap().catch((error) => {
  console.error('[Cineas 3D] Erro na inicialização:', error);
  const appRoot = document.getElementById('app');
  if (appRoot) {
    appRoot.innerHTML = `
      <div class="cineas-error">
        <strong>Erro ao carregar projeto</strong><br />
        ${String(error.message || error)}
      </div>
    `;
  }
});
