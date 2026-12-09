import type { WallRect } from '../world/layouts';
import type { RestPose } from '../types';
import { getExpansionFrame } from '../assets/furnitureExpansion';

export const FURNITURE_DIRECTIONS = ['south', 'west', 'north', 'east'] as const;
export type FurnitureDirection = typeof FURNITURE_DIRECTIONS[number];

export interface FurnitureType {
  id: string;
  name: string;
  emoji: string;
  width: number;
  height: number;
  color: number;
  category: 'seating' | 'sleeping' | 'storage' | 'kitchen' | 'gaming' | 'mats' | 'decor' | 'lighting';
  expansionArt?: true;
  mat?: { shape: FurnitureMatShape; size: FurnitureMatSize };
  tabletop?: true;
  occludesAvatar?: true;
  rest?: {
    pose: RestPose;
    spots?: 2;
    // Cushion anchors from the top-left of the trimmed, unscaled artwork. West mirrors east.
    cushion?: {
      south: readonly [x: number, y: number];
      east: readonly [x: number, y: number, spotOffset?: number];
    };
    // Top row of the foreground armrest in the trimmed side-facing artwork.
    sideArmrestY?: number;
    // Measurements in pixels of the trimmed north-facing artwork, before furniture scaling.
    north?: { inset: number; openings?: readonly WallRect[] };
  };
  // Screen-space distance between the front and rear ground contacts in the unscaled sprite.
  floorDepth?: { front: number; side: number };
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

export const FURNITURE_MAT_SHAPES = [
  { id: 'oval', label: 'Oval' },
  { id: 'rectangle', label: 'Rectangle' },
] as const;

export const FURNITURE_MAT_SIZES = [
  { id: 'small', label: 'Small' },
  { id: 'medium', label: 'Medium' },
  { id: 'large', label: 'Large' },
] as const;

export type FurnitureMatShape = typeof FURNITURE_MAT_SHAPES[number]['id'];
export type FurnitureMatSize = typeof FURNITURE_MAT_SIZES[number]['id'];

const MAT_STYLES = [
  { id: 'rose-bloom', name: 'Rose Bloom', color: 0xb97687 },
  { id: 'sage-check', name: 'Sage Check', color: 0x829674 },
  { id: 'cobalt-wave', name: 'Cobalt Wave', color: 0x5e7ca4 },
  { id: 'honey-sunburst', name: 'Honey Sunburst', color: 0xbb8d52 },
  { id: 'slate-stripe', name: 'Slate Stripe', color: 0x626477 },
  { id: 'lilac-stars', name: 'Lilac Stars', color: 0x8d76a3 },
  { id: 'clay-diamond', name: 'Clay Diamond', color: 0xb87560 },
  { id: 'aqua-ripple', name: 'Aqua Ripple', color: 0x679599 },
  { id: 'cream-weave', name: 'Cream Weave', color: 0xcbb38e },
  { id: 'forest-leaves', name: 'Forest Leaves', color: 0x627f66 },
];

function expansionItem(item: Omit<FurnitureType, 'width' | 'height' | 'expansionArt'>): FurnitureType {
  const frame = getExpansionFrame(item.id);
  return { ...item, expansionArt: true, width: frame?.w ?? 32, height: frame?.h ?? 32 };
}

const FLOOR_MATS = FURNITURE_MAT_SHAPES.flatMap(({ id: shape }) =>
  FURNITURE_MAT_SIZES.flatMap(({ id: size }) => MAT_STYLES.map((style) => expansionItem({
    ...style, id: `mat-${shape}-${size}-${style.id}`, emoji: '🟫', category: 'mats', mat: { shape, size },
  })))
);

const GAMING_FURNITURE = [
  expansionItem({ id: 'gaming-chair', name: 'Gaming Chair', emoji: '🪑', color: 0xaa5c79, category: 'gaming', floorDepth: { front: 10, side: 10 }, rest: { pose: 'sit', cushion: { south: [14, 40], east: [13, 34] }, north: { inset: 24 } } }),
  expansionItem({ id: 'gaming-table', name: 'Gaming Table', emoji: '🪵', color: 0xc8946e, category: 'gaming', floorDepth: { front: 22, side: 25 }, occludesAvatar: true }),
  ...['Solo Monitor', 'Dual Monitors', 'Triple Monitors', 'Quad Monitors'].map((name, index) => expansionItem({
    id: `monitor-${index + 1}`, name, emoji: '🖥️', color: 0x626071, category: 'gaming', tabletop: true,
  })),
  expansionItem({ id: 'gaming-pc-white', name: 'White Gaming PC', emoji: '🖥️', color: 0xeee4da, category: 'gaming', tabletop: true }),
  expansionItem({ id: 'gaming-pc-black', name: 'Black Gaming PC', emoji: '🖥️', color: 0x373746, category: 'gaming', tabletop: true }),
  expansionItem({ id: 'gaming-keyboard', name: 'Gaming Keyboard', emoji: '⌨️', color: 0xaaa0ba, category: 'gaming', tabletop: true }),
];

export const FURNITURE_CATALOG: FurnitureType[] = [
  // Sleeping
  { id: 'bed', name: 'Bed', emoji: '🛏️', width: 64, height: 96, color: 0xffb3c1, category: 'sleeping', floorDepth: { front: 36, side: 16 }, rest: { pose: 'lie' } },
  { id: 'sharebed', name: 'Shared Bed', emoji: '🛏️', width: 80, height: 96, color: 0xffb3c1, category: 'sleeping', floorDepth: { front: 36, side: 16 }, rest: { pose: 'lie', spots: 2 } },

  // Seating
  {
    id: 'sofa', name: 'Sofa', emoji: '🛋️', width: 80, height: 40, color: 0xb19cd9, category: 'seating',
    floorDepth: { front: 10, side: 16 },
    rest: {
      pose: 'sit',
      spots: 2,
      cushion: { south: [22, 15], east: [12, 17.5, 3.5] },
      sideArmrestY: 23,
      north: { inset: 5 },
    },
  },
  {
    id: 'chair', name: 'Chair', emoji: '🪑', width: 32, height: 32, color: 0xc9a96e, category: 'seating',
    floorDepth: { front: 8, side: 8 },
    rest: { pose: 'sit', cushion: { south: [12, 24], east: [16, 23] }, north: { inset: 11, openings: [{ x: 5, y: 16, w: 14, h: 4 }] } },
  },

  // Storage & tables
  { id: 'table', name: 'Table', emoji: '🪵', width: 64, height: 48, color: 0xa0785a, category: 'storage', floorDepth: { front: 10, side: 18 }, occludesAvatar: true },
  { id: 'bookshelf', name: 'Bookshelf', emoji: '📚', width: 48, height: 24, color: 0x6b4423, category: 'storage', floorDepth: { front: 4, side: 8 } },
  { id: 'cabinet', name: 'Cabinet', emoji: '🗄️', width: 48, height: 24, color: 0x8b6f47, category: 'storage', floorDepth: { front: 8, side: 9 } },
  { id: 'computer', name: 'Computer', emoji: '💻', width: 32, height: 24, color: 0x9c7c54, category: 'storage', floorDepth: { front: 8, side: 8 }, occludesAvatar: true },
  // Kitchen
  { id: 'refrigerator', name: 'Refrigerator', emoji: '❄️', width: 36, height: 72, color: 0xa4c3b3, category: 'kitchen', floorDepth: { front: 10, side: 12 } },
  { id: 'sink', name: 'Sink', emoji: '🚰', width: 54, height: 57, color: 0x98abae, category: 'kitchen', floorDepth: { front: 17, side: 17 } },
  { id: 'dining-table', name: 'Dining Table for Four', emoji: '🍽️', width: 64, height: 52, color: 0xd3a174, category: 'kitchen', floorDepth: { front: 27, side: 39 }, occludesAvatar: true },
  {
    id: 'dining-chair', name: 'Dining Chair', emoji: '🪑', width: 24, height: 50, color: 0xaeb58a, category: 'kitchen',
    floorDepth: { front: 8, side: 8 },
    rest: {
      pose: 'sit',
      cushion: { south: [12, 27], east: [12.5, 24] },
      north: {
        inset: 10,
        openings: [{ x: 6, y: 9, w: 2, h: 8 }, { x: 10, y: 9, w: 4, h: 8 }, { x: 16, y: 9, w: 2, h: 8 }],
      },
    },
  },
  {
    id: 'corner-counter', name: 'L-shaped Cabinet Counter', emoji: '🗄️', width: 80, height: 65,
    color: 0xe4c8a2, category: 'kitchen',
    // The two cabinet runs are measured from each sprite's center at floor level.
    footprints: {
      south: [{ x: 0, y: 3.9, w: 78, h: 13 }, { x: -28, y: 21.5, w: 22, h: 22 }],
      west: [{ x: 18, y: 15, w: 21, h: 50 }, { x: -9.5, y: -2.9, w: 34, h: 14 }],
      north: [{ x: 0, y: 25.6, w: 78, h: 13 }, { x: 28, y: 8, w: 22, h: 22 }],
      east: [{ x: -18, y: 15, w: 21, h: 50 }, { x: 9.5, y: 32.9, w: 34, h: 14 }],
    },
  },
  ...GAMING_FURNITURE,
  ...FLOOR_MATS,
  expansionItem({ id: 'daisy-pot', name: 'Daisy Pot', emoji: '🌼', color: 0xb8bf9c, category: 'decor' }),
  expansionItem({ id: 'tulip-pot', name: 'Tulip Pot', emoji: '🌷', color: 0xdeaa89, category: 'decor' }),
  expansionItem({ id: 'television', name: 'TV', emoji: '📺', color: 0x626071, category: 'decor', tabletop: true }),
  expansionItem({ id: 'tv-table', name: 'TV Table', emoji: '🪵', color: 0xa87557, category: 'decor', floorDepth: { front: 13, side: 16 }, occludesAvatar: true }),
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
