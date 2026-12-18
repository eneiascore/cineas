import gsap from 'gsap';

const easeInOut = gsap.parseEase('power2.inOut');

/**
 * Aproximação cinematográfica suave em direção ao sujeito com leve elevação vertical.
 */
export function dollyIn({ progress, anchor, distance = 7.4, elevation = 1.45, baseFov = 42, params = {} }) {
  const e = easeInOut(progress);
  const startDist = params.startDistance ?? distance + 1.5;
  const endDist = params.endDistance ?? distance - 1.15;
  const lateralOffset = params.lateralOffset ?? 0.55;

  const z = anchor.z + startDist + (endDist - startDist) * e;
  const x = anchor.x - lateralOffset * 0.4 + lateralOffset * e;
  const y = anchor.y + (elevation - anchor.y) + (0.28 - 0.36 * e);

  return {
    position: [x, y, z],
    lookAt: [anchor.x, anchor.y + 0.05, anchor.z],
    fov: baseFov - e * 2.0,
    roll: 0
  };
}
