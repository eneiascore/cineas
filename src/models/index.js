import { createFoneDriver } from './fone-driver.js';
import { createModel as createAvatar } from './avatar.js';

/**
 * Registro central da biblioteca de modelos 3D reutilizáveis do Cineas (`src/models/`).
 * Usado tanto pelos projetos em `projects/` quanto pela página de inspeção `/models`.
 */
export const MODELS = [
  {
    id: 'fone-driver',
    name: 'Fone Studio + Driver Dinâmico',
    category: 'Explicativo / Produto',
    description:
      'Fone over-ear com driver interno articulável (ima-fixo, bobina-cobre e membrana) em modo montado ou vista explodida.',
    parts: ['ima-fixo', 'bobina-cobre', 'membrana'],
    supportsExploded: true,
    defaultCamera: {
      position: [1.15, 0.56, 1.68],
      target: [0, 0.36, 0]
    },
    create: (THREE, options = {}) => createFoneDriver(THREE, options)
  },
  {
    id: 'avatar',
    name: 'Avatar Protagonista',
    category: 'Personagem',
    description:
      'Avatar 3D procedural estilizado com rosto oval-quadrado, óculos Wayfarer, expressão facial e lip-sync determinístico.',
    parts: ['head', 'torso', 'arms', 'legs'],
    supportsExploded: false,
    defaultCamera: {
      position: [0.65, 1.32, 3.65],
      target: [0, 1.1, 0]
    },
    create: (THREE) => createAvatar(THREE)
  }
];

export function listModels() {
  return MODELS;
}

export function getModelById(id) {
  return MODELS.find((m) => m.id === id) || MODELS[0] || null;
}
