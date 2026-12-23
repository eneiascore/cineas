# Playbooks do Cineas — Contexto Evolutivo Enxuto

Esta pasta concentra as decisões, fórmulas e aprendizados validados do **Cineas** em arquivos curtos para economizar leitura de contexto na CLI.

## Regra de Ouro (Leitura Sob Demanda)
Antes de planejar ou criar um novo episódio, **não vasculhe projetos antigos inteiros** nem pastas pesadas (`output/`, `out/`, `outbox/`, `renders/`, `.mp4`, `.wav`). Leia apenas os arquivos abaixo conforme a necessidade:

| Arquivo | Quando ler |
| --- | --- |
| [`identidade-canal.md`](./identidade-canal.md) | Sempre ao escrever roteiro de um episódio do `@cineas.explica` (tom, assinatura e fechamento). |
| [`formulas-aprovadas.json`](./formulas-aprovadas.json) | Sempre antes de montar `roteiro.json` (estrutura de 4 cenas, beats de câmera/FX, SFX e gestos). |
| [`regras-e-armadilhas.md`](./regras-e-armadilhas.md) | Sempre antes de mexer em visual, overlay, áudio ou render (Quadro Limpo, `falaTTS`, FPS). |
| [`historico-episodios.md`](./historico-episodios.md) | Ao iniciar um novo tema (evitar repetição e reaproveitar modelos) e ao fechar um episódio aprovado. |
| [`../src/models/index.js`](../src/models/index.js) | Sempre antes de modelar um novo objeto 3D, para reutilizar modelos já existentes. |

## Manutenção
Ao aprovar um novo episódio, adicione apenas uma entrada curta em `historico-episodios.md` e atualize `formulas-aprovadas.json` somente se surgir um padrão novo reutilizável.
