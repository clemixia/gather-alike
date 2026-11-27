import Phaser from 'phaser';
import { getFenceSegments, type HouseLayout, type WallRect } from './layouts';

const YARD_ART = [
  'fence', 'fence-side', 'fence-post', 'slide', 'swings', 'sandbox',
  'flower-bed', 'vegetable-bed', 'watering-can',
] as const;

type YardArt = typeof YARD_ART[number];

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

  for (const asset of YARD_ART) {
    scene.textures.get(yardKey(asset)).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }

  for (const segment of obstacles) {
    const horizontal = segment.w > segment.h;
    const fence = horizontal
      ? scene.add.tileSprite(segment.x, segment.y + 2, segment.w, 32, yardKey('fence'))
        .setOrigin(0.5, 1).setDepth(segment.y)
      : scene.add.tileSprite(segment.x, segment.y, 12, segment.h, yardKey('fence-side'))
        .setDepth(segment.y + segment.h / 2);
    visuals.push(fence.setName('yard-fence'));
  }

  const right = bounds.x + bounds.width;
  for (const x of [bounds.x, right]) {
    placeProp('fence-post', x, bounds.y);
    placeProp('fence-post', x, gate.y);
  }
  placeProp('fence-post', gate.x - gate.span / 2, gate.y);
  placeProp('fence-post', gate.x + gate.span / 2, gate.y);

  const sand = scene.add.rectangle(playground.x, playground.y, playground.width, playground.height, 0xdfb38a)
    .setOrigin(0).setStrokeStyle(3, 0xa48764).setDepth(-17).setName('playground-sand');
  visuals.push(sand);
  const playgroundTrim = scene.add.rectangle(
    playground.x + 4, playground.y + 4, playground.width - 8, playground.height - 8
  ).setOrigin(0).setStrokeStyle(2, 0xeac49a).setDepth(-16);
  visuals.push(playgroundTrim);

  placeProp('swings', playground.x + 58, playground.y + 77, { w: 66, h: 15 });
  placeProp('slide', playground.x + 174, playground.y + 78, { w: 49, h: 18 });
  placeProp('sandbox', playground.x + 119, playground.y + 115, { w: 52, h: 26 });

  const stoneWalk = scene.add.graphics().setDepth(-17).setName('garden-stepping-stones');
  for (let i = 0; i < 7; i++) {
    const x = garden.x + 22 + i * 31;
    const y = garden.y + 105 + (i % 2) * 3;
    stoneWalk.fillStyle(0x78805b).fillRoundedRect(x, y + 2, 20, 12, 3);
    stoneWalk.fillStyle(0xcbbb9b).fillRoundedRect(x, y, 20, 11, 3);
    stoneWalk.fillStyle(0xe0ceab).fillRect(x + 4, y + 2, 11, 2);
  }
  visuals.push(stoneWalk);

  placeProp('flower-bed', garden.x + 46, garden.y + 91, { w: 60, h: 70 });
  placeProp('vegetable-bed', garden.x + 119, garden.y + 91, { w: 60, h: 70 });
  placeProp('flower-bed', garden.x + 192, garden.y + 91, { w: 60, h: 70 });
  placeProp('watering-can', garden.x + 14, garden.y + 107);

  return { visuals, obstacles };

  function placeProp(name: YardArt, x: number, y: number, footprint?: Pick<WallRect, 'w' | 'h'>) {
    const prop = scene.add.image(x, y + 2, yardKey(name))
      .setOrigin(0.5, 1).setDepth(y + 0.5).setName(`yard-${name}`);
    visuals.push(prop);

    if (footprint) {
      obstacles.push({ x, y: y - footprint.h / 2, ...footprint });
    }
  }
}
