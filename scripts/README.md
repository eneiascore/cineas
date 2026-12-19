# Scripts CLI & Automação

## `new-project.js` (Disponível)
Cria um novo projeto isolado em `projects/<slug>/` com toda a árvore padrão (`roteiro.json`, `references/`, `assets/models/`, `assets/images/`, `assets/audio/`, `output/`).

```bash
npm run new-project -- meu-novo-video
```

## `tts-gemini.js` (Disponível — Pipeline em 2 Fases)
Requer `GEMINI_API_KEY` configurada no `.env` (veja `.env.example`):

```bash
npm run tts -- --project=meu-novo-video
```

- **Fase A:** envia `contextoNarrativo` + todas as `cenas` para `GEMINI_TEXT_MODEL` e grava `direcaoVoz` (`tom`, `ritmo`, `instrucaoTTS`) em cada cena do `roteiro.json`.
- **Fase B:** chama `GEMINI_TTS_MODEL` com a `instrucaoTTS` + `fala`, converte o buffer PCM para `.wav` (24kHz, 16-bit mono, Node puro), salva em `projects/<projeto>/assets/audio/<cena.id>.wav` e sincroniza automaticamente `inicio`, `fim`, `audio` e `meta.duracao` no `roteiro.json`.

## `generate-tts.js` (Alternativa Offline Windows)
Geração local offline via voz nativa do Windows (`npm run tts:local -- <projeto>`).

## `render-pro.js` (Disponível — Exportação Pro MP4 1080×1920 @ 60 FPS)
```bash
npm run render -- --project=exemplo-storytelling
```
- Sobe automaticamente um servidor Vite temporário e abre `/?project=<projeto>&mode=render` via **Puppeteer** em `1080×1920` (`deviceScaleFactor: 1`).
- Executa `window.renderFrame(frame, fps)` para cada quadro, envia os PNGs via `image2pipe` para o `ffmpeg-static`, mixa todos os `.wav` das cenas com `adelay` + `amix` e salva `projects/<projeto>/output/final.mp4` (`libx264`, `yuv420p`, `aac`).
- Suporta `--max-frames=<N>` para testes rápidos e `--output=<nome.mp4>` para nome customizado.
