import { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import Phaser from 'phaser';
import { gameConfig } from '../../game/config/config';
import MainScene, { type MainSceneConfig } from '../../game/engine/MainScene';

export interface GameCanvasHandle {
  getScene: () => MainScene | null;
}

interface GameCanvasProps {
  sceneConfig?: MainSceneConfig;
}

const GameCanvas = forwardRef<GameCanvasHandle, GameCanvasProps>(({ sceneConfig }, ref) => {
  const gameRef = useRef<Phaser.Game | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneConfigRef = useRef(sceneConfig);
  sceneConfigRef.current = sceneConfig;

  useImperativeHandle(ref, () => ({
    getScene: () => {
      if (!gameRef.current) return null;
      const scene = gameRef.current.scene.getScene('MainScene') as MainScene | null;
      if (!scene?.isReady) return null;
      return scene;
    },
  }));

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const game = new Phaser.Game({
      ...gameConfig,
      parent,
    });

    gameRef.current = game;

    const startScene = () => {
      if (gameRef.current !== game) return;

      if (!game.scene.getScene('MainScene')) {
        game.scene.add('MainScene', MainScene, true, sceneConfigRef.current);
        return;
      }

      game.scene.start('MainScene', sceneConfigRef.current);
    };

    if (game.isBooted) {
      startScene();
    } else {
      game.events.once('ready', startScene);
    }

    return () => {
      game.events.off('ready', startScene);
      game.destroy(true);
      if (gameRef.current === game) {
        gameRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const scene = gameRef.current?.scene.getScene('MainScene') as MainScene | undefined;
    if (scene?.isReady && sceneConfig) {
      scene.updateConfig(sceneConfig);
    }
  }, [sceneConfig]);

  return (
    <div
      ref={containerRef}
      id="game-container"
      data-time-of-day={sceneConfig?.timeOfDay}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
      }}
    />
  );
});

GameCanvas.displayName = 'GameCanvas';
export default GameCanvas;
