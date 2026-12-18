/**
 * Movimento orgânico de câmera na mão (handheld) com ruído multifrequência 100% determinístico
 * baseado exclusivamente no tempo `time` (sem Math.random).
 */
function deterministicNoise(t, seed = 0) {
  return (
    Math.sin(t * 2.3 + seed) * 0.5 +
    Math.sin(t * 5.1 + seed * 1.7) * 0.3 +
    Math.sin(t * 9.7 + seed * 2.9) * 0.2
  );
}

export function handheld({ progress, time, anchor, distance = 6.5, elevation = 1.38, baseFov = 43, params = {} }) {
  const intensity = params.intensity ?? 1.0;

  const nx = deterministicNoise(time, 1.2) * 0.16 * intensity;
  const ny = deterministicNoise(time * 0.92, 4.7) * 0.12 * intensity;
  const nz = deterministicNoise(time * 0.75, 8.3) * 0.11 * intensity;
  const roll = deterministicNoise(time * 1.15, 13.1) * 0.026 * intensity;

  // Aproximação tensa sutil ao longo do beat de conflito.
  const creepZ = -progress * 0.55;
  const driftX = (progress - 0.5) * 0.65;

  return {
    position: [
      anchor.x + driftX + nx,
      elevation + ny,
      anchor.z + distance + creepZ + nz
    ],
    lookAt: [
      anchor.x + nx * 0.35,
      anchor.y + ny * 0.35,
      anchor.z
    ],
    fov: baseFov + Math.sin(time * 3.4) * 0.45 * intensity,
    roll
  };
}
