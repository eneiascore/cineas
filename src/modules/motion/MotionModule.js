import * as THREE from 'three';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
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
        const isSecond = cardCount > 0;
        obj = this.factory.create('card_glass', {
          accentColor,
          title: cena.card?.titulo || `${(cena.beat || 'motion').toUpperCase()} • MOTION`,
          subtitle: cena.card?.subtitulo || `TAKE: ${(cena.take || 'dollyIn').toUpperCase()}`,
          metric: cena.card?.metrica || `60 FPS`,
          position: isSecond ? [-1.15, 2.35, -1.1] : [1.05, 1.95, -0.35]
        });
        cardCount++;
        kineticNodes.push({ node: obj, baseScale: 1.0, delay: 0.08 * cardCount });
      } else if (nome === 'esfera_energia') {
        obj = this.factory.create('esfera_energia', {
          accentColor,
          position: [0.82, 0.55, -0.3],
          scale: 0.92
        });
        kineticNodes.push({ node: obj, baseScale: 0.92, delay: 0.04 });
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

    // Elementos cinéticos abstratos sutis (barras/anéis flutuantes de motion graphics).
    const accentFrameMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.42
    });
    const kineticRing = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.012, 12, 96), accentFrameMat);
    kineticRing.position.set(0.35, 0.95, -2.1);
    group.add(kineticRing);
    kineticNodes.push({ node: kineticRing, baseScale: 1.0, delay: 0.0 });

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
      syncAtTime(globalTime, localTime, duration) {
        for (const child of dynamicChildren) {
          child.userData.updateAtTime?.(globalTime, localTime, duration);
        }

        // Entrada e saída cinética 100% determinística (Frame 0 já entra preenchido na cena 1).
        for (const item of kineticNodes) {
          const enter = isFirst
            ? 0.9 + 0.1 * smoothstep(0, 0.35, localTime)
            : smoothstep(item.delay, item.delay + 0.36, localTime);
          const exit = isLast
            ? 1
            : 1 - smoothstep(duration - 0.3, duration, localTime);
          const scaleFactor = Math.max(0.001, item.baseScale * enter * exit);
          item.node.scale.setScalar(scaleFactor);
        }

        kineticRing.rotation.z = globalTime * 0.45;
        kineticRing.rotation.x = Math.sin(globalTime * 0.8) * 0.25;
      }
    };
  }
}
