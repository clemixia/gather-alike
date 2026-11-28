import { useState } from 'react';
import {
  FURNITURE_CATALOG, FURNITURE_MAT_SHAPES, FURNITURE_MAT_SIZES,
  type FurnitureMatShape, type FurnitureMatSize, type FurnitureType,
} from '../../../game/entities/furniture';
import { FURNITURE_EXPANSION_ATLAS, FURNITURE_EXPANSION_IMAGE, getExpansionFrame } from '../../../game/assets/furnitureExpansion';
import Icon, { type IconName } from '../../../ui/Icon';

interface Props {
  onSelect: (type: FurnitureType) => void;
  onClose: () => void;
}

const CATEGORIES: { id: FurnitureType['category']; name: string; icon: IconName }[] = [
  { id: 'seating', name: 'Seating', icon: 'sofa' },
  { id: 'sleeping', name: 'Sleeping', icon: 'bed' },
  { id: 'storage', name: 'Storage', icon: 'box' },
  { id: 'kitchen', name: 'Kitchen', icon: 'table' },
  { id: 'gaming', name: 'Gaming', icon: 'computer' },
  { id: 'mats', name: 'Floor mats', icon: 'home' },
  { id: 'decor', name: 'Decor', icon: 'sparkles' },
  { id: 'lighting', name: 'Lighting', icon: 'lamp' },
];

const ITEM_ICONS: Record<string, IconName> = {
  sofa: 'sofa',
  chair: 'chair',
  bed: 'bed',
  sharebed: 'sharebed',
  table: 'table',
  bookshelf: 'bookshelf',
  cabinet: 'cabinet',
  computer: 'computer',
};

function ExpansionPreview({ id }: { id: string }) {
  const frame = getExpansionFrame(id);
  if (!frame) return null;
  const { w, h } = FURNITURE_EXPANSION_ATLAS.meta.size;
  const scale = Math.min(36 / frame.w, 36 / frame.h, 2);
  return (
    <span
      aria-hidden="true"
      className="pixelated"
      style={{
        width: frame.w * scale,
        height: frame.h * scale,
        backgroundImage: `url(${FURNITURE_EXPANSION_IMAGE})`,
        backgroundSize: `${w * scale}px ${h * scale}px`,
        backgroundPosition: `${-frame.x * scale}px ${-frame.y * scale}px`,
        backgroundRepeat: 'no-repeat',
      }}
    />
  );
}

export default function FurnitureCatalog({ onSelect, onClose }: Props) {
  const [matShape, setMatShape] = useState<FurnitureMatShape>('oval');
  const [matSize, setMatSize] = useState<FurnitureMatSize>('medium');

  return (
    <div
      className="game-ui-modal"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(91, 70, 80, 0.5)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 2000,
        padding: '16px',
      }}
      onClick={onClose}
    >
      <div
        className="card stack-lg"
        style={{
          width: 'min(92vw, 520px)',
          maxHeight: '90vh',
          overflowY: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="topbar">
          <h1 className="modal-title">
            <Icon name="sofa" size={22} />
            Furniture
          </h1>
          <button
            type="button"
            className="button secondary small icon-close"
            onClick={onClose}
            aria-label="Close"
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        <p className="muted">
          Click an item to place it in your home. You can drag to move it, or select it to rotate/delete.
          Click again where pieces overlap to select the one underneath.
        </p>

        {CATEGORIES.map((cat) => {
          const items = FURNITURE_CATALOG.filter((f) => f.category === cat.id &&
            (!f.mat || (f.mat.shape === matShape && f.mat.size === matSize)));
          if (items.length === 0) return null;

          return (
            <div key={cat.id}>
              <div className="label label-with-icon">
                <Icon name={cat.icon} size={15} />
                {cat.name}
              </div>
              {cat.id === 'mats' && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, margin: '6px 0 10px' }}>
                  <label>
                    Shape{' '}
                    <select value={matShape} onChange={(event) => setMatShape(event.target.value as FurnitureMatShape)}>
                      {FURNITURE_MAT_SHAPES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </label>
                  <label>
                    Size{' '}
                    <select value={matSize} onChange={(event) => setMatSize(event.target.value as FurnitureMatSize)}>
                      {FURNITURE_MAT_SIZES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </label>
                </div>
              )}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))',
                  gap: '8px',
                }}
              >
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item);
                      onClose();
                    }}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '12px 8px',
                      background: '#fff',
                      border: '2px solid var(--border)',
                      borderRadius: '12px',
                      cursor: 'pointer',
                      transition: 'all 120ms ease',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = 'var(--accent)';
                      e.currentTarget.style.transform = 'translateY(-2px)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = 'var(--border)';
                      e.currentTarget.style.transform = 'translateY(0)';
                    }}
                  >
                    <span className="catalog-tile__mark">
                      {item.expansionArt ? (
                        <ExpansionPreview id={item.id} />
                      ) : item.category === 'kitchen' ? (
                        <img
                          className="pixelated"
                          src={`/assets/furniture/${item.id}/south.png`}
                          alt=""
                          width={36}
                          height={36}
                          style={{ objectFit: 'contain' }}
                        />
                      ) : <Icon name={ITEM_ICONS[item.id] ?? 'sofa'} size={22} />}
                    </span>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{item.name}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
