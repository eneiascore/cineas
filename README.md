# Cineas 3D — Motor Vertical 9:16 (AI-Native / CLI-First)

Motor modular e **100% determinístico** para criação de vídeos verticais 3D (`1080×1920` — Reels, TikTok, Shorts) dirigido por roteiro JSON, construído com **Vite + JavaScript puro (ES Modules) + Three.js + GSAP**.

Projetado para ser operado tanto por humanos quanto por agentes CLI (**Antigravity**, **Claude Code**, etc.), com **projetos isolados em `projects/`** e criação de modelos 3D procedurais em Three.js diretamente a partir de fotos de referência.

---

## Stack
- **Vite** + JavaScript (ES Modules, sem framework de UI)
- **Three.js** (`WebGLRenderer` 1080×1920 + PBR + sombras + overlay 2D in-canvas)
- **GSAP** (`gsap.timeline({ paused: true })` determinístico + `AnimationMixer.setTime`)
- **Node.js** (CLI de projetos e automações futuras)

---

## Quick Start

### 1. Instalar dependências e rodar o projeto de exemplo
```bash
npm install
npm run dev
```
Abra `http://localhost:5173` (carrega automaticamente `?project=exemplo-storytelling` com o modelo CLI `protagonista.js`).

### 2. Criar um novo projeto isolado via CLI
```bash
npm run new-project -- meu-video
```
Isso cria a pasta completa `projects/meu-video/`:
- `projects/meu-video/roteiro.json` — roteiro narrativo do vídeo
- `projects/meu-video/references/` — coloque aqui fotos de referência (pessoas, produtos, cenários)
- `projects/meu-video/assets/models/` — modelos 3D `.js` criados pela CLI (ou `.glb` futuros)
- `projects/meu-video/assets/images/` — texturas ou recortes PNG 2.5D
- `projects/meu-video/assets/audio/` — áudios `.mp3`
- `projects/meu-video/output/` — vídeos exportados

Depois abra `http://localhost:5173/?project=meu-video` (ou selecione o projeto diretamente no dropdown da HUD).

### 3. Gerar Narração Inteligente com Gemini TTS (Opcional / Produção)
1. Copie `.env.example` para `.env` e configure `GEMINI_API_KEY`, `GEMINI_TTS_MODEL` (ex: `gemini-2.5-flash-preview-tts` ou `gemini-3.8-flash-tts`) e `GEMINI_VOICE_NAME` (ex: `Aoede`).
2. Execute o pipeline de 2 fases (Direção de Atuação + Geração `.wav` + Sincronia automática de `inicio`/`fim` no `roteiro.json`):
```bash
npm run tts -- --project=meu-video
```
> Projetos que ainda não rodaram o TTS funcionam normalmente no `npm run dev` com fallback procedural de lip-sync.

### 4. Exportação Pro em MP4 (`1080×1920 @ 60 FPS` com Áudio Mixado)
Renderiza quadro a quadro de forma 100% determinística via Puppeteer + FFmpeg (`libx264` + `yuv420p` + `aac`), pronto para Instagram Reels, TikTok e WhatsApp:
```bash
npm run render -- --project=exemplo-storytelling
```
O vídeo final é salvo automaticamente em `projects/<nome>/output/final.mp4`.

### 5. Fluxo com Agentes CLI (Antigravity / Claude Code)
Consulte o protocolo completo em **[AGENT_WORKFLOW.md](./AGENT_WORKFLOW.md)**:
1. Rode `npm run new-project -- <nome>`.
2. Coloque fotos de referência em `projects/<nome>/references/`.
3. Peça ao agente CLI para inspecionar `references/`, gerar o modelo 3D em `projects/<nome>/assets/models/<asset>.js` seguindo o contrato `createModel(THREE)` e atualizar `projects/<nome>/roteiro.json`.
4. Rode `npm run tts -- --project=<nome>` para gerar direção de voz (`direcaoVoz`), áudios `.wav` e tempos sincronizados.
5. Valide no `npm run dev` (`?project=<nome>`) e exporte em MP4 Pro via `npm run render -- --project=<nome>` (ou protótipo rápido `.webm` pela HUD).

---

## Arquitetura Modular

```text
├── projects/                     # Projetos de vídeo isolados
│   └── exemplo-storytelling/
│       ├── roteiro.json
│       ├── references/
│       ├── assets/
│       │   ├── models/protagonista.js   # Exemplo do contrato createModel(THREE)
│       │   ├── images/
│       │   └── audio/
│       └── output/
├── scripts/
│   ├── new-project.js            # Gerador CLI de projetos
│   ├── tts-gemini.js             # Pipeline Gemini TTS em 2 fases (Casting + Direção de Voz + WAV + Sincronia)
│   └── render-pro.js             # Exportação Pro 1080×1920 @ 60fps MP4 (Puppeteer + FFmpeg + mixagem de áudio)
├── src/
│   ├── core/                     # Núcleo desacoplado (Engine, Timeline, AudioSync, Director, AssetLoader, ProceduralFactory, ModuleRegistry, Recorder)
│   ├── takes/                    # Movimentos de câmera determinísticos (dollyIn, orbitSlow, whipPan, macroSweep, handheld)
│   ├── actors/                   # CharacterRig (.js -> .glb -> fallback procedural)
│   ├── modules/
│   │   ├── storytelling/         # Orquestrador narrativo global (beats, paleta, fog, luzes, direção)
│   │   ├── showcase/             # Especialização para produtos/objetos 3D e 2.5D
│   │   └── motion/               # Especialização para motion graphics e dicas tech
│   ├── ui/Hud.js                 # HUD com seletor de projeto, beat atual, legenda, scrubber e exportação WebM
│   └── main.js                   # Bootstrap dinâmico (?project=<nome>&mode=render)
└── AGENT_WORKFLOW.md             # Manual operacional completo para agentes CLI
```

### Modo Render Headless
Acesse `http://localhost:5173/?project=<nome>&mode=render` para ocultar completamente a HUD e controlar quadro a quadro via:
```js
window.renderFrame(frameNumber, fps = 60);
```

---

## Roadmap Futuro
- **Image-to-3D Externo (Opcional):** Integração com APIs externas de geração `.glb` a partir de `references/`, plugando diretamente no fallback automático `.js → .glb → procedural` já pronto no `AssetLoader.js`.
