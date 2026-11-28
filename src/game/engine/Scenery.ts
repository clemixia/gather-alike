import Phaser from 'phaser';

function overlapsView(camera: Phaser.Cameras.Scene2D.Camera, left: number, top: number, right: number, bottom: number) {
  const view = camera.worldView;
  // Keep a small margin for fractional zoom and the camera's shake effect.
  const margin = 12;
  return left <= view.right + margin && right >= view.left - margin &&
    top <= view.bottom + margin && bottom >= view.top - margin;
}

export class SceneryImage extends Phaser.GameObjects.Image {
  override willRender(camera: Phaser.Cameras.Scene2D.Camera) {
    if (!super.willRender(camera)) return false;
    const width = this.displayWidth;
    const height = this.displayHeight;
    const left = this.x - width * this.originX;
    const top = this.y - height * this.originY;
    return overlapsView(camera, left, top, left + width, top + height);
  }
}

export class SceneryLayer extends Phaser.GameObjects.Layer {
  private readonly bounds: Phaser.Geom.Rectangle;

  constructor(scene: Phaser.Scene, children: Phaser.GameObjects.GameObject[], bounds: Phaser.Geom.Rectangle) {
    super(scene, children);
    this.bounds = bounds;
  }

  override willRender(camera: Phaser.Cameras.Scene2D.Camera) {
    const bounds = this.bounds;
    return super.willRender(camera) && overlapsView(camera, bounds.left, bounds.top, bounds.right, bounds.bottom);
  }
}

export function groupGroundScenery(scene: Phaser.Scene, images: SceneryImage[]) {
  const size = 512;
  const chunks = new Map<string, SceneryImage[]>();
  for (const image of images) {
    const key = `${image.depth}:${Math.floor(image.x / size)}:${Math.floor(image.y / size)}`;
    const chunk = chunks.get(key);
    if (chunk) chunk.push(image);
    else chunks.set(key, [image]);
  }

  const bounds = new Phaser.Geom.Rectangle();
  return Array.from(chunks.values(), (chunk) => {
    const area = chunk[0].getBounds();
    for (let i = 1; i < chunk.length; i++) Phaser.Geom.Rectangle.Union(area, chunk[i].getBounds(bounds), area);
    return scene.add.existing(new SceneryLayer(scene, chunk, area)).setDepth(chunk[0].depth);
  });
}
