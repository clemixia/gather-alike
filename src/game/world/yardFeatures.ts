import Phaser from 'phaser';
import { getFenceSegments, type HouseLayout, type WallRect } from './layouts';
import { buildVegetation } from './vegetation';

const YARD_ART = [
  'fence', 'fence-side', 'fence-post', 'slide', 'swings', 'sandbox',
  'flower-bed', 'vegetable-bed', 'watering-can',
] as const;

type YardArt = typeof YARD_ART[number];
const SHADOW = 0x353e36;
const WALL_BAY = 128;

function yardKey(name: YardArt): string {
  return `yard-${name}`;
}

export function preloadYardFeatures(scene: Phaser.Scene) {
  for (const asset of YARD_ART) {
    scene.load.image(yardKey(asset), `/assets/outside/${asset}.png`);
  }
}

export function buildYardFeatures(scene: Phaser.Scene, layout: HouseLayout) {
  const visuals: Phaser.GameObjects.GameObject[] = [];
  const obstacles = getFenceSegments(layout);
  const { bounds, gate, playground, garden } = layout.property;
  const shadows = scene.add.graphics().setDepth(-1000).setName('yard-shadows');
  visuals.push(shadows);

  // Cast the house shadow to the lower right, under the walls and floor.
  shadows.fillStyle(SHADOW, 0.13).fillRect(layout.left + 9, 9, layout.width + 10, layout.height + 11);
  shadows.fillStyle(SHADOW, 0.10).fillRect(layout.left + 5, 5, layout.width + 7, layout.height + 6);

  for (const asset of YARD_ART) {
    scene.textures.get(yardKey(asset)).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }

  for (const segment of obstacles) {
    const horizontal = segment.w > segment.h;
    const fence = horizontal
      ? scene.add.tileSprite(segment.x, segment.y + 2, segment.w, 52, yardKey('fence'))
        .setOrigin(0.5, 1).setDepth(segment.y)
      : scene.add.tileSprite(segment.x, segment.y, 18, segment.h, yardKey('fence-side'))
        .setDepth(segment.y + segment.h / 2);
    visuals.push(fence.setName('yard-fence'));

    const left = segment.x - segment.w / 2;
    const top = segment.y - segment.h / 2;
    shadows.fillStyle(SHADOW, 0.16).fillRect(left + 5, top + 5, segment.w + 8, segment.h + 8);

    const length = horizontal ? segment.w : segment.h;
    const bays = Math.ceil(length / WALL_BAY);
    for (let i = 1; i < bays; i++) {
      const offset = length * i / bays - length / 2;
      placeProp('fence-post', segment.x + (horizontal ? offset : 0), segment.y + (horizontal ? 0 : offset));
    }
  }

  const right = bounds.x + bounds.width;
  for (const x of [bounds.x, right]) {
    placeProp('fence-post', x, bounds.y);
    placeProp('fence-post', x, gate.y);
  }
  placeProp('fence-post', gate.x - gate.span / 2, gate.y);
  placeProp('fence-post', gate.x + gate.span / 2, gate.y);

  placeProp('swings', playground.x + 58, playground.y + 77, { w: 66, h: 15 });
  placeProp('slide', playground.x + 174, playground.y + 78, { w: 49, h: 18 });
  placeProp('sandbox', playground.x + 119, playground.y + 90, { w: 52, h: 26 });

  const stoneWalk = scene.add.graphics().setDepth(-17).setName('garden-stepping-stones');
  for (let i = 0; i < 7; i++) {
    const x = garden.x + 22 + i * 31;
    const y = garden.y + 86 + (i % 2) * 2;
    stoneWalk.fillStyle(0x78805b).fillRoundedRect(x, y + 2, 20, 12, 3);
    stoneWalk.fillStyle(0xcbbb9b).fillRoundedRect(x, y, 20, 11, 3);
    stoneWalk.fillStyle(0xe0ceab).fillRect(x + 4, y + 2, 11, 2);
  }
  visuals.push(stoneWalk);

  placeProp('flower-bed', garden.x + 46, garden.y + 80, { w: 60, h: 70 });
  placeProp('vegetable-bed', garden.x + 119, garden.y + 80, { w: 60, h: 70 });
  placeProp('flower-bed', garden.x + 192, garden.y + 80, { w: 60, h: 70 });
  placeProp('watering-can', garden.x + 14, garden.y + 90);

  const vegetation = buildVegetation(scene, layout);
  visuals.push(...vegetation.visuals);
  obstacles.push(...vegetation.obstacles);

  return { visuals, obstacles, fieldTreeTrunks: vegetation.fieldTreeTrunks };

  function placeProp(name: YardArt, x: number, y: number, footprint?: Pick<WallRect, 'w' | 'h'>) {
    const prop = scene.add.image(x, y + 2, yardKey(name))
      .setOrigin(0.5, 1).setDepth(y + 0.5).setName(`yard-${name}`);
    visuals.push(prop);

    const shadowWidth = footprint?.w ?? prop.width;
    const shadowHeight = Math.min(footprint?.h ?? 8, 20);
    shadows.fillStyle(SHADOW, 0.14).fillEllipse(x + 9, y + 2, shadowWidth + 15, shadowHeight + 6);
    shadows.fillStyle(SHADOW, 0.15).fillEllipse(x + 4, y, shadowWidth + 3, shadowHeight);

    if (footprint) {
      obstacles.push({ x, y: y - footprint.h / 2, ...footprint });
    }
  }
}
