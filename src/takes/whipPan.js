import gsap from 'gsap';

const easeExpo = gsap.parseEase('expo.out');

/**
 * Entrada enérgica com chicotada lateral de câmera (whip pan) e assentamento firme.
 */
export function whipPan({ progress, anchor, distance = 6.8, elevation = 1.4, baseFov = 42, params = {} }) {
  const whipT = Math.min(1, progress / 0.34);
  const settle = easeExpo(whipT);
  const direction = params.direction ?? 1;

  const panAngle = (1 - settle) * 1.05 * direction + progress * -0.14 * direction;
  const radius = distance - settle * 0.45;
  const x = anchor.x + Math.sin(panAngle) * radius;
  const z = anchor.z + Math.cos(panAngle) * radius;
  const y = elevation + (1 - settle) * 0.25;

  // Leve abertura de FOV no pico do movimento para sensação de velocidade.
  const speedKick = Math.sin(whipT * Math.PI) * 5.5;
  const roll = (1 - settle) * 0.08 * direction;

  return {
    position: [x, y, z],
    lookAt: [anchor.x + (1 - settle) * 1.1 * direction, anchor.y, anchor.z],
    fov: baseFov + speedKick,
    roll
  };
}
