#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PROJECTS_DIR = path.join(ROOT_DIR, 'projects');

function escapeXml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/**
 * Converte siglas/termos técnicos para pronúncia natural em PT-BR no sintetizador,
 * preservando o texto original intacto na legenda (`fala`).
 */
function toPortugueseSpeechText(text) {
  return String(text || '')
    .replace(/\bThree\.js\b/gi, 'Trí Djêi Ésse')
    .replace(/\bWebM\b/gi, 'Uébi Ême')
    .replace(/\bGLB\b/gi, 'Gê Éle Bê')
    .replace(/\bHUD\b/gi, 'Râdi')
    .replace(/\bCLI\b/gi, 'Cê Éle Í')
    .replace(/\b60\s*fps\b/gi, 'sessenta quadros por segundo')
    .replace(/\b3D\b/gi, 'três D')
    .replace(/\bMotion\b/g, 'Môuchon')
    .replace(/\bShowcase\b/g, 'Chôuqueise')
    .replace(/\bStorytelling\b/g, 'Istóriteling')
    .replace(/\bCineas\b/g, 'Cinéas');
}

function synthesizeWavWindows({ text, voiceQuery = 'Daniel', rate = '+16%', pitch = '-2%', outWav }) {
  const ssml = [
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="pt-BR">`,
    `  <prosody rate="${rate}" pitch="${pitch}">${escapeXml(text)}</prosody>`,
    `</speak>`
  ].join('\n');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cineas-tts-'));
  const ssmlFile = path.join(tmpDir, 'input.ssml');
  const psFile = path.join(tmpDir, 'synth.ps1');

  fs.writeFileSync(ssmlFile, ssml, 'utf-8');

  const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.DataReader,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
})[0]

function Await-WinRT($winRtTask, $resultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($resultType)
  $netTask = $asTask.Invoke($null, @($winRtTask))
  $netTask.Wait(-1) | Out-Null
  return $netTask.Result
}

$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$synth.Options.SpeakingRate = 1.18
$synth.Options.AudioPitch = 0.96
$voice = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object {
  $_.Language -like 'pt-BR*' -and $_.Gender -eq 'Male' -and $_.DisplayName -like '*${voiceQuery}*'
} | Select-Object -First 1

if (-not $voice) {
  $voice = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object {
    $_.Language -like 'pt-BR*' -and $_.Gender -eq 'Male'
  } | Select-Object -First 1
}

if (-not $voice) {
  throw 'Nenhuma voz masculina pt-BR encontrada no Windows Speech Synthesis.'
}

$synth.Voice = $voice
$ssmlText = Get-Content -Raw -Encoding UTF8 -Path '${ssmlFile.replaceAll("'", "''")}'
$stream = Await-WinRT ($synth.SynthesizeSsmlToStreamAsync($ssmlText)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])

$reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
$size = [uint32]$stream.Size
$loadOp = $reader.LoadAsync($size)
$asTaskUint = $asTaskGeneric.MakeGenericMethod([uint32])
$loadTask = $asTaskUint.Invoke($null, @($loadOp))
$loadTask.Wait(-1) | Out-Null

$bytes = New-Object byte[] $size
$reader.ReadBytes($bytes)
[System.IO.File]::WriteAllBytes('${outWav.replaceAll("'", "''")}', $bytes)
$reader.Dispose()
$stream.Dispose()
$synth.Dispose()
Write-Output "VOICE=$($voice.DisplayName)"
`;

  fs.writeFileSync(psFile, psScript, 'utf-8');

  try {
    const out = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psFile],
      { encoding: 'utf-8' }
    );
    return out.trim();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function masterToMp3(inWav, outMp3) {
  // Remove silêncio excessivo nas bordas/pausas longas, aplica EQ de estúdio masculino e normaliza volume.
  const filter = [
    'silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB:stop_periods=-1:stop_duration=0.32:stop_threshold=-42dB',
    'areverse',
    'silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB',
    'areverse',
    'highpass=f=85',
    'equalizer=f=190:t=q:w=1.2:g=2.8',
    'equalizer=f=3000:t=q:w=1.4:g=2.2',
    'acompressor=threshold=-18dB:ratio=3:attack=8:release=80',
    'loudnorm=I=-15:TP=-1.5:LRA=8'
  ].join(',');

  execFileSync(
    'ffmpeg',
    ['-y', '-i', inWav, '-af', filter, '-ar', '44100', '-ac', '1', '-b:a', '192k', outMp3],
    { stdio: 'pipe' }
  );
}

function probeDurationSeconds(audioPath) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', audioPath],
    { encoding: 'utf-8' }
  );
  return parseFloat(out.trim()) || 2.5;
}

function main() {
  const projectSlug = process.argv[2] || 'exemplo-storytelling';
  const projectDir = path.join(PROJECTS_DIR, projectSlug);
  const roteiroPath = path.join(projectDir, 'roteiro.json');

  if (!fs.existsSync(roteiroPath)) {
    console.error(`❌ Roteiro não encontrado em: ${roteiroPath}`);
    process.exit(1);
  }

  const roteiro = JSON.parse(fs.readFileSync(roteiroPath, 'utf-8'));
  const audioDir = path.join(projectDir, 'assets', 'audio');
  fs.mkdirSync(audioDir, { recursive: true });

  const leadIn = 0.18;
  const tailPause = 0.34;
  let cursor = 0;

  console.log(`\n🎙️  Gerando narração masculina (PT-BR) para o projeto "${projectSlug}"...\n`);

  for (let i = 0; i < roteiro.cenas.length; i++) {
    const cena = roteiro.cenas[i];
    const spokenText = cena.falaTTS || toPortugueseSpeechText(cena.fala);
    const filename = `${cena.id}.mp3`;
    const outMp3 = path.join(audioDir, filename);
    const tmpWav = path.join(audioDir, `${cena.id}.tmp.wav`);

    const voiceInfo = synthesizeWavWindows({
      text: spokenText,
      voiceQuery: 'Daniel',
      rate: '+16%',
      pitch: '-2%',
      outWav: tmpWav
    });

    masterToMp3(tmpWav, outMp3);
    fs.rmSync(tmpWav, { force: true });

    const clipDur = probeDurationSeconds(outMp3);
    const sceneStart = Number(cursor.toFixed(2));
    const sceneDuration = Number((leadIn + clipDur + tailPause).toFixed(2));
    const sceneEnd = Number((sceneStart + sceneDuration).toFixed(2));

    cena.inicio = sceneStart;
    cena.fim = sceneEnd;
    cena.audio = filename;
    cena.audioDelay = leadIn;

    cursor = sceneEnd;

    console.log(
      `   ✅ ${filename.padEnd(24)} | ${clipDur.toFixed(2)}s áudio -> cena [${sceneStart.toFixed(2)}s - ${sceneEnd.toFixed(2)}s] (${voiceInfo})`
    );
  }

  roteiro.meta = roteiro.meta || {};
  roteiro.meta.duracao = Number(cursor.toFixed(2));
  roteiro.meta.narracao = {
    voz: 'Microsoft Daniel (pt-BR • Masculina)',
    modo: 'tts-local'
  };

  fs.writeFileSync(roteiroPath, `${JSON.stringify(roteiro, null, 2)}\n`, 'utf-8');

  console.log(`\n🎬 Roteiro sincronizado! Duração total atualizada para ${roteiro.meta.duracao}s.`);
  console.log(`   Áudios salvos em: projects/${projectSlug}/assets/audio/\n`);
}

main();
