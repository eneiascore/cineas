#!/usr/bin/env node
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PROJECTS_DIR = path.join(ROOT_DIR, 'projects');

const DEFAULT_TEXT_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_TTS_MODEL = 'gemini-3.8-flash-tts';
const DEFAULT_VOICE_NAME = 'Aoede';
const DEFAULT_SCENE_PAUSE = 0.25;
const DEFAULT_LEAD_IN = 0.08;

/**
 * Catálogo de vozes pré-definidas do Gemini TTS consultado pela Fase A para casting automático.
 */
export const VOICE_CATALOG = {
  // Masculinas
  Orus: {
    genero: 'masculina',
    perfil: 'firme, preciso — ótimo para robôs/tech'
  },
  Charon: {
    genero: 'masculina',
    perfil: 'grave, informativo'
  },
  Fenrir: {
    genero: 'masculina',
    perfil: 'forte, impactante'
  },
  Puck: {
    genero: 'masculina',
    perfil: 'jovem, energético'
  },
  // Femininas
  Aoede: {
    genero: 'feminina',
    perfil: 'natural, fluida'
  },
  Kore: {
    genero: 'feminina',
    perfil: 'firme, clara'
  },
  Leda: {
    genero: 'feminina',
    perfil: 'jovem, leve'
  },
  Zephyr: {
    genero: 'feminina',
    perfil: 'brilhante, dinâmica'
  }
};

const VALID_VOICE_NAMES = Object.keys(VOICE_CATALOG);

function isValidVoice(name) {
  return Boolean(name && VALID_VOICE_NAMES.includes(name));
}

function parseCliArgs(argv) {
  const args = {
    project: null,
    voice: null,
    voiceHint: null,
    ttsModel: null,
    textModel: null,
    pause: null,
    skipDirection: false,
    onlyScenes: null
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--project=')) {
      args.project = token.slice('--project='.length).trim();
    } else if (token === '--project' && argv[i + 1]) {
      args.project = argv[++i].trim();
    } else if (token.startsWith('--only=')) {
      args.onlyScenes = new Set(
        token
          .slice('--only='.length)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      );
    } else if (token === '--only' && argv[i + 1]) {
      args.onlyScenes = new Set(
        argv[++i]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      );
    } else if (token.startsWith('--voice-hint=')) {
      args.voiceHint = token.slice('--voice-hint='.length).trim();
    } else if (token === '--voice-hint' && argv[i + 1]) {
      args.voiceHint = argv[++i].trim();
    } else if (token.startsWith('--voice=')) {
      args.voice = token.slice('--voice='.length).trim();
    } else if (token === '--voice' && argv[i + 1]) {
      args.voice = argv[++i].trim();
    } else if (token.startsWith('--model=')) {
      args.ttsModel = token.slice('--model='.length).trim();
    } else if (token.startsWith('--text-model=')) {
      args.textModel = token.slice('--text-model='.length).trim();
    } else if (token.startsWith('--pause=')) {
      const parsed = Number(token.slice('--pause='.length));
      if (!Number.isNaN(parsed) && parsed >= 0) args.pause = parsed;
    } else if (token === '--skip-direction') {
      args.skipDirection = true;
    } else if (!token.startsWith('--') && !args.project) {
      args.project = token.trim();
    }
  }

  return args;
}

function parseSampleRateFromMimeType(mimeType = '') {
  const match = String(mimeType).match(/rate=(\d+)/i);
  return match ? Number(match[1]) : 24000;
}

/**
 * Converte buffer PCM 16-bit linear mono em arquivo WAV RIFF válido sem binários externos.
 */
function pcm16MonoToWavBuffer(pcmBuffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;

  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');

  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);

  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

function isWavBuffer(buf) {
  return (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WAVE'
  );
}

/**
 * Calcula a duração exata em segundos lendo os chunks `fmt ` e `data` do header WAV.
 */
function getWavDurationSeconds(wavBuffer) {
  if (!isWavBuffer(wavBuffer)) {
    throw new Error('Buffer inválido: cabeçalho RIFF/WAVE ausente.');
  }

  let offset = 12;
  let byteRate = 0;
  let dataSize = 0;

  while (offset + 8 <= wavBuffer.length) {
    const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);

    if (chunkId === 'fmt ' && offset + 24 <= wavBuffer.length) {
      byteRate = wavBuffer.readUInt32LE(offset + 16);
    } else if (chunkId === 'data') {
      dataSize = chunkSize;
      break;
    }

    offset += 8 + chunkSize + (chunkSize % 2);
  }

  if (!byteRate || !dataSize) {
    throw new Error('Não foi possível calcular a duração do arquivo WAV (fmt/data incompleto).');
  }

  return dataSize / byteRate;
}

function extractInlineAudioPart(response) {
  const candidates = response?.candidates || [];
  for (const cand of candidates) {
    const parts = cand?.content?.parts || [];
    for (const part of parts) {
      if (part?.inlineData?.data) {
        return {
          base64: part.inlineData.data,
          mimeType: part.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000'
        };
      }
    }
  }
  return null;
}

/**
 * FASE A — Casting Automático + Direção de Locutor Profissional (`ancoraRitmo` + `falaTTS`).
 */
async function runPhaseADirection(ai, roteiro, { textModel, voiceHint }) {
  console.log(`\n🎭 [Fase A] Casting automático e direção de locutor profissional (${textModel})...`);

  const perfilVoz = roteiro.contextoNarrativo?.perfilVoz || null;
  if (voiceHint) {
    console.log(`   🎯 Voice hint (CLI): "${voiceHint}"`);
  } else if (perfilVoz) {
    console.log(`   🎯 Perfil de voz (roteiro): "${perfilVoz}"`);
  }

  const payload = {
    titulo: roteiro.meta?.titulo || '',
    contextoNarrativo: roteiro.contextoNarrativo || {},
    personagem: roteiro.contextoNarrativo?.personagem || {},
    perfilVozRoteiro: perfilVoz,
    voiceHintCLI: voiceHint || null,
    catalogoVozes: VOICE_CATALOG,
    cenas: (roteiro.cenas || []).map((c, idx) => ({
      ordem: idx + 1,
      id: c.id,
      beat: c.beat,
      modulo: c.modulo,
      take: c.take,
      personagem: c.personagem || {},
      fala: c.fala || ''
    }))
  };

  const prompt = [
    'Você é um Diretor de Casting e Diretor de Locução Sênior para vídeos verticais profissionais (Reels/TikTok/Shorts) em português do Brasil.',
    'Sua missão é escolher a voz ideal em `catalogoVozes`, definir uma âncora global de consistência vocal e dirigir cada cena com naturalidade de locutor de estúdio.',
    '',
    'REGRAS OBRIGATÓRIAS DE QUALIDADE VOCAL:',
    '1. NATURALIDADE ACIMA DE TUDO: NUNCA instrua o modelo de TTS a falar "de forma robótica", "sintética", "mecanizada" ou "artificial" — isso trava a prosódia e estraga a entonação. Mesmo quando o personagem visual for um robô ou IA, instrua uma VOZ HUMANA NATURAL, precisa, carismática, calorosa e envolvente (estilo Jarvis ou apresentador de tecnologia de alto nível).',
    '2. TEXTO ADAPTADO PARA FALA (`falaTTS`): Para cada cena, NÃO altere o sentido da `fala` original (que permanecerá limpa nas legendas), mas crie o campo `falaTTS` reescrevendo a pontuação para locução natural em português do Brasil: divida em frases mais curtas e respiráveis, use reticências `...` para micro-pausas expressivas e travessões `—` para viradas de ritmo e ênfase.',
    '3. ÂNCORA DE CONSISTÊNCIA (`ancoraRitmo`): Crie uma `ancoraRitmo` global definindo velocidade conversacional constante, mesma proximidade íntima de microfone de estúdio e projeção vocal coesa. Essa MESMA `ancoraRitmo` deve aparecer repetida/incorporada em TODAS as `instrucaoTTS` das cenas, variando apenas a intenção emocional de cada `beat` (`gancho`, `conflito`, `virada`, `resolucao`), evitando saltos bruscos de energia entre cortes.',
    '4. CASTING (`voiceName`): Escolha exatamente uma chave de `catalogoVozes` compatível com `voiceHintCLI`, `perfilVozRoteiro` e `personagem`. Retorne também `estiloBase` (descrevendo o timbre humano carismático do personagem, sem nunca usar "robótico/sintético").',
    '',
    'Dados do projeto:',
    JSON.stringify(payload, null, 2)
  ].join('\n');

  const response = await ai.models.generateContent({
    model: textModel,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          voiceName: { type: Type.STRING, enum: VALID_VOICE_NAMES },
          estiloBase: { type: Type.STRING },
          ancoraRitmo: { type: Type.STRING },
          justificativaCasting: { type: Type.STRING },
          resumoDirecao: { type: Type.STRING },
          cenas: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                voiceName: { type: Type.STRING, enum: VALID_VOICE_NAMES },
                tom: { type: Type.STRING },
                ritmo: { type: Type.STRING },
                falaTTS: { type: Type.STRING },
                instrucaoTTS: { type: Type.STRING }
              },
              required: ['id', 'voiceName', 'tom', 'ritmo', 'falaTTS', 'instrucaoTTS']
            }
          }
        },
        required: ['voiceName', 'estiloBase', 'ancoraRitmo', 'cenas']
      }
    }
  });

  const parsed = JSON.parse(response.text);
  const chosenVoice = isValidVoice(parsed.voiceName) ? parsed.voiceName : DEFAULT_VOICE_NAME;
  const estiloBase = parsed.estiloBase || '';
  const ancoraRitmo =
    parsed.ancoraRitmo ||
    'Velocidade conversacional constante, proximidade íntima de microfone de estúdio e energia vocal coesa entre cortes.';

  roteiro.contextoNarrativo = roteiro.contextoNarrativo || {};
  roteiro.contextoNarrativo.castingVoz = {
    voiceName: chosenVoice,
    genero: VOICE_CATALOG[chosenVoice]?.genero || 'indefinido',
    estiloBase,
    ancoraRitmo,
    justificativa: parsed.justificativaCasting || '',
    voiceHint: voiceHint || perfilVoz || null
  };

  console.log(
    `   🎤 Voz selecionada pela Fase A: ${chosenVoice} (${VOICE_CATALOG[chosenVoice]?.genero} — ${VOICE_CATALOG[chosenVoice]?.perfil})`
  );
  console.log(`   ✨ Estilo base: "${estiloBase}"`);
  console.log(`   ⚓ Âncora de ritmo: "${ancoraRitmo}"`);
  if (parsed.justificativaCasting) {
    console.log(`   📝 Justificativa: ${parsed.justificativaCasting}`);
  }

  const byId = new Map((parsed.cenas || []).map((item) => [item.id, item]));
  for (const cena of roteiro.cenas) {
    const dir = byId.get(cena.id);
    if (dir) {
      const sceneVoice = isValidVoice(dir.voiceName) ? dir.voiceName : chosenVoice;
      const instrucaoComAncora = dir.instrucaoTTS.includes(ancoraRitmo.slice(0, 24))
        ? dir.instrucaoTTS
        : `${ancoraRitmo} ${dir.instrucaoTTS}`;

      // Mantém `cena.fala` original intacta para legendas e salva `falaTTS` pontuada para locução.
      cena.falaTTS = (dir.falaTTS || cena.fala || '').trim();
      cena.direcaoVoz = {
        voiceName: sceneVoice,
        tom: dir.tom,
        ritmo: dir.ritmo,
        instrucaoTTS: instrucaoComAncora
      };
      console.log(
        `   🎬 ${cena.id} [${cena.beat}] (${sceneVoice}) -> tom: "${dir.tom}" | ritmo: "${dir.ritmo}"`
      );
      console.log(`      🗣️  falaTTS: "${cena.falaTTS}"`);
    }
  }

  if (parsed.resumoDirecao) {
    console.log(`   💡 Arco vocal: ${parsed.resumoDirecao}`);
  }
}

/**
 * FASE B — Geração dos Áudios via Gemini TTS enviando `falaTTS` + `ancoraRitmo` + direção da cena.
 */
async function runPhaseBGenerateAudio(
  ai,
  { roteiro, audioDir, ttsModel, forcedVoice, fallbackVoice, pauseSeconds, onlyScenes = null }
) {
  const casting = roteiro.contextoNarrativo?.castingVoz || {};
  const globalVoice = forcedVoice || (isValidVoice(casting.voiceName) ? casting.voiceName : fallbackVoice);
  const estiloBase = casting.estiloBase || '';
  const ancoraRitmo = casting.ancoraRitmo || '';

  const filterNote = onlyScenes ? ` | somente: ${Array.from(onlyScenes).join(', ')}` : '';
  console.log(
    `\n🎙️  [Fase B] Gerando áudios via Gemini TTS (modelo: ${ttsModel} | voz base: ${globalVoice}${filterNote})...`
  );

  fs.mkdirSync(audioDir, { recursive: true });

  let cursor = 0;
  const usedVoices = new Set();

  for (let i = 0; i < roteiro.cenas.length; i++) {
    const cena = roteiro.cenas[i];
    const isLast = i === roteiro.cenas.length - 1;
    const spokenText = (cena.falaTTS || cena.fala || '').trim();
    const filename = `${cena.id}.wav`;
    const fullWavPath = path.join(audioDir, filename);

    // Se `--only` estiver ativo e a cena não for alvo, preserva o WAV existente e ressincroniza o tempo.
    if (onlyScenes && !onlyScenes.has(cena.id)) {
      if (fs.existsSync(fullWavPath)) {
        const existingBuf = fs.readFileSync(fullWavPath);
        const existingDur = getWavDurationSeconds(existingBuf);
        const sceneStart = Number(cursor.toFixed(3));
        const tailGap = isLast ? Math.max(0.25, pauseSeconds) : pauseSeconds;
        const sceneEnd = Number((sceneStart + DEFAULT_LEAD_IN + existingDur + tailGap).toFixed(3));
        cena.inicio = sceneStart;
        cena.fim = sceneEnd;
        cena.audio = `assets/audio/${filename}`;
        cena.audioDelay = DEFAULT_LEAD_IN;
        cursor = sceneEnd;
        usedVoices.add(cena.direcaoVoz?.voiceName || globalVoice);
        console.log(
          `   ⏭️  ${filename.padEnd(26)} | ${existingDur.toFixed(2)}s WAV mantido -> cena [${sceneStart.toFixed(2)}s - ${sceneEnd.toFixed(2)}s]`
        );
        continue;
      }
    }

    if (!spokenText) {
      const fallbackDur = Math.max(1.5, Number(cena.fim || 2.5) - Number(cena.inicio || 0));
      cena.inicio = Number(cursor.toFixed(3));
      cena.fim = Number((cursor + fallbackDur).toFixed(3));
      cursor = cena.fim;
      console.log(`   ⏭️  ${cena.id}: sem fala definida, mantendo ${fallbackDur.toFixed(2)}s.`);
      continue;
    }

    const dir = cena.direcaoVoz || {
      voiceName: globalVoice,
      tom: 'natural e envolvente',
      ritmo: 'conversacional fluido',
      instrucaoTTS: 'Fale em português do Brasil como um apresentador carismático e natural em estúdio.'
    };

    const sceneVoice =
      forcedVoice ||
      (isValidVoice(dir.voiceName) ? dir.voiceName : globalVoice);
    usedVoices.add(sceneVoice);

    const isV38Tts = /gemini-3\.8/i.test(ttsModel);
    const styleParts = [
      estiloBase ? `Perfil de voz: ${estiloBase}.` : '',
      ancoraRitmo && !dir.instrucaoTTS.includes(ancoraRitmo.slice(0, 24))
        ? `Âncora de consistência: ${ancoraRitmo}.`
        : '',
      `Intenção da cena — Tom: ${dir.tom}. Ritmo: ${dir.ritmo}.`,
      dir.instrucaoTTS
    ].filter(Boolean);
    const styleDirective = styleParts.join(' ');

    const partPayload = isV38Tts
      ? {
          text: spokenText,
          speechMetadata: {
            style: styleDirective
          }
        }
      : {
          text: [
            `Direção de locução: ${styleDirective}`,
            '',
            `Narre exatamente o texto abaixo em português do Brasil:`,
            spokenText
          ].join('\n')
        };

    const response = await ai.models.generateContent({
      model: ttsModel,
      contents: [{ role: 'user', parts: [partPayload] }],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: sceneVoice
            }
          }
        }
      }
    });

    const inlineAudio = extractInlineAudioPart(response);
    if (!inlineAudio) {
      throw new Error(
        `O modelo "${ttsModel}" não retornou áudio para a cena "${cena.id}". Verifique se o modelo configurado em GEMINI_TTS_MODEL suporta saída de áudio.`
      );
    }

    const rawBytes = Buffer.from(inlineAudio.base64, 'base64');
    const sampleRate = parseSampleRateFromMimeType(inlineAudio.mimeType);
    const wavBuffer = isWavBuffer(rawBytes)
      ? rawBytes
      : pcm16MonoToWavBuffer(rawBytes, sampleRate, 1, 16);

    fs.writeFileSync(fullWavPath, wavBuffer);

    const legacyMp3Path = path.join(audioDir, `${cena.id}.mp3`);
    if (fs.existsSync(legacyMp3Path)) {
      fs.rmSync(legacyMp3Path, { force: true });
    }

    const exactDuration = getWavDurationSeconds(wavBuffer);
    const sceneStart = Number(cursor.toFixed(3));
    const tailGap = isLast ? Math.max(0.25, pauseSeconds) : pauseSeconds;
    const sceneEnd = Number((sceneStart + DEFAULT_LEAD_IN + exactDuration + tailGap).toFixed(3));

    cena.inicio = sceneStart;
    cena.fim = sceneEnd;
    cena.audio = `assets/audio/${filename}`;
    cena.audioDelay = DEFAULT_LEAD_IN;

    cursor = sceneEnd;

    console.log(
      `   ✅ ${filename.padEnd(26)} | ${exactDuration.toFixed(2)}s WAV (${sampleRate}Hz | voz: ${sceneVoice}) -> cena [${sceneStart.toFixed(2)}s - ${sceneEnd.toFixed(2)}s]`
    );
  }

  roteiro.meta = roteiro.meta || {};
  roteiro.meta.duracao = Number(cursor.toFixed(3));
  roteiro.meta.narracao = {
    provider: 'gemini-tts',
    textModel: process.env.GEMINI_TEXT_MODEL || DEFAULT_TEXT_MODEL,
    ttsModel,
    voiceName: globalVoice,
    estiloBase,
    ancoraRitmo,
    vozesUtilizadas: Array.from(usedVoices),
    pauseSeconds
  };
}

async function main() {
  const cli = parseCliArgs(process.argv.slice(2));
  const projectSlug = cli.project;

  if (!projectSlug) {
    console.error('\n❌ Informe o projeto alvo para gerar a narração.');
    console.error('Uso: npm run tts -- --project=<nome-do-projeto> [--voice-hint="<estilo>"]');
    console.error(
      'Exemplo: npm run tts -- --project=exemplo-storytelling --voice-hint="apresentador de tecnologia masculino, carismático e preciso"'
    );
    console.error('');
    process.exit(1);
  }

  const projectDir = path.join(PROJECTS_DIR, projectSlug);
  const roteiroPath = path.join(projectDir, 'roteiro.json');
  const audioDir = path.join(projectDir, 'assets', 'audio');

  if (!fs.existsSync(roteiroPath)) {
    console.error(`\n❌ Projeto ou roteiro não encontrado: ${roteiroPath}`);
    console.error(`Crie primeiro com: npm run new-project -- ${projectSlug}\n`);
    process.exit(1);
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    console.error('\n❌ GEMINI_API_KEY não configurada no arquivo .env.');
    console.error('Como configurar:');
    console.error('  1. Copie .env.example para .env');
    console.error('  2. Preencha GEMINI_API_KEY=sua_chave_aqui (https://aistudio.google.com/apikey)');
    console.error(`  3. Rode novamente: npm run tts -- --project=${projectSlug}\n`);
    process.exit(1);
  }

  const textModel = cli.textModel || process.env.GEMINI_TEXT_MODEL || DEFAULT_TEXT_MODEL;
  const ttsModel = cli.ttsModel || process.env.GEMINI_TTS_MODEL || DEFAULT_TTS_MODEL;
  const fallbackVoice = process.env.GEMINI_VOICE_NAME || DEFAULT_VOICE_NAME;
  const envPause = Number(process.env.TTS_SCENE_PAUSE_SECONDS);
  const pauseSeconds =
    cli.pause !== null
      ? cli.pause
      : !Number.isNaN(envPause) && process.env.TTS_SCENE_PAUSE_SECONDS !== undefined
        ? envPause
        : DEFAULT_SCENE_PAUSE;

  const roteiro = JSON.parse(fs.readFileSync(roteiroPath, 'utf-8'));
  if (!Array.isArray(roteiro.cenas) || roteiro.cenas.length === 0) {
    console.error(`\n❌ O arquivo ${roteiroPath} não contém cenas válidas em "cenas".\n`);
    process.exit(1);
  }

  const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });

  // FASE A — Casting Automático + Direção de Locutor Profissional
  if (
    cli.skipDirection &&
    roteiro.contextoNarrativo?.castingVoz?.voiceName &&
    roteiro.cenas.every((c) => c.direcaoVoz?.instrucaoTTS && c.falaTTS)
  ) {
    console.log('\n⏭️  [Fase A] Reutilizando castingVoz, falaTTS e direcaoVoz existentes (--skip-direction).');
  } else {
    await runPhaseADirection(ai, roteiro, {
      textModel,
      voiceHint: cli.voiceHint
    });
    fs.writeFileSync(roteiroPath, `${JSON.stringify(roteiro, null, 2)}\n`, 'utf-8');
    console.log(`   💾 Casting, âncora de ritmo e falaTTS salvos em projects/${projectSlug}/roteiro.json`);
  }

  // FASE B — Geração dos Áudios TTS com falaTTS e voz escolhida na Fase A
  await runPhaseBGenerateAudio(ai, {
    roteiro,
    audioDir,
    ttsModel,
    forcedVoice: cli.voice,
    fallbackVoice,
    pauseSeconds,
    onlyScenes: cli.onlyScenes
  });

  fs.writeFileSync(roteiroPath, `${JSON.stringify(roteiro, null, 2)}\n`, 'utf-8');

  console.log(`\n✨ Narração inteligente concluída para "${projectSlug}"!`);
  console.log(`   Voz escolhida: ${roteiro.meta.narracao.voiceName}`);
  console.log(`   Estilo base: ${roteiro.meta.narracao.estiloBase}`);
  console.log(`   Âncora de ritmo: ${roteiro.meta.narracao.ancoraRitmo}`);
  console.log(`   Duração total sincronizada: ${roteiro.meta.duracao.toFixed(2)}s`);
  console.log(`   Áudios WAV: projects/${projectSlug}/assets/audio/`);
  console.log(`   Preview: http://localhost:5173/?project=${projectSlug}\n`);
}

main().catch((error) => {
  console.error('\n❌ Erro no pipeline Gemini TTS:', error?.message || error);
  if (error?.status) {
    console.error(`   HTTP Status: ${error.status}`);
  }
  console.error('   Dica: verifique GEMINI_API_KEY, GEMINI_TTS_MODEL e GEMINI_VOICE_NAME no .env.\n');
  process.exit(1);
});
