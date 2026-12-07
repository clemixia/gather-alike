import Phaser from 'phaser';
import { STATUS_ART, type PresenceStatus } from '../world/playerStatus';

const TEXTURE_SIZE = 32;
const ARTWORK_SIZE = TEXTURE_SIZE * 4;

export function playerStatusTexture(status: PresenceStatus) {
  return `player-status-${status}`;
}

export function preparePlayerStatusTextures(scene: Phaser.Scene) {
  const artwork = document.createElement('canvas');
  artwork.width = ARTWORK_SIZE;
  artwork.height = ARTWORK_SIZE;
  const ctx = artwork.getContext('2d');
  if (!ctx) return;

  // The artwork uses a 24-unit viewBox with a half-unit of padding on each edge.
  const scale = ARTWORK_SIZE / 25;
  for (const status of Object.keys(STATUS_ART) as PresenceStatus[]) {
    const key = playerStatusTexture(status);
    if (scene.textures.exists(key)) continue;
    const texture = scene.textures.createCanvas(key, TEXTURE_SIZE, TEXTURE_SIZE);
    if (!texture) continue;

    const { color, path, filled } = STATUS_ART[status];
    const shape = new Path2D(path);
    ctx.clearRect(0, 0, ARTWORK_SIZE, ARTWORK_SIZE);
    ctx.save();
    ctx.translate(scale / 2, scale / 2);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#17151d';
    ctx.stroke(shape);

    const tint = Phaser.Display.Color.HexStringToColor(color);
    const finish = ctx.createLinearGradient(5, 2, 19, 22);
    finish.addColorStop(0, tint.clone().brighten(17).rgba);
    finish.addColorStop(0.52, color);
    finish.addColorStop(1, tint.darken(14).rgba);
    ctx.fillStyle = finish;
    ctx.strokeStyle = finish;
    ctx.lineWidth = 2.4;
    if (filled || status === 'sleeping') ctx.fill(shape);
    else ctx.stroke(shape);
    ctx.restore();

    // Pre-filter the outlines before Phaser draws the small nickname badge.
    const target = texture.getContext();
    target.imageSmoothingQuality = 'high';
    target.drawImage(artwork, 0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
    texture.refresh().setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
}
