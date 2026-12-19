#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import puppeteer from 'puppeteer';
import ffmpegPath from 'ffmpeg-static';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PROJECTS_DIR = path.join(ROOT_DIR, 'projects');

const VIDEO_WIDTH = 1080;
const VIDEO_HEIGHT = 1920;

// Cadeia de masterização de estúdio para voz (padrão Reels/TikTok: -14 LUFS).
const VOICE_MASTERING_CHAIN = [
  'highpass=f=80',
  'acompressor=threshold=-18dB:ratio=3:attack=5:release=50',
  'equalizer=f=150:t=q:w=1:g=2',
  'equalizer=f=4000:t=q:w=1:g=2.5',
  'loudnorm=I=-14:TP=-1.5:LRA=11'
].join(',');

function parseCliArgs(argv) {
  const args = {
    project: null,
    fps: null,
    output: 'final.mp4',
    maxFrames: null,
    url: null
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--project=')) {
      args.project = token.slice('--project='.length).trim();
    } else if (token === '--project' && argv[i + 1]) {
      args.project = argv[++i].trim();
    } else if (token.startsWith('--fps=')) {
      const n = Number(token.slice('--fps='.length));
      if (!Number.isNaN(n) && n > 0) args.fps = n;
    } else if (token === '--fps' && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (!Number.isNaN(n) && n > 0) args.fps = n;
    } else if (token.startsWith('--output=')) {
      args.output = token.slice('--output='.length).trim() || 'final.mp4';
    } else if (token.startsWith('--max-frames=')) {
      const n = Number(token.slice('--max-frames='.length));
      if (!Number.isNaN(n) && n > 0) args.maxFrames = Math.floor(n);
    } else if (token.startsWith('--url=')) {
      args.url = token.slice('--url='.length).trim().replace(/\/+$/, '');
    } else if (!token.startsWith('--') && !args.project) {
      args.project = token.trim();
    }
  }

  return args;
}

function resolveSceneAudioFiles(projectDir, cenas) {
  const tracks = [];

  for (const cena of cenas || []) {
    if (!cena.audio) continue;

    const clean = String(cena.audio).replace(/^\.?\//, '');
    const candidates = [
      path.join(projectDir, clean),
      path.join(projectDir, 'assets', 'audio', clean)
    ];

    const foundPath = candidates.find((p) => fs.existsSync(p));
    if (!foundPath) {
      console.warn(`⚠️  Áudio não encontrado para cena "${cena.id}": ${cena.audio}`);
      continue;
    }

    const startSec = Number(cena.inicio || 0) + Number(cena.audioDelay ?? 0.08);
    const delayMs = Math.max(0, Math.round(startSec * 1000));

    tracks.push({
      sceneId: cena.id,
      filePath: foundPath,
      delayMs
    });
  }

  return tracks;
}

function resolveBackgroundTrack(projectDir) {
  const candidates = [
    path.join(projectDir, 'assets', 'audio', 'bg.mp3'),
    path.join(projectDir, 'assets', 'audio', 'bg.wav')
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function buildFfmpegArgs({ fps, renderDuration, audioTracks, bgTrackPath, outputPath }) {
  const args = [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'png',
    '-framerate', String(fps),
    '-i', 'pipe:0'
  ];

  for (const track of audioTracks) {
    args.push('-i', track.filePath);
  }

  let bgInputIdx = null;
  if (bgTrackPath) {
    bgInputIdx = audioTracks.length + 1;
    // Loop contínuo caso a trilha de fundo seja menor que a duração total do vídeo.
    args.push('-stream_loop', '-1', '-i', bgTrackPath);
  }

  const hasVoice = audioTracks.length > 0;
  const hasBg = Boolean(bgTrackPath);

  if (hasVoice || hasBg) {
    const filterParts = [];

    // 1. Narração: adelay por cena -> mixagem -> cadeia de masterização de estúdio.
    if (hasVoice) {
      const voiceLabels = [];
      for (let i = 0; i < audioTracks.length; i++) {
        const inputIdx = i + 1;
        const delay = audioTracks[i].delayMs;
        const label = `v${i}`;
        voiceLabels.push(`[${label}]`);
        filterParts.push(
          `[${inputIdx}:a]adelay=${delay}|${delay},aresample=48000,aformat=channel_layouts=stereo[${label}]`
        );
      }

      if (audioTracks.length === 1) {
        filterParts.push(`${voiceLabels[0]}${VOICE_MASTERING_CHAIN}[voice_master]`);
      } else {
        filterParts.push(
          `${voiceLabels.join('')}amix=inputs=${audioTracks.length}:duration=longest:dropout_transition=0:normalize=0,${VOICE_MASTERING_CHAIN}[voice_master]`
        );
      }
    }

    // 2. Trilha sonora opcional (bg.mp3 / bg.wav): -24dB + corte exato + fade-out nos últimos 1.5s.
    if (hasBg) {
      const fadeDur = Math.min(1.5, Math.max(0.1, renderDuration));
      const fadeStart = Math.max(0, renderDuration - fadeDur);
      filterParts.push(
        `[${bgInputIdx}:a]atrim=0:${renderDuration.toFixed(3)},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,volume=-24dB,afade=t=out:st=${fadeStart.toFixed(3)}:d=${fadeDur.toFixed(3)}[bg_bed]`
      );
    }

    // 3. Bus final (`[aout]`): combina voz masterizada + trilha de fundo (se presente).
    if (hasVoice && hasBg) {
      filterParts.push(
        `[voice_master][bg_bed]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[aout]`
      );
    } else if (hasVoice) {
      filterParts.push(`[voice_master]anull[aout]`);
    } else {
      filterParts.push(`[bg_bed]anull[aout]`);
    }

    args.push(
      '-filter_complex', filterParts.join(';'),
      '-map', '0:v:0',
      '-map', '[aout]',
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '18',
      '-pix_fmt', 'yuv420p',
      '-r', String(fps),
      '-c:a', 'aac',
      '-b:a', '192k',
      '-ar', '48000',
      '-t', renderDuration.toFixed(3),
      '-movflags', '+faststart',
      outputPath
    );
  } else {
    args.push(
      '-map', '0:v:0',
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '18',
      '-pix_fmt', 'yuv420p',
      '-r', String(fps),
      '-an',
      '-movflags', '+faststart',
      outputPath
    );
  }

  return args;
}

function formatDuration(sec) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}m ${String(r).padStart(2, '0')}s` : `${r}s`;
}

async function main() {
  const cli = parseCliArgs(process.argv.slice(2));
  const projectSlug = cli.project;

  if (!projectSlug) {
    console.error('\n❌ Informe o projeto para renderizar em MP4.');
    console.error('Uso: npm run render -- --project=<nome-do-projeto> [--fps=30|60]');
    console.error('Exemplo: npm run render -- --project=exemplo-storytelling --fps=30\n');
    process.exit(1);
  }

  const projectDir = path.join(PROJECTS_DIR, projectSlug);
  const roteiroPath = path.join(projectDir, 'roteiro.json');

  if (!fs.existsSync(roteiroPath)) {
    console.error(`\n❌ Roteiro não encontrado em: ${roteiroPath}\n`);
    process.exit(1);
  }

  if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
    console.error('\n❌ Binário do ffmpeg-static não encontrado. Reinstale com: npm install -D ffmpeg-static\n');
    process.exit(1);
  }

  const roteiro = JSON.parse(fs.readFileSync(roteiroPath, 'utf-8'));
  const fps = cli.fps || Number(roteiro.meta?.fps || roteiro.fps || 60);
  const fullDuration = Number(roteiro.meta?.duracao || roteiro.duration || 10);
  const calculatedFrames = Math.ceil(fullDuration * fps);
  const totalFrames = cli.maxFrames ? Math.min(calculatedFrames, cli.maxFrames) : calculatedFrames;
  const renderDuration = totalFrames / fps;

  const audioTracks = resolveSceneAudioFiles(projectDir, roteiro.cenas);
  const bgTrackPath = resolveBackgroundTrack(projectDir);
  const outputDir = path.join(projectDir, 'output');
  fs.mkdirSync(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, cli.output);

  console.log(`\n🎬 Cineas 3D — Render Pro (1080×1920 @ ${fps} FPS)`);
  console.log(`   Projeto: ${projectSlug}`);
  console.log(`   Frames: ${totalFrames} (${renderDuration.toFixed(2)}s)`);
  console.log(`   Narração: ${audioTracks.length} faixa(s) [Masterização: highpass + acompressor + EQ + loudnorm -14 LUFS]`);
  console.log(`   Trilha de fundo: ${bgTrackPath ? path.basename(bgTrackPath) + ' (-24dB + fade-out 1.5s)' : 'nenhuma (opcional: assets/audio/bg.mp3)'}`);
  console.log(`   Saída: projects/${projectSlug}/output/${cli.output}\n`);

  let viteServer = null;
  let browser = null;

  try {
    let baseUrl = cli.url;
    if (!baseUrl) {
      viteServer = await createServer({
        configFile: path.join(ROOT_DIR, 'vite.config.js'),
        server: {
          host: '127.0.0.1',
          port: 0
        },
        logLevel: 'error'
      });
      await viteServer.listen();
      const addr = viteServer.httpServer.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      console.log(`   🌐 Servidor Vite temporário ativo em ${baseUrl}`);
    } else {
      console.log(`   🌐 Conectando ao servidor Vite em ${baseUrl}`);
    }

    browser = await puppeteer.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--use-gl=angle',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        `--window-size=${VIDEO_WIDTH},${VIDEO_HEIGHT}`
      ]
    });

    const page = await browser.newPage();
    await page.setViewport({
      width: VIDEO_WIDTH,
      height: VIDEO_HEIGHT,
      deviceScaleFactor: 1
    });

    page.on('pageerror', (err) => {
      console.error(`\n⚠️  [Página] Erro JS:`, err?.message || err);
    });

    const renderUrl = `${baseUrl}/?project=${encodeURIComponent(projectSlug)}&mode=render`;
    await page.goto(renderUrl, { waitUntil: 'networkidle0', timeout: 60000 });

    await page.waitForFunction(
      () => window.__CINEAS_READY__ === true && typeof window.renderFrame === 'function',
      { timeout: 60000 }
    );

    const canvasHandle = await page.$('#cineas-canvas');
    if (!canvasHandle) {
      throw new Error('Canvas #cineas-canvas não encontrado na página.');
    }

    const canvasDims = await page.evaluate(() => {
      const c = document.getElementById('cineas-canvas');
      return c ? { width: c.width, height: c.height } : null;
    });
    console.log(`   🖥️  Cena pronta (buffer interno: ${canvasDims?.width}×${canvasDims?.height})\n`);

    const ffmpegArgs = buildFfmpegArgs({
      fps,
      renderDuration,
      audioTracks,
      bgTrackPath,
      outputPath
    });

    const ffmpeg = spawn(ffmpegPath, ffmpegArgs, {
      stdio: ['pipe', 'ignore', 'pipe']
    });

    let ffmpegStderr = '';
    ffmpeg.stderr.on('data', (chunk) => {
      ffmpegStderr += chunk.toString();
    });

    const ffmpegDone = new Promise((resolve, reject) => {
      ffmpeg.on('error', reject);
      ffmpeg.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`FFmpeg encerrou com código ${code}.\n${ffmpegStderr.slice(-1500)}`));
        }
      });
    });

    const startedAt = Date.now();

    for (let frame = 0; frame < totalFrames; frame++) {
      await page.evaluate((f, targetFps) => window.renderFrame(f, targetFps), frame, fps);
      const pngBuffer = await canvasHandle.screenshot({ type: 'png' });

      if (!ffmpeg.stdin.write(pngBuffer)) {
        await new Promise((resolve) => ffmpeg.stdin.once('drain', resolve));
      }

      const done = frame + 1;
      if (done === 1 || done % 10 === 0 || done === totalFrames) {
        const pct = Math.round((done / totalFrames) * 100);
        const elapsedSec = (Date.now() - startedAt) / 1000;
        const rate = done / Math.max(0.01, elapsedSec);
        const etaSec = (totalFrames - done) / Math.max(0.01, rate);
        process.stdout.write(
          `\r   🎞️  Renderizando: ${done}/${totalFrames} frames (${pct}%) | ${rate.toFixed(1)} fps | ETA ${formatDuration(etaSec)}   `
        );
      }
    }

    process.stdout.write('\n\n   ⏳ Finalizando codificação MP4 + masterização de áudio...\n');
    ffmpeg.stdin.end();
    await ffmpegDone;

    const stats = fs.statSync(outputPath);
    const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);
    const totalElapsed = formatDuration((Date.now() - startedAt) / 1000);

    console.log(`\n✅ Vídeo Pro gerado com sucesso em ${totalElapsed}!`);
    console.log(`   Arquivo: ${outputPath}`);
    console.log(`   Tamanho: ${sizeMb} MB (1080×1920 @ ${fps} FPS • H.264 yuv420p + AAC masterizado)\n`);
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (viteServer) {
      await viteServer.close().catch(() => {});
    }
  }
}

main().catch((error) => {
  console.error('\n❌ Erro durante o Render Pro:', error?.message || error);
  process.exit(1);
});
