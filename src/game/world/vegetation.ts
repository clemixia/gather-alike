import Phaser from 'phaser';
import { getStreetLayout, type HouseLayout, type WallRect } from './layouts';
import { BUSH_TEXTURES, GRASS_TEXTURES, prepareVegetationTextures, type TreeTexture } from './vegetationArt';

type Planting = readonly [texture: TreeTexture | typeof BUSH_TEXTURES[number], x: number, y: number, scale: number];

// The offsets follow the gate so every house style shares the same planting beds.
const TREES: readonly Planting[] = [
  ['tree-birch', -328, -625, 0.94], ['tree-oak', -344, -457, 1.05], ['tree-fir', -349, -270, 0.91],
  ['tree-maple', -347, -157, 0.84], ['tree-fir', -220, -706, 0.9], ['tree-oak', 204, -695, 0.9],
  ['tree-maple', 344, -537, 1.04], ['tree-fir', 350, -366, 1.04], ['tree-birch', 330, -201, 1.05],
  ['tree-oak', 351, -154, 0.81],
  ['tree-oak', -560, -613, 1.07], ['tree-birch', -473, -521, 0.9], ['tree-fir', -743, -471, 1.04],
  ['tree-maple', -550, -333, 0.97], ['tree-oak', -658, -213, 1.11], ['tree-birch', -837, -168, 1.05],
  ['tree-fir', -515, -113, 0.89], ['tree-maple', -710, 109, 0.93], ['tree-fir', -888, 75, 0.86],
  ['tree-fir', 499, -620, 0.97], ['tree-oak', 619, -563, 1.09], ['tree-fir', 810, -502, 1.12],
  ['tree-birch', 519, -420, 0.96], ['tree-maple', 710, -324, 0.94], ['tree-oak', 511, -230, 0.96],
  ['tree-fir', 600, -143, 1.1], ['tree-birch', 854, -119, 1.08], ['tree-oak', 685, 85, 0.98],
  ['tree-oak', -308, 120, 0.92], ['tree-birch', -499, 91, 0.87],
  ['tree-maple', 294, 100, 0.88], ['tree-fir', 475, 139, 0.9],
];

const BUSHES: readonly Planting[] = [
  ['bush-laurel', -302, -580, 0.9], ['bush-sage', -348, -419, 1], ['bush-flowering', -319, -230, 0.87],
  ['bush-flowering', -384, -119, 0.82], ['bush-laurel', 330, -589, 0.96], ['bush-sage', 378, -481, 1.07],
  ['bush-flowering', 310, -148, 0.96], ['bush-sage', 384, -95, 0.93],
  ['bush-flowering', -84, 60, 0.82], ['bush-laurel', -204, 94, 1.1], ['bush-sage', -189, 120, 0.79],
  ['bush-sage', -357, 48, 0.99], ['bush-laurel', -385, 68, 0.83],
  ['bush-flowering', 105, 56, 0.86], ['bush-laurel', 196, 121, 1.04], ['bush-sage', 249, 69, 0.86],
  ['bush-flowering', 388, 97, 0.95], ['bush-laurel', 431, 59, 1.1],
];

const FAR_TREES: readonly Planting[] = [
  ['tree-oak', -646, 144, 1.04], ['tree-birch', -415, 113, 0.94], ['tree-fir', -246, 158, 0.98],
  ['tree-maple', 241, 137, 0.94], ['tree-fir', 426, 161, 1.06], ['tree-oak', 630, 155, 1.01],
  ['tree-maple', -541, 291, 0.93], ['tree-oak', -172, 325, 0.96], ['tree-birch', 126, 269, 1.02],
  ['tree-maple', 520, 313, 1.04],
];

export function buildVegetation(scene: Phaser.Scene, layout: HouseLayout, shadows: Phaser.GameObjects.Graphics) {
  prepareVegetationTextures(scene);
  const visuals: Phaser.GameObjects.Image[] = [];
  const obstacles: WallRect[] = [];
  const random = new Phaser.Math.RandomDataGenerator(['house-planting']);
  const { bounds, gate } = layout.property;
  const { nearSidewalk, farSidewalk } = getStreetLayout(layout);
  const farEdge = farSidewalk.y + farSidewalk.height;
  const right = bounds.x + bounds.width;
  const bushTextures = [...BUSH_TEXTURES];
  const grassTextures = [...GRASS_TEXTURES];

  function addPlant([texture, x, y, scale]: Planting, baseY: number, tree = false) {
    const worldX = gate.x + x;
    const worldY = baseY + y;
    const plant = scene.add.image(worldX, worldY, texture)
      .setOrigin(0.5, 1).setScale(scale).setDepth(worldY).setName(texture);
    visuals.push(plant);
    const shadeWidth = plant.displayWidth * (tree ? 0.76 : 0.9);
    shadows.fillStyle(0x394a37, 0.19).fillEllipse(worldX + 8, worldY + 1, shadeWidth, tree ? 22 : 9);
    shadows.fillStyle(0x394a37, 0.18).fillEllipse(worldX + 3, worldY, shadeWidth * 0.64, tree ? 13 : 6);

    if (tree && worldX > bounds.x && worldX < right && worldY < nearSidewalk.y) {
      obstacles.push({ x: worldX, y: worldY - 6, w: Math.round(17 * scale), h: 10 });
    }
  }

  for (const planting of TREES) addPlant(planting, gate.y, true);
  for (const planting of BUSHES) addPlant(planting, gate.y);
  for (const planting of FAR_TREES) addPlant(planting, farEdge, true);

  // Add looser clusters around trees in the open fields and on the far verge.
  for (const [, x, y] of TREES) {
    if (Math.abs(x) < 440) continue;
    const bush = random.pick(bushTextures);
    const offsetX = x < 0 ? 40 : -40;
    addPlant([bush, x + offsetX, y + random.between(8, 16), random.realInRange(0.8, 1.17)], gate.y);
  }
  for (const [, x, y] of FAR_TREES) {
    addPlant([random.pick(bushTextures), x + 43, y - 66, 0.9], farEdge);
  }

  // Keep the path, pavement, house, and the two front yard activity areas open.
  const fields = [
    [bounds.x - 880, layout.left - 46, bounds.y - 20, layout.height],
    [layout.left + layout.width + 46, right + 880, bounds.y - 20, layout.height],
    [bounds.x - 880, bounds.x - 25, layout.height, gate.y + 23],
    [right + 25, right + 880, layout.height, gate.y + 23],
    [bounds.x - 880, gate.x - gate.span / 2 - 25, gate.y + 23, nearSidewalk.y - 18],
    [gate.x + gate.span / 2 + 25, right + 880, gate.y + 23, nearSidewalk.y - 18],
    [bounds.x - 880, right + 880, bounds.y - 215, bounds.y - 23],
    [bounds.x - 880, right + 880, farEdge + 40, farEdge + 410],
  ];
  for (const [left, edge, top, bottom] of fields) {
    for (let y = top + 23; y + 24 < bottom; y += 53) {
      for (let x = left + 25; x + 26 < edge; x += 67) {
        if (random.frac() < 0.2) continue;
        const grass = scene.add.image(x + random.between(-23, 23), y + random.between(-22, 22), random.pick(grassTextures))
          .setOrigin(0.5, 1).setFlipX(random.frac() < 0.5).setDepth(-997).setName('field-grass');
        visuals.push(grass);
      }
    }
  }

  return { visuals, obstacles };
}
