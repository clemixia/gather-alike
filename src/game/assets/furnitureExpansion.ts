import atlas from './furnitureExpansionAtlas.json';

export const FURNITURE_EXPANSION_KEY = 'furniture-expansion';
export const FURNITURE_EXPANSION_IMAGE = '/assets/furniture/expansion.png';
export const FURNITURE_EXPANSION_ATLAS = atlas;

const frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }> = atlas.frames;

export function getExpansionFrame(id: string, direction: string = 'south') {
  return frames[`furniture-${id}-${direction}`]?.frame;
}
