#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PROJECTS_DIR = path.join(ROOT_DIR, 'projects');

function sanitizeSlug(rawInput) {
  return String(rawInput || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function buildStarterRoteiro(slug) {
  const displayTitle = slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  return {
    meta: {
      titulo: `${displayTitle} — Vídeo Vertical 3D`,
      fps: 60,
      duracao: 10
    },
    contextoNarrativo: {
      tema: `História visual 3D do projeto ${displayTitle}`,
      personagem: {
        modelo: 'protagonista'
      },
      paleta: {
        gancho: {
          corFundo: '#070e1f',
          corDestaque: '#38bdf8',
          corAmbiente: '#93c5fd',
          fogDensidade: 0.036,
          intensidadeAmbient: 0.58,
          intensidadeKey: 2.35,
          intensidadeRim: 58
        },
        conflito: {
          corFundo: '#1c0817',
          corDestaque: '#f43f5e',
          corAmbiente: '#fda4af',
          fogDensidade: 0.068,
          intensidadeAmbient: 0.42,
          intensidadeKey: 1.85,
          intensidadeRim: 70
        },
        virada: {
          corFundo: '#110a29',
          corDestaque: '#a855f7',
          corAmbiente: '#d8b4fe',
          fogDensidade: 0.044,
          intensidadeAmbient: 0.56,
          intensidadeKey: 2.55,
          intensidadeRim: 66
        },
        resolucao: {
          corFundo: '#051a16',
          corDestaque: '#10b981',
          corAmbiente: '#6ee7b7',
          fogDensidade: 0.03,
          intensidadeAmbient: 0.68,
          intensidadeKey: 2.65,
          intensidadeRim: 60
        }
      }
    },
    cenas: [
      {
        id: 'cena-01-gancho',
        inicio: 0,
        fim: 2.5,
        beat: 'gancho',
        modulo: 'motion',
        take: 'dollyIn',
        fala: 'Abra com um gancho forte que prenda atenção nos primeiros dois segundos.',
        elementos: ['cenario_estudio', 'grid_neon', 'particulas_atmosfera', 'card_glass'],
        card: {
          titulo: displayTitle.toUpperCase(),
          subtitulo: 'GANCHO INICIAL',
          metrica: '9:16 60FPS'
        },
        personagem: {
          pose: 'apresentacao',
          boca: 0.85
        }
      },
      {
        id: 'cena-02-conflito',
        inicio: 2.5,
        fim: 5.0,
        beat: 'conflito',
        modulo: 'motion',
        take: 'handheld',
        fala: 'Apresente o problema ou tensão que torna a virada irresistível.',
        elementos: ['grid_neon', 'esfera_energia', 'particulas_atmosfera', 'card_glass'],
        card: {
          titulo: 'O DESAFIO',
          subtitulo: 'TENSÃO NARRATIVA',
          metrica: 'BEAT 02'
        },
        personagem: {
          pose: 'tensao',
          boca: 0.9
        }
      },
      {
        id: 'cena-03-virada',
        inicio: 5.0,
        fim: 7.5,
        beat: 'virada',
        modulo: 'showcase',
        take: 'macroSweep',
        fala: 'Revele o produto, ideia ou solução em destaque no estúdio 3D.',
        elementos: ['cenario_estudio', 'pedestal', 'esfera_energia', 'card_glass'],
        card: {
          titulo: 'A VIRADA',
          subtitulo: 'SHOWCASE 3D',
          metrica: 'BEAT 03'
        },
        personagem: {
          pose: 'revelacao',
          boca: 0.9
        }
      },
      {
        id: 'cena-04-resolucao',
        inicio: 7.5,
        fim: 10.0,
        beat: 'resolucao',
        modulo: 'showcase',
        take: 'orbitSlow',
        fala: 'Feche com impacto visual e chamada para ação clara.',
        elementos: ['cenario_estudio', 'grid_neon', 'pedestal', 'esfera_energia', 'particulas_atmosfera'],
        personagem: {
          pose: 'celebracao',
          boca: 0.8
        }
      }
    ]
  };
}

function main() {
  const rawName = process.argv.slice(2).join(' ');
  const slug = sanitizeSlug(rawName);

  if (!slug || slug.length < 2) {
    console.error('\n❌ Informe um nome válido para o projeto.');
    console.error('Uso: npm run new-project -- <nome-do-projeto>');
    console.error('Exemplo: npm run new-project -- lancamento-tenis\n');
    process.exit(1);
  }

  const projectDir = path.join(PROJECTS_DIR, slug);
  if (fs.existsSync(projectDir)) {
    console.error(`\n❌ O projeto "projects/${slug}" já existe. Escolha outro nome.\n`);
    process.exit(1);
  }

  const subdirs = [
    'references',
    'assets/models',
    'assets/images',
    'assets/audio',
    'output'
  ];

  fs.mkdirSync(projectDir, { recursive: true });
  for (const sub of subdirs) {
    const fullSub = path.join(projectDir, sub);
    fs.mkdirSync(fullSub, { recursive: true });
    fs.writeFileSync(path.join(fullSub, '.gitkeep'), '', 'utf-8');
  }

  const roteiroPath = path.join(projectDir, 'roteiro.json');
  fs.writeFileSync(
    roteiroPath,
    `${JSON.stringify(buildStarterRoteiro(slug), null, 2)}\n`,
    'utf-8'
  );

  console.log(`\n✅ Projeto "${slug}" criado com sucesso em: projects/${slug}/\n`);
  console.log('📁 Estrutura gerada:');
  console.log(`   projects/${slug}/roteiro.json`);
  console.log(`   projects/${slug}/references/      <- coloque aqui fotos de referência`);
  console.log(`   projects/${slug}/assets/models/   <- modelos 3D .js gerados pela CLI (ou .glb futuros)`);
  console.log(`   projects/${slug}/assets/images/   <- texturas ou recortes PNG 2.5D`);
  console.log(`   projects/${slug}/assets/audio/    <- áudios de narração (.wav gerados via Gemini TTS)`);
  console.log(`   projects/${slug}/output/          <- vídeos exportados\n`);
  console.log('🚀 Próximos passos:');
  console.log(`   1. Coloque fotos de referência em: projects/${slug}/references/`);
  console.log(`   2. Peça à sua CLI/Agente (seguindo AGENT_WORKFLOW.md):`);
  console.log(`      "Inspecione projects/${slug}/references/ e crie projects/${slug}/assets/models/protagonista.js seguindo o contrato createModel(THREE), depois atualize projects/${slug}/roteiro.json."`);
  console.log(`   3. (Opcional) Gere a narração inteligente com Gemini TTS:`);
  console.log(`      npm run tts -- --project=${slug}`);
  console.log(`   4. Rode "npm run dev" e abra no navegador:`);
  console.log(`      http://localhost:5173/?project=${slug}`);
  console.log(`   5. Para render headless (sem HUD):`);
  console.log(`      http://localhost:5173/?project=${slug}&mode=render\n`);
}

main();
