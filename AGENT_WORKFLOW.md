# AGENT_WORKFLOW.md — Protocolo Operacional para Agentes / CLI

Este documento define o fluxo exato que agentes de linha de comando (**Antigravity**, **Claude Code**, etc.) devem seguir para criar vídeos verticais 3D (`9:16` — `1080×1920`) neste repositório de forma **100% determinística** e **isolada por projeto**.

---

## Contexto Evolutivo Obrigatório (Antes de Criar Qualquer Projeto)
Antes de planejar, escrever roteiro ou gerar código para um novo vídeo, consulte apenas os arquivos enxutos de referência — **sem vasculhar projetos antigos inteiros**:
1. [playbooks/README.md](playbooks/README.md) (mapa rápido de leitura sob demanda)
2. [playbooks/formulas-aprovadas.json](playbooks/formulas-aprovadas.json) (estrutura de 4 cenas, beats de câmera/FX, SFX e gestos aprovados)
3. [src/models/index.js](src/models/index.js) (catálogo de modelos 3D reutilizáveis antes de modelar do zero)

> **Economia de Contexto:** sempre ignore pastas e artefatos pesados de mídia/saída (`output/`, `out/`, `outbox/`, `renders/`, arquivos `.mp4` e `.wav`) ao buscar ou ler contexto no repositório.

---

## Visão Geral do Fluxo (6 Passos Obrigatórios)

### Passo 1 — Criar o Projeto Isolado
Sempre inicialize um novo vídeo via CLI antes de criar qualquer arquivo:

```bash
npm run new-project -- <nome-do-projeto>
```

Isso gera automaticamente a árvore padrão obrigatória:

```text
projects/<nome-do-projeto>/
├── roteiro.json        # Roteiro narrativo (meta, contextoNarrativo, cenas)
├── references/         # Fotos de referência enviadas pelo usuário
├── assets/
│   ├── models/         # Modelos 3D .js procedurais gerados pela CLI
│   ├── images/         # Texturas ou recortes PNG 2.5D
│   └── audio/          # Áudios de narração (.mp3)
└── output/             # Vídeos exportados (.webm / .mp4)
```

> **Regra:** Nunca edite o núcleo (`src/core/`) para customizações específicas de um vídeo. Tudo que pertence a um vídeo deve ficar isolado dentro de `projects/<nome-do-projeto>/`.

---

### Passo 2 — Inspecionar as Fotos de Referência (`references/`)
Antes de escrever código 3D:
1. Liste e inspecione visualmente todas as imagens em `projects/<nome-do-projeto>/references/` (pessoas, produtos, embalagens, cenários).
2. Extraia uma ficha técnica visual estruturada:
   - **Formato geral do rosto e anatomia (CRÍTICO para avatares humanos):** avalie o formato real do rosto (quadrado, retangular, oval, alongado), largura das têmporas, definição do maxilar/queixo, altura da testa e como o corte de cabelo molda a silhueta facial.
   - **Silhueta corporal e proporções:** porte atlético/esguio/robusto, largura de ombros, caimento da roupa, acessórios marcantes (óculos, relógio, boné, fone, tênis).
   - **Paleta de cores calibrada para WebGL (`ACESFilmicToneMapping`):** escolha tons de pele ~15–20% mais profundos e quentes do que a amostra crua da foto, pois a iluminação de estúdio + ACESFilmic tende a clarear peles médias/morenas.
   - **Materiais PBR:** `flatShading: true` low-poly moderno em roupas, cabelo e acessórios estruturados; superfície suave (`roughness: 0.6–0.7`) no rosto; acetato brilhante em óculos; metal escovado em relógios/detalhes.

#### Direção de Arte Obrigatória para Avatares 3D Estilizados (Low-Poly Moderno)
Ao construir avatares humanos em `assets/models/*.js`, siga rigorosamente estas regras estéticas:
1. **Nunca use "cabeça de balão/ovo" genérica:** deforme os vértices da cabeça para refletir o formato real do rosto da foto (ex.: têmporas mais retas e maxilar definido para rostos quadrados/retangulares), garantindo estética atraente e proporcional.
2. **Cabelo como malha unificada esculpida (PROIBIDO bolinhas/esferas soltas):** modele o cabelo como uma única malha low-poly facetada (`flatShading: true`) alinhada à linha real da testa e das têmporas — nunca espalhe dezenas de esferas soltas tentando simular cabelo cacheado.
3. **Boca contínua e integrada à pele (PROIBIDO peças rosadas soltas):** use curvas contínuas (`TubeGeometry` / `CatmullRomCurve3`) em tom natural próximo ao da pele (marrom/terracota suave), sem cápsulas rosadas grossas nem bolinhas desconectadas nos cantos. Na pausa, exiba um sorriso limpo fechado; na fala, revele o subgrupo de boca aberta proporcional ao `setMouthOpen(valor)`.
4. **Olhos amendoados com pálpebras (evite olhos esbugalhados):** use pálpebra superior modelada contornando o olho e animada na piscada natural.
5. **Silhueta de corpo limpa (sem "ombreiras esféricas"):** construa o tronco com `LatheGeometry` em perfil atlético natural, mangas curtas cônicas encaixadas no ombro, calças facetadas low-poly e tênis limpos.
6. **Validação visual obrigatória:** após gerar o modelo `.js`, capture screenshots em `1080×1920` via Puppeteer e inspecione visualmente rosto, linha do cabelo, tom de pele, boca e enquadramento antes de liberar para o usuário.

---

### Passo 3 — Modelar o Asset 3D em Three.js (`assets/models/<nome-asset>.js`)
Crie o modelo 3D procedural em `projects/<nome-do-projeto>/assets/models/<nome-asset>.js` reproduzindo fielmente os traços, cores, roupas ou geometria extraídos de `references/`.

#### Contrato Obrigatório (`createModel(THREE)`)
- **NÃO** faça `import * as THREE from 'three'` dentro do arquivo de modelo — use o parâmetro `THREE` recebido em `createModel(THREE)` para garantir compatibilidade direta em dev e produção.
- Exporte exatamente `export function createModel(THREE)` retornando `{ group, controls }`:

```js
export function createModel(THREE) {
  const group = new THREE.Group();
  group.name = 'cli-model:meu-asset';

  // Monte geometrias, materiais PBR e hierarquia de pivôs articulados...

  const controls = {
    // Recomendado para personagens (`character`):
    // Agenda transições determinísticas na Timeline GSAP (`tl`) a partir de `inicio`.
    setPose(poseName, tl = null, inicio = 0) {
      // Poses padrão do motor: 'idle', 'apresentacao', 'tensao', 'revelacao', 'celebracao'
    },

    // Recomendado para personagens: abertura da boca normalizada (0..1)
    setMouthOpen(valor = 0) {},

    // Opcional: sincroniza detalhes luminosos com a paleta do beat atual
    setAccentColor(color) {},

    // Opcional: micro-animações 100% determinísticas baseadas em `time` (NUNCA Date.now/Clock)
    updateAtTime(time) {}
  };

  return { group, controls };
}
```

#### Regras Críticas de Determinismo
- **PROIBIDO** usar `THREE.Clock()`, `Date.now()`, `performance.now()`, `requestAnimationFrame` ou `Math.random()` dentro do modelo.
- Para micro-animações (`updateAtTime(time)`), use um nó filho dedicado (ex.: `breathNode`) separado dos nós animados por `setPose(poseName, tl, inicio)` para evitar conflito com os tweens do GSAP ao arrastar o scrubber para trás.
- Use `projects/exemplo-storytelling/assets/models/protagonista.js` como implementação de referência completa.

#### Ordem de Resolução Automática no Motor
Quando o `roteiro.json` referencia `"modelo": "protagonista"` (ou em `cena.produto.modelo`):
1. `projects/<projeto>/assets/models/<nome>.js` (módulo procedural criado pela CLI seguindo `createModel(THREE)`).
2. Fallback procedural estilizado embutido (garante que a cena nunca quebre caso o arquivo ainda não exista).

---

### Passo 4 — Escrever / Atualizar `projects/<nome-do-projeto>/roteiro.json`
Conecte os modelos criados às cenas, `beats` narrativos, módulos e `takes`:

```json
{
  "meta": {
    "titulo": "Título do Vídeo",
    "fps": 60,
    "duracao": 10
  },
  "contextoNarrativo": {
    "tema": "Resumo do tema",
    "personagem": {
      "modelo": "protagonista"
    },
    "paleta": {
      "gancho": { "corFundo": "#070e1f", "corDestaque": "#38bdf8", "fogDensidade": 0.036 },
      "conflito": { "corFundo": "#1c0817", "corDestaque": "#f43f5e", "fogDensidade": 0.068 },
      "virada": { "corFundo": "#110a29", "corDestaque": "#a855f7", "fogDensidade": 0.044 },
      "resolucao": { "corFundo": "#051a16", "corDestaque": "#10b981", "fogDensidade": 0.03 }
    }
  },
  "cenas": [
    {
      "id": "cena-01",
      "inicio": 0,
      "fim": 2.5,
      "beat": "gancho",
      "modulo": "motion",
      "take": "dollyIn",
      "fala": "Texto falado na cena (exibido na legenda e usado no futuro TTS).",
      "elementos": ["cenario_estudio", "grid_neon", "particulas_atmosfera", "card_glass"],
      "personagem": { "pose": "apresentacao", "boca": 0.85 }
    }
  ]
}
```

#### Vocabulário Suportado pelo Núcleo
- **Beats narrativos (`beat`):** `gancho`, `conflito`, `virada`, `resolucao`
- **Módulos (`modulo`):** `motion` (motion graphics / cards / grids) | `showcase` (produto no pedestal — suporta `"produto": { "tipo": "model", "modelo": "nome-asset" }` ou `{ "tipo": "photo", "imagem": "foto.png" }`)
- **Takes (`take`):** `dollyIn`, `orbitSlow`, `whipPan`, `macroSweep`, `handheld`
- **Elementos (`ProceduralFactory`):** `cenario_estudio`, `grid_neon`, `pedestal`, `particulas_atmosfera`, `card_glass`, `esfera_energia`
- **Poses padrão (`personagem.pose`):** `idle`, `apresentacao`, `tensao`, `revelacao`, `celebracao`
- **Cenário 3D persistente (`contextoNarrativo.cenario.modelo`):** carrega um módulo `.js` contínuo em `projects/<projeto>/assets/models/` que recebe `(time, { sceneIndex, beat, localTime, cenas, beatState })`.

#### Padrão Oficial de Roteiro e Template de Referência (`projects/pausa-no-tempo/`)
Use **`projects/pausa-no-tempo/`** como **modelo oficial de referência** (*template*) para todos os próximos vídeos do `cineas`:
- **Estrutura de referência:** [projects/pausa-no-tempo/roteiro.json](projects/pausa-no-tempo/roteiro.json) (4 cenas com `ambience` opcional, `beats` declarativos, `screenWash` após o gancho, direção de câmera e evolução de luz) + cenário 3D isolado em `assets/models/` consumindo `beatState` sem acoplar lógica específica ao motor global.
- **Arco padrão das 4 cenas:**
  1. **Cena 1 (Gancho + Quebra):** frase inicial curta e direta, seguida imediatamente de um **beat de quebra rápida** (`sfx` de impacto + `screenWash` + troca de estado/ângulo).
  2. **Cena 2 (Desenvolvimento):** ritmo mais ágil com `snapAngle` (`whoosh.wav`) e `pop.wav` + `highlight` sutis nos destaques.
  3. **Cena 3 (Virada / Realidade):** aproximação de câmera (close-up) + mudança sutil de luz (`lightShift`) + SFX de tensão/atenção (`clock_tick.wav` / `microShake`).
  4. **Cena 4 (Fechamento / CTA):** abertura de plano (dolly-out) + retorno ao normal (`unfreeze` se aplicável) + `whoosh.wav` suave.

#### Sistema Declarativo de `ambience` e `beats` (SFX + Câmera + FX)
Cada cena aceita opcionalmente `ambience` e um array `beats` (100% determinísticos no `npm run dev` e no `render-pro.js`):
- **Resolução de SFX/Ambiência:** busca primeiro em `projects/<projeto>/assets/sfx/<arquivo>` e faz fallback para a biblioteca global `assets/sfx/<arquivo>` (placeholders sintéticos gerados automaticamente por `node scripts/generate-sfx.js`: `snap.wav`, `whoosh.wav`, `clock_tick.wav`, `pop.wav`, `rain_loop.wav`).
- **`ambience` (áudio contínuo em loop — usar apenas quando coerente com a narrativa):** `{ "file": "rain_loop.wav", "gain": 0.18, "fadeIn": 0.4, "fadeOutAt": 3.4, "fadeOutDuration": 0.25 }`.
- **`beats[]` (eventos pontuais relativos ao início da cena em `at` segundos):**
  - `sfx`: `{ "file": "snap.wav", "gain": 0.45 }` — disparado uma única vez por passagem no preview e mixado via `adelay` + `volume` no FFmpeg.
  - `camera.action`: `punchIn` (zoom rápido com ease-out), `snapAngle` (corte seco para outro ângulo/offset) ou `microShake` (tremor curto).
  - `fx` (objeto ou array de ações): `screenWash` (cobertura breve de 100% da viewport em `duration` ~`0.25s–0.35s`: sobe rápido em ~`0.08s` até `maxOpacity` 85–95% e desce com ease-out suave em ~`0.22s`), `lightShift` (`lightTint` + `rimBoost`), `flash` (pulso curto de brilho), `freeze` / `unfreeze` (trava/retoma partículas e objetos no `beatState`) e `highlight` (pulso de destaque visual).

#### Regra Permanente de Quadro Limpo: Debug Técnico vs. Conteúdo Editorial
Separe rigorosamente o que pertence à interface de desenvolvimento do que pertence ao quadro do vídeo (`1080×1920`, tanto no preview `npm run dev` quanto no `npm run render`):
- **PROIBIDO NO QUADRO (Overlays de Debug Técnico):** nunca desenhe sobre o canvas ou no export qualquer HUD, pill, badge ou metadado interno do motor — como `BEAT • MÓDULO • TAKE` (ex.: *"RESOLUÇÃO • MOTION • DOLLYIN"*), ID técnico da cena, resolução, FPS, timecode, barra de progresso da cena ou status de render. Todo metadado útil para edição deve viver **exclusivamente fora do palco do vídeo** (barra superior, rodapé de timeline ou painel lateral do editor em `Hud.js`), sendo completamente ausente em `?mode=render`.
- **PERMITIDO E PROTEGIDO (Elementos Informativos / Narrativos da Cena):** preserve sempre todos os elementos editoriais e didáticos que fazem parte da história do vídeo — como callouts/etiquetas 3D explicando peças de um objeto (ex.: `ÍMÃ FIXO`, `BOBINA DE COBRE`, `MEMBRANA` em `src/models/fone-driver.js`), legendas dinâmicas da fala, títulos, cards editoriais (`card_glass`) e efeitos cinematográficos (`screenWash`, `flash`, vinheta).

---

### Passo 5 — Gerar Narração Inteligente com Gemini TTS (`npm run tts`)
Após concluir o `roteiro.json`, gere a direção de atuação por cena e os áudios `.wav` sincronizados:

```bash
npm run tts -- --project=<nome-do-projeto>
```

O pipeline de `scripts/tts-gemini.js` executa automaticamente **2 fases**:
1. **Fase A (Casting + Direção de Locutor Profissional):** envia `contextoNarrativo`, `personagem`, `cenas` (com `beats`), catálogo de vozes e `--voice-hint` (opcional) para `GEMINI_TEXT_MODEL` (`gemini-3.5-flash-lite`). Define automaticamente `voiceName`, `estiloBase` (sempre priorizando naturalidade humana estilo Jarvis/apresentador tech — nunca "robótico/sintético"), `ancoraRitmo` global para consistência entre cortes, `falaTTS` (pontuação adaptada para locução com `...` e `—`, mantendo `fala` limpa nas legendas) e `direcaoVoz` em cada cena do `roteiro.json`.
2. **Fase B (Gemini TTS + Sincronia Automática):** envia `falaTTS` + `ancoraRitmo` + direção da cena para `GEMINI_TTS_MODEL` (`gemini-3.8-flash-tts`), converte para `.wav` (`24kHz`, 16-bit mono) em `projects/<nome>/assets/audio/<cena.id>.wav`, calcula a duração exata e atualiza automaticamente `inicio`, `fim`, `audio` e `meta.duracao` no `roteiro.json` (com pausa natural de `0.25s` entre cenas).

> **Dica:** Para regenerar os áudios após editar manualmente `falaTTS` ou `direcaoVoz` no `roteiro.json`, use `--skip-direction`:
> `npm run tts -- --project=<nome-do-projeto> --skip-direction`

> **Trilha de Fundo Opcional:** Se quiser música de fundo no render final, basta colocar um arquivo `bg.mp3` (ou `bg.wav`) em `projects/<nome-do-projeto>/assets/audio/`. O `render-pro.js` detecta automaticamente e mixa em `-24dB` com fade-out suave nos últimos `1.5s`.

> **Pré-requisito:** configure `GEMINI_API_KEY` no arquivo `.env` (baseado em `.env.example`). Projetos sem TTS rodado continuam funcionando normalmente no `npm run dev` com fallback procedural de lip-sync.

---

### Passo 6 — Validar no `npm run dev` e Exportar Pro (`npm run render`)
1. Inicie o servidor:
   ```bash
   npm run dev
   ```
2. Abra no navegador o projeto recém-criado:
   - **Preview com HUD, Áudio Sincronizado e Exportação WebM:** `http://localhost:5173/?project=<nome-do-projeto>`
   - **Modo Render Headless (sem HUD):** `http://localhost:5173/?project=<nome-do-projeto>&mode=render`
3. Verifique:
   - O badge da HUD exibe `JS 3D` (confirmando que `assets/models/<nome>.js` foi carregado sem cair no fallback).
   - O `AudioSync.js` toca o áudio `.wav` a partir do offset exato ao dar Play ou arrastar o scrubber, e silencia ao pausar ou em `?mode=render`.
   - `getAmplitudeAt(t)` sincroniza a boca do personagem (`setMouthOpen`) ao volume real da voz de forma 100% determinística (inclusive quadro a quadro via `window.renderFrame(150, 60)`).
   - `npm run build` compila sem erros.
4. Para exportar o vídeo final Pro em `1080×1920` (`.mp4` H.264 + AAC) com **masterização automática de voz** (`highpass 80Hz`, compressor, EQ `150Hz`/`4kHz` e `loudnorm -14 LUFS`) e mixagem automática de `bg.mp3` (se presente):
   ```bash
   # Qualidade máxima 60 FPS (padrão do roteiro):
   npm run render -- --project=<nome-do-projeto>

   # Render mais rápido em 30 FPS:
   npm run render -- --project=<nome-do-projeto> --fps=30
   ```
   O arquivo final é salvo em `projects/<nome-do-projeto>/output/final.mp4`.
