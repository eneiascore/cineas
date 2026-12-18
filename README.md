# 🎬 Motor de Vídeos 3D Verticais (Three.js)

Motor programático para criação de vídeos verticais **9:16 (`1080x1920`)** voltados para Reels, TikTok e Shorts. O projeto transforma roteiros estruturados em JSON em animações 3D determinísticas, combinando elementos procedurais, fotos em 2.5D, modelos `.glb` e narração gerada por IA.

## ✨ Recursos
- **Timeline Determinística:** Animações frame-a-frame controladas via GSAP (sem dependência de `requestAnimationFrame` em tempo real).
- **Orientado a Roteiro:** Cenas, textos, cores e tempos configurados em arquivos `.json`.
- **Suporte Híbrido de Assets:** Objetos procedurais em Three.js, fotos PNG em espaço 3D (2.5D) e modelos `.glb`/`.gltf`.
- **Exportação Dupla:**
  - *Protótipo rápido:* Gravação direta no navegador via `MediaRecorder` (`.webm`).
  - *Qualidade Pro (Roadmap):* Renderização headless em 60 FPS via Node.js + Puppeteer + FFmpeg (`.mp4`).
- **Narração com IA (Roadmap):** Geração e sincronização automática de áudio a partir do roteiro usando Gemini TTS.

## 🛠️ Stack
- **Frontend / 3D:** Vite, JavaScript (ES Modules), Three.js, GSAP
- **Automação / Render:** Node.js, Puppeteer, FFmpeg, Gemini API

## 🚀 Como rodar localmente
```bash
npm install
npm run dev
