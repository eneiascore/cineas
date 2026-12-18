import gsap from 'gsap';

const easeSine = gsap.parseEase('sine.inOut');

/**
 * Órbita lenta e elegante ao redor do sujeito para revelação ou fechamento épico.
 */
export function orbitSlow({ progress, anchor, distance = 6.9, elevation = 1.45, baseFov = 42, params = {} }) {
  const e = easeSine(progress);
  const startAngle = params.startAngle ?? -0.42;
  const endAngle = params.endAngle ?? 0.48;
  const angle = startAngle + (endAngle - startAngle) * e;
  const radius = (params.radius ?? distance) - e * 0.35;

  const x = anchor.x + Math.sin(angle) * radius;
  const z = anchor.z + Math.cos(angle) * radius;
  const y = elevation + Math.sin(e * Math.PI) * 0.32;

  return {
    position: [x, y, z],
    lookAt: [anchor.x, anchor.y, anchor.z],
    fov: baseFov,
    roll: Math.sin(e * Math.PI) * 0.015
  };
}
