#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const SFX_DIR = path.join(ROOT_DIR, 'assets', 'sfx');
const SAMPLE_RATE = 24000;

function seededNoise(i) {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453123;
  return (x - Math.floor(x)) * 2 - 1;
}

function writeMonoWav(filePath, samples, sampleRate = SAMPLE_RATE) {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // Byte rate
  buffer.writeUInt16LE(2, 32); // Block align
  buffer.writeUInt16LE(16, 34); // Bits per sample
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
}

/** Estalo de dedo nítido (transiente curto + corpo ressonante em ~1.8kHz) */
function synthSnap() {
  const dur = 0.22;
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const clickEnv = Math.exp(-t * 95);
    const bodyEnv = Math.exp(-t * 38);
    const noise = seededNoise(i + 101);
    lp = lp * 0.55 + noise * 0.45;
    const hp = noise - lp;
    const tone = Math.sin(2 * Math.PI * (1650 - t * 2400) * t) * 0.45;
    const crack = hp * clickEnv * 0.95 + tone * bodyEnv;
    out[i] = Math.tanh(crack * 1.45) * 0.85;
  }
  return out;
}

/** Whoosh cinematográfico suave (varredura de filtro em ruído filtrado) */
function synthWhoosh() {
  const dur = 0.36;
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const u = t / dur;
    const env = Math.sin(Math.PI * u) ** 1.6;
    const noise = seededNoise(i + 409);
    const alpha = 0.08 + 0.32 * Math.sin(Math.PI * u);
    y1 += alpha * (noise - y1);
    y2 += alpha * 0.5 * (y1 - y2);
    const band = y1 - y2;
    const sub = Math.sin(2 * Math.PI * (120 + 180 * Math.sin(Math.PI * u)) * t) * 0.14;
    out[i] = (band * 2.4 + sub) * env * 0.78;
  }
  return out;
}

/** Tick mecânico de relógio (impulso metálico/madeira seco) */
function synthClockTick() {
  const dur = 0.14;
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.exp(-t * 85);
    const click =
      Math.sin(2 * Math.PI * 2400 * t) * 0.55 +
      Math.sin(2 * Math.PI * 3950 * t) * 0.32 +
      seededNoise(i + 777) * 0.28;
    out[i] = click * env * 0.82;
  }
  return out;
}

/** Pop suave para destaques visuais/UI */
function synthPop() {
  const dur = 0.16;
  const n = Math.floor(SAMPLE_RATE * dur);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.sin(Math.min(1, t / 0.012) * (Math.PI / 2)) * Math.exp(-t * 32);
    const freq = 340 + 480 * Math.exp(-t * 40);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    out[i] = Math.sin(phase) * env * 0.78;
  }
  return out;
}

/** Chuva suave contínua em loop sem costura (4 segundos, pink-ish noise filtrado) */
function synthRainLoop() {
  const dur = 4.0;
  const n = Math.floor(SAMPLE_RATE * dur);
  const raw = new Float32Array(n);

  let b0 = 0, b1 = 0, b2 = 0, lp = 0;
  for (let i = 0; i < n; i++) {
    const white = seededNoise(i + 1999);
    // Aproximação leve de ruído rosa + chuva macia
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    const pink = b0 + b1 + b2 + white * 0.045;
    lp = lp * 0.72 + pink * 0.28;

    // Gotículas sutis aleatórias determinísticas
    const dropTrigger = seededNoise(i * 3 + 17) > 0.997 ? 0.16 : 0;
    raw[i] = (lp * 1.45 + dropTrigger) * 0.42;
  }

  // Crossfade suave nas bordas (0.2s) para loop 100% contínuo sem clique
  const fadeSamples = Math.floor(SAMPLE_RATE * 0.2);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (i < fadeSamples) {
      const k = i / fadeSamples;
      out[i] = raw[i] * k + raw[n - fadeSamples + i] * (1 - k);
    } else {
      out[i] = raw[i];
    }
  }
  return out;
}

export function ensureDefaultSfxPlaceholders(targetDir = SFX_DIR) {
  const catalog = {
    'snap.wav': synthSnap,
    'whoosh.wav': synthWhoosh,
    'clock_tick.wav': synthClockTick,
    'pop.wav': synthPop,
    'rain_loop.wav': synthRainLoop
  };

  const created = [];
  for (const [filename, fn] of Object.entries(catalog)) {
    const fullPath = path.join(targetDir, filename);
    if (!fs.existsSync(fullPath)) {
      writeMonoWav(fullPath, fn());
      created.push(filename);
    }
  }
  return created;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const force = process.argv.includes('--force');
  if (force && fs.existsSync(SFX_DIR)) {
    for (const f of ['snap.wav', 'whoosh.wav', 'clock_tick.wav', 'pop.wav', 'rain_loop.wav']) {
      const p = path.join(SFX_DIR, f);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
  }
  const created = ensureDefaultSfxPlaceholders(SFX_DIR);
  if (created.length > 0) {
    console.log(`✅ Placeholders SFX gerados em assets/sfx/: ${created.join(', ')}`);
  } else {
    console.log('ℹ️  Todos os placeholders SFX já existem em assets/sfx/. Use --force para regerar.');
  }
}
