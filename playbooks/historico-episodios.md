# Histórico de Episódios — @cineas.explica

## Episódio 1 — Como um fone de ouvido cria som do nada?
- **Projetos:** `como-funciona-fone` (base) e `como-funciona-fone-gestos` (versão com gesticulação procedural exportada em 50 FPS).
- **O que funcionou:** assinatura *"Deixa que eu te explico."* + `snap.wav` + `screenWash` `#e0f2fe` para vista explodida; callouts 3D (`ÍMÃ FIXO`, `BOBINA DE COBRE`, `MEMBRANA`); legendas dinâmicas palavra por palavra sem caixa; gestos procedurais (`assinatura`, `explicando`, `neutro`) e quadro 100% livre de badges técnicos.
- **O que ajustar nos próximos:** alinhar os timestamps `at` dos `beats` logo após gerar o TTS (pois a fala real pode alongar a Cena 1 em relação à estimativa inicial).
- **Modelos reutilizados:** `src/models/avatar.js`, `src/models/fone-driver.js`.

---

## Template para Novos Episódios (5 linhas)
```markdown
## Episódio N — <Título do Episódio>
- **Projeto:** `<slug-do-projeto>`
- **O que funcionou:** <ritmo, visuais, gestos ou beats aprovados>
- **O que ajustar nos próximos:** <ponto objetivo de melhoria>
- **Modelos reutilizados:** `<src/models/... ou novos modelos extraídos>`
```
