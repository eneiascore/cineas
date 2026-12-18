import gsap from 'gsap';

const easeInOut = gsap.parseEase('power2.inOut');

/**
 * Varredura macro aproximada em ângulo baixo, destacando detalhes de produtos/showcase.
 */
export function macroSweep({ progress, anchor, distance = 5.4, elevation = 0.85, baseFov = 38, params = {} }) {
  const e = easeInOut(progress);
  const sweepSpan = params.sweepSpan ?? 2.35;
  const x = anchor.x - sweepSpan * 0.5 + sweepSpan * e;
  const z = anchor.z + (params.closeDistance ?? distance) - Math.sin(e * Math.PI) * 0.65;
  const y = elevation + e * 0.55;

  return {
    position: [x, y, z],
    lookAt: [anchor.x + (e - 0.5) * 0.25, anchor.y + 0.08, anchor.z],
    fov: baseFov - Math.sin(e * Math.PI) * 2.5,
    roll: -0.025 + e * 0.05
  };
}
