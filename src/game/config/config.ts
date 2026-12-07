import Phaser from 'phaser';

export const gameConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  antialiasGL: false,
  width: '100%',
  height: '100%',
  // Use the display refresh cycle with a 60 FPS target and smooth unusually long frames.
  fps: { target: 60, min: 20 },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false,
      fixedStep: false, // Advance with each render frame instead of skipping or doubling steps.
    },
  },
  // MainScene is started once from GameCanvas with React data.
  // Auto-starting it here raced with that start and dropped furniture on reload.
  scene: [],
  scale: {
    mode: Phaser.Scale.RESIZE, // canvas = exact window size, no letterbox
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  transparent: true,
};