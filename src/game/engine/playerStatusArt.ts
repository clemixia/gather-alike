import type Phaser from 'phaser';
import { STATUS_ART, type PresenceStatus } from '../world/playerStatus';

export function playerStatusTexture(status: PresenceStatus) {
  return `player-status-${status}`;
}

export function preparePlayerStatusTextures(scene: Phaser.Scene) {
  const size = 48;
  for (const status of Object.keys(STATUS_ART) as PresenceStatus[]) {
    const key = playerStatusTexture(status);
    if (scene.textures.exists(key)) continue;
    const texture = scene.textures.createCanvas(key, size, size);
    if (!texture) continue;
    const { color, path, filled } = STATUS_ART[status];
    const ctx = texture.getContext();
    const shape = new Path2D(path);
    ctx.scale(size / 24, size / 24);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#17151d';
    ctx.stroke(shape);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    if (filled) ctx.fill(shape);
    else ctx.stroke(shape);
    texture.refresh();
  }
}
