import * as THREE from 'three';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Especialização dedicada a Showcase de produtos e objetos 3D:
 * iluminação dedicada de foco, pedestal de estúdio, plataforma giratória
 * e suporte completo a foto 2.5D (.png), modelo .glb ou peça procedural.
 */
export class ShowcaseModule {
  constructor({ assetLoader, proceduralFactory }) {
    this.assetLoader = assetLoader;
    this.factory = proceduralFactory;
  }

  async buildScene(cena, { accentColor = '#38bdf8', sceneIndex = 0, totalScenes = 1 } = {}) {
    const group = new THREE.Group();
    group.name = `showcase-scene:${cena.id}`;

    const elementos = cena.elementos || ['cenario_estudio', 'pedestal', 'esfera_energia'];
    const dynamicChildren = [];

    const stageX = 0.55;
    const stageZ = -0.15;

    // Luz dedicada de destaque de produto (ativa somente quando esta cena de showcase está visível).
    const focusSpot = new THREE.SpotLight(accentColor, 46, 18, Math.PI / 5, 0.65, 1.3);
    focusSpot.position.set(stageX + 1.8, 5.2, 3.6);
    focusSpot.target.position.set(stageX, 0.35, stageZ);
    group.add(focusSpot);
    group.add(focusSpot.target);

    // Base giratória (turntable) para o herói do showcase.
    const heroAnchor = new THREE.Group();
    heroAnchor.position.set(stageX, 0.3, stageZ);
    group.add(heroAnchor);

    let hasHeroFromElements = false;

    for (const nome of elementos) {
      if (nome === 'esfera_energia' && !cena.produto) {
        const hero = this.factory.create('esfera_energia', {
          accentColor,
          position: [0, 0.15, 0],
          scale: 0.96
        });
        heroAnchor.add(hero);
        dynamicChildren.push(hero);
        hasHeroFromElements = true;
      } else if (nome === 'pedestal') {
        const pedestal = this.factory.create('pedestal', {
          accentColor,
          position: [stageX, -1.92, stageZ]
        });
        group.add(pedestal);
        dynamicChildren.push(pedestal);
      } else if (nome === 'card_glass') {
        const specCard = this.factory.create('card_glass', {
          accentColor,
          title: cena.card?.titulo || 'SHOWCASE STUDIO',
          subtitle: cena.card?.subtitulo || `MODO: ${(cena.take || 'macroSweep').toUpperCase()}`,
          metric: cena.card?.metrica || '4K PBR',
          position: [0.65, 1.72, -0.75]
        });
        group.add(specCard);
        dynamicChildren.push(specCard);
      } else {
        const el = this.factory.create(nome, { accentColor });
        group.add(el);
        dynamicChildren.push(el);
      }
    }

    // Suporte nativo a produto externo (módulo .js da CLI, .glb ou foto .png 2.5D) com fallback inteligente.
    if (cena.produto) {
      let productObj;
      let productControls = null;
      if (cena.produto.tipo === 'model' || cena.produto.modelo) {
        const modelRef = cena.produto.modelo || cena.produto.src;
        const loaded = await this.assetLoader.loadModel(modelRef, {
          targetSize: cena.produto.escala ?? 2.1,
          accentColor
        });
        productObj = loaded.group;
        productControls = loaded.controls || null;
      } else if (cena.produto.tipo === 'photo' || cena.produto.imagem) {
        const loaded = await this.assetLoader.loadPhotoPlane(cena.produto.imagem || cena.produto.src, {
          height: cena.produto.altura ?? 2.6,
          framed: cena.produto.framed ?? true,
          accentColor,
          label: cena.produto.nome || 'PRODUTO 2.5D'
        });
        productObj = loaded.object;
      }

      if (productObj) {
        if (productControls) {
          productObj.userData.setAccentColor = (c) => productControls.setAccentColor?.(c);
          productObj.userData.updateAtTime = (gt, lt, dur) => productControls.updateAtTime?.(gt, lt, dur);
        }
        heroAnchor.add(productObj);
        dynamicChildren.push(productObj);
        hasHeroFromElements = true;
      }
    }

    if (!hasHeroFromElements) {
      const fallbackHero = this.factory.create('esfera_energia', {
        accentColor,
        position: [0, 0.15, 0],
        scale: 0.94
      });
      heroAnchor.add(fallbackHero);
      dynamicChildren.push(fallbackHero);
    }

    const isFirst = sceneIndex === 0;
    const isLast = sceneIndex === totalScenes - 1;

    return {
      group,
      setAccentColor(color) {
        focusSpot.color.set(color);
        for (const child of dynamicChildren) {
          child.userData.setAccentColor?.(color);
        }
      },
      syncAtTime(globalTime, localTime, duration) {
        for (const child of dynamicChildren) {
          child.userData.updateAtTime?.(globalTime, localTime, duration);
        }

        const enter = isFirst
          ? 0.92 + 0.08 * smoothstep(0, 0.35, localTime)
          : smoothstep(0.02, 0.42, localTime);
        const exit = isLast
          ? 1
          : 1 - smoothstep(duration - 0.3, duration, localTime);

        heroAnchor.scale.setScalar(Math.max(0.001, enter * exit));
        heroAnchor.rotation.y = localTime * 0.72;
        heroAnchor.position.y = 0.28 + Math.sin(globalTime * 2.0) * 0.1;
      }
    };
  }
}
