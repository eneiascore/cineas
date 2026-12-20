import * as THREE from 'three';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smootherstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function collectFadeableMaterials(root) {
  const items = [];
  root.traverse((obj) => {
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      if (mat && mat.transparent && typeof mat.opacity === 'number') {
        if (mat.userData._baseOpacity === undefined) {
          mat.userData._baseOpacity = mat.opacity;
        }
        items.push(mat);
      }
    }
  });
  return items;
}

/**
 * Especialização dedicada a Motion Graphics e dicas tech:
 * grids neon, partículas atmosféricas, cards glass flutuantes e elementos abstratos cinéticos.
 */
export class MotionModule {
  constructor({ proceduralFactory }) {
    this.factory = proceduralFactory;
  }

  async buildScene(cena, { accentColor = '#38bdf8', sceneIndex = 0, totalScenes = 1 } = {}) {
    const group = new THREE.Group();
    group.name = `motion-scene:${cena.id}`;

    const elementos = cena.elementos || ['grid_neon', 'particulas_atmosfera', 'card_glass'];
    const dynamicChildren = [];
    const kineticNodes = [];

    let cardCount = 0;

    for (const nome of elementos) {
      let obj;

      if (nome === 'card_glass') {
        const cardCfg = Array.isArray(cena.cards) ? cena.cards[cardCount] || cena.card : cena.card;
        const isSecond = cardCount > 0;
        const defaultPos = isSecond ? [-0.95, 2.1, -1.1] : [0.68, 1.82, -0.55];
        obj = this.factory.create('card_glass', {
          accentColor,
          title: cardCfg?.titulo || `${(cena.beat || 'motion').toUpperCase()} • MOTION`,
          subtitle: cardCfg?.subtitulo || `TAKE: ${(cena.take || 'dollyIn').toUpperCase()}`,
          metric: cardCfg?.metrica || `60 FPS`,
          position: cardCfg?.posicao || defaultPos,
          scale: cardCfg?.escala ?? 1.0,
          rotationY: cardCfg?.rotacaoY ?? (isSecond ? 0.14 : -0.16)
        });
        cardCount++;
        kineticNodes.push({ node: obj, baseScale: 1.0, baseY: obj.position.y, hasOwnY: true, delay: 0.08 * cardCount });
      } else if (nome === 'esfera_energia') {
        obj = this.factory.create('esfera_energia', {
          accentColor,
          position: [0.82, 0.55, -0.3],
          scale: 0.92
        });
        kineticNodes.push({ node: obj, baseScale: 0.92, baseY: 0.55, hasOwnY: true, delay: 0.04 });
      } else if (nome === 'pedestal') {
        obj = this.factory.create('pedestal', {
          accentColor,
          position: [0.82, -1.92, -0.3]
        });
      } else {
        obj = this.factory.create(nome, { accentColor });
      }

      group.add(obj);
      dynamicChildren.push(obj);
    }

    const showRing = elementos.length > 0 && cena.semAnel !== true;
    const accentFrameMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.42
    });
    let kineticRing = null;
    if (showRing) {
      kineticRing = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.012, 12, 96), accentFrameMat);
      kineticRing.position.set(0.35, 0.95, -2.1);
      group.add(kineticRing);
      kineticNodes.push({ node: kineticRing, baseScale: 1.0, baseY: 0.95, hasOwnY: false, delay: 0.0 });
    }

    const fadeableMats = collectFadeableMaterials(group);
    const isFirst = sceneIndex === 0;
    const isLast = sceneIndex === totalScenes - 1;

    return {
      group,
      setAccentColor(color) {
        accentFrameMat.color.set(color);
        for (const child of dynamicChildren) {
          child.userData.setAccentColor?.(color);
        }
      },
      syncAtTime(globalTime, localTime, duration, transition = null) {
        for (const child of dynamicChildren) {
          child.userData.updateAtTime?.(globalTime, localTime, duration);
        }

        const vis =
          typeof transition === 'object' && transition !== null
            ? transition.visibility
            : 1;
        const exitFactor =
          typeof transition === 'object' && transition !== null
            ? transition.exit
            : isLast
              ? 1
              : 1 - smootherstep(duration - 0.45, duration, localTime);

        // Crossfade suave em materiais translúcidos (grid, partículas, arco, cards).
        for (const mat of fadeableMats) {
          mat.opacity = mat.userData._baseOpacity * vis;
        }

        // Entrada e saída cinética suave com glide vertical determinístico.
        for (const item of kineticNodes) {
          const enter = isFirst
            ? 0.94 + 0.06 * smootherstep(0, 0.55, localTime)
            : smootherstep(item.delay, item.delay + 0.65, localTime);
          const factor = clamp(enter * exitFactor, 0, 1);
          const scaleFactor = Math.max(0.001, item.baseScale * (0.72 + 0.28 * factor) * Math.min(1, factor * 1.4));
          item.node.scale.setScalar(scaleFactor);
          const glideY = (1 - factor) * -0.32;
          item.node.position.y = item.hasOwnY ? item.node.position.y + glideY : item.baseY + glideY;
        }

        if (kineticRing) {
          kineticRing.rotation.z = globalTime * 0.45;
          kineticRing.rotation.x = Math.sin(globalTime * 0.8) * 0.25;
        }
      }
    };
  }
}
