# Scripts de Automação (Etapas Futuras)

Esta pasta concentrará os scripts Node.js para produção automatizada em alta qualidade:

## `tts-gemini.js` (Etapa 2 — Narração com Gemini TTS)
- Lê o arquivo de roteiro em `src/roteiros/<roteiro>.json`.
- Envia o texto de `narracao` de cada cena para a API Gemini TTS.
- Salva os arquivos de áudio gerados em `public/assets/audio/` e atualiza opcionalmente os tempos de `inicio`/`fim` do roteiro conforme a duração real da voz.

## `render-pro.js` (Etapa 3 — Renderização Determinística Lossless)
- Sobe o servidor Vite localmente e abre a aplicação via **Puppeteer** com viewport `1080x1920` e query string `?mode=render` (que oculta a HUD).
- Itera de `frame = 0` até `duration * fps - 1`, chamando `await page.evaluate((f, fps) => window.renderFrame(f, fps), frame, fps)`.
- Captura cada frame exato em PNG/stream e envia via pipe para o **FFmpeg** (junto com as faixas de `public/assets/audio/`) para gerar o vídeo final `.mp4` (H.264/HEVC, 1080x1920, 60fps).
