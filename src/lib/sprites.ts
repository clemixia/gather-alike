/**
 * Character sprite paths, mirroring what preloadCharacterAssets() loads into
 * Phaser. Kept free of the Phaser import so plain React views can use the art.
 */

export const FRAME_COUNT = 8;
export const SPRITE_DIRECTIONS = ['south', 'north', 'east', 'west'] as const;
export type SpriteDirection = (typeof SPRITE_DIRECTIONS)[number];
export type SpriteLook = 'boy' | 'girl';

export function walkFrameSrc(look: SpriteLook, direction: SpriteDirection, frame: number): string {
  return `/assets/characters/${look}/Idle/animations/Walking/${direction}/frame_00${frame}.png`;
}

export function idlePoseSrc(look: SpriteLook, direction: SpriteDirection): string {
  return `/assets/characters/${look}/Idle/rotations/${direction}.png`;
}
