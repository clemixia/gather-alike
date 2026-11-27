export interface FurnitureType {
  id: string;
  name: string;
  emoji: string;
  width: number;
  height: number;
  color: number;
  category: 'seating' | 'sleeping' | 'storage' | 'decor' | 'lighting';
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