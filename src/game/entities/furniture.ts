import type { WallRect } from '../world/layouts';

export const FURNITURE_DIRECTIONS = ['south', 'west', 'north', 'east'] as const;
export type FurnitureDirection = typeof FURNITURE_DIRECTIONS[number];

export interface FurnitureType {
  id: string;
  name: string;
  emoji: string;
  width: number;
  height: number;
  color: number;
  category: 'seating' | 'sleeping' | 'storage' | 'kitchen' | 'decor' | 'lighting';
  footprints?: Record<FurnitureDirection, readonly WallRect[]>;
}

export interface FurnitureInstance {
  id: string;
  house_id: string;
  type: string;
  x: number;
  y: number;
  rotation: number;
  props: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

export const FURNITURE_CATALOG: FurnitureType[] = [
  // Sleeping
  { id: 'bed', name: 'Bed', emoji: '🛏️', width: 64, height: 96, color: 0xffb3c1, category: 'sleeping' },
  { id: 'sharebed', name: 'Shared Bed', emoji: '🛏️', width: 80, height: 96, color: 0xffb3c1, category: 'sleeping' },

  // Seating
  { id: 'sofa', name: 'Sofa', emoji: '🛋️', width: 80, height: 40, color: 0xb19cd9, category: 'seating' },
  { id: 'chair', name: 'Chair', emoji: '🪑', width: 32, height: 32, color: 0xc9a96e, category: 'seating' },

  // Storage & tables
  { id: 'table', name: 'Table', emoji: '🪵', width: 64, height: 48, color: 0xa0785a, category: 'storage' },
  { id: 'bookshelf', name: 'Bookshelf', emoji: '📚', width: 48, height: 24, color: 0x6b4423, category: 'storage' },
  { id: 'cabinet', name: 'Cabinet', emoji: '🗄️', width: 48, height: 24, color: 0x8b6f47, category: 'storage' },
  { id: 'computer', name: 'Computer', emoji: '💻', width: 32, height: 24, color: 0x9c7c54, category: 'storage' },
  // Kitchen
  { id: 'refrigerator', name: 'Refrigerator', emoji: '❄️', width: 40, height: 72, color: 0xa4c3b3, category: 'kitchen' },
  { id: 'sink', name: 'Sink', emoji: '🚰', width: 58, height: 57, color: 0x98abae, category: 'kitchen' },
  { id: 'dining-table', name: 'Dining Table for Four', emoji: '🍽️', width: 72, height: 52, color: 0xd3a174, category: 'kitchen' },
  { id: 'dining-chair', name: 'Dining Chair', emoji: '🪑', width: 28, height: 50, color: 0xaeb58a, category: 'kitchen' },
  {
    id: 'corner-counter', name: 'L-shaped Cabinet Counter', emoji: '🗄️', width: 84, height: 65,
    color: 0xe4c8a2, category: 'kitchen',
    // The two cabinet runs are measured from each sprite's center at floor level.
    footprints: {
      south: [{ x: -0.1, y: 3.9, w: 82, h: 13 }, { x: -22.9, y: 21.5, w: 28, h: 22 }],
      west: [{ x: 17, y: 15, w: 36, h: 50 }, { x: -15.8, y: -2.9, w: 38, h: 14 }],
      north: [{ x: 0.1, y: 25.6, w: 82, h: 13 }, { x: 22.9, y: 8, w: 28, h: 22 }],
      east: [{ x: -17, y: 15, w: 36, h: 50 }, { x: 15.8, y: 32.9, w: 38, h: 14 }],
    },
  },
];

export function getFurnitureType(id: string): FurnitureType | undefined {
  return FURNITURE_CATALOG.find((f) => f.id === id);
}
// 🎛️ Per-furniture size multipliers (1 = PNG's natural size)
export const FURNITURE_SCALE_OVERRIDES: Record<string, number> = {
  sofa: 1.5,
  chair: 1.005,
  table: 1.75,
  bookshelf: 1.5,
  cabinet: 1.25,
  computer: 1.5,
  sharebed: 1.25,
};