# Regras Permanentes e Armadilhas Conhecidas

## 1. Regra do Quadro Limpo (Preview e `npm run render`)
- **PROIBIDO no quadro (`1080×1920`):** qualquer HUD, badge, pill ou texto técnico de debug sobreposto ao vídeo (ex.: *"RESOLUÇÃO • MOTION • DOLLYIN"*, ID da cena, FPS, barra de progresso de cena, timecode ou placeholder/caixa atrás das legendas). Metadados técnicos ficam **apenas** na barra superior, timeline ou inspetor lateral do editor (`npm run dev`).
- **PERMITIDO E PROTEGIDO no quadro:** elementos editoriais e didáticos do conteúdo — callouts/etiquetas 3D explicando peças do objeto (`ÍMÃ FIXO`, `BOBINA DE COBRE`, `MEMBRANA`), legendas dinâmicas palavra por palavra, títulos, `card_glass` e transições (`screenWash`, `flash`).

## 2. Roteiro e Locução (`fala` vs. `falaTTS`)
- Mantenha `fala` limpa e correta para exibição nas legendas dinâmicas.
- Use `falaTTS` separada com adaptações fonéticas e pontuação de locutor (ex.: `"dá plêi"`, `"cineas ponto explica"`, reticências `...` para respiros naturais).
- Após rodar `npm run tts`, revise os tempos `at` dos `beats` caso a duração real do áudio mude significativamente em relação à estimativa inicial.

## 3. Áudio e Ambiência
- Prefira **silêncio limpo** (`ambience` vazia/omitida) quando o foco for clareza da voz + SFX pontuais (`whoosh.wav`, `snap.wav`, `pop.wav`). Só adicione `ambience` contínua quando fizer sentido narrativo direto.

## 4. Renderização e Performance
- **FPS padrão recomendado para exportação:** `30 FPS` (`npm run render -- --project=<nome> --fps=30`) para bom equilíbrio entre fluidez e tempo de render (use 50/60 FPS apenas quando solicitado explicitamente).
- **Reuso de modelos:** consulte `src/models/index.js` antes de criar geometria nova para evitar duplicação entre projetos.
