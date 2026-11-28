import { useId, useRef, useState } from 'react';
import {
  FURNITURE_CATALOG, FURNITURE_MAT_SHAPES, FURNITURE_MAT_SIZES,
  type FurnitureMatShape, type FurnitureMatSize, type FurnitureType,
} from '../../../game/entities/furniture';
import { FURNITURE_EXPANSION_ATLAS, FURNITURE_EXPANSION_IMAGE, getExpansionFrame } from '../../../game/assets/furnitureExpansion';
import FloatingPanel from '../../../ui/FloatingPanel';
import Icon, { type IconName } from '../../../ui/Icon';
import './FurnitureCatalog.css';

interface Props {
  onSelect: (type: FurnitureType) => Promise<boolean>;
  onClose: () => void;
}

type Category = FurnitureType['category'];

const CATEGORIES: { id: Category; name: string; icon: IconName }[] = [
  { id: 'seating', name: 'Seating', icon: 'sofa' },
  { id: 'sleeping', name: 'Sleeping', icon: 'bed' },
  { id: 'storage', name: 'Storage', icon: 'box' },
  { id: 'kitchen', name: 'Kitchen', icon: 'table' },
  { id: 'gaming', name: 'Gaming', icon: 'computer' },
  { id: 'mats', name: 'Floor mats', icon: 'home' },
  { id: 'decor', name: 'Decor', icon: 'sparkles' },
];

function FurniturePreview({ item }: { item: FurnitureType }) {
  if (!item.expansionArt) {
    return <img className="pixelated" src={`/assets/furniture/${item.id}/south.png`} alt="" width={56} height={44} loading="lazy" />;
  }
  const frame = getExpansionFrame(item.id);
  if (!frame) return null;
  const { w, h } = FURNITURE_EXPANSION_ATLAS.meta.size;
  const scale = Math.min(56 / frame.w, 44 / frame.h, 2);
  return (
    <span
      aria-hidden="true"
      className="pixelated furniture-preview__sprite"
      style={{
        width: frame.w * scale,
        height: frame.h * scale,
        backgroundImage: `url(${FURNITURE_EXPANSION_IMAGE})`,
        backgroundSize: `${w * scale}px ${h * scale}px`,
        backgroundPosition: `${-frame.x * scale}px ${-frame.y * scale}px`,
      }}
    />
  );
}

function MatFilter<Value extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly { id: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
}) {
  const name = useId();
  return (
    <fieldset className="furniture-filter">
      <legend>{label}</legend>
      <div className="furniture-filter__options">
        {options.map((option) => (
          <label key={option.id} className="furniture-filter__option">
            <input type="radio" name={name} value={option.id} checked={value === option.id}
              onChange={() => onChange(option.id)} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function FurnitureCatalog({ onSelect, onClose }: Props) {
  const [category, setCategory] = useState<Category | 'all'>('all');
  const [matShape, setMatShape] = useState<FurnitureMatShape>('oval');
  const [matSize, setMatSize] = useState<FurnitureMatSize>('medium');
  const [placing, setPlacing] = useState<FurnitureType | null>(null);
  const [status, setStatus] = useState<{ message: string; failed: boolean } | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  function chooseCategory(next: Category | 'all') {
    setCategory(next);
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }

  async function placeFurniture(item: FurnitureType) {
    setPlacing(item);
    setStatus(null);
    let placed = false;
    try {
      placed = await onSelect(item);
    } catch (error) {
      console.error('Failed to place furniture:', error);
    } finally {
      setPlacing(null);
      setStatus({ message: placed ? `Placed ${item.name}.` : `Couldn’t place ${item.name}.`, failed: !placed });
    }
  }

  return (
    <FloatingPanel
      id="furniture-picker"
      className="furniture-panel"
      positionKey="our-tiny-home:furniture-position"
      title={<span className="furniture-panel__title"><Icon name="sofa" size={18} /> Furniture</span>}
      closeLabel="Close furniture picker"
      onClose={onClose}
    >
      <nav className="furniture-categories" aria-label="Furniture categories">
        <button type="button" aria-pressed={category === 'all'} onClick={() => chooseCategory('all')}>All</button>
        {CATEGORIES.map(({ id, name }) => (
          <button key={id} type="button" aria-pressed={category === id} onClick={() => chooseCategory(id)}>{name}</button>
        ))}
      </nav>

      <div ref={contentRef} className="furniture-panel__content">
        {CATEGORIES.filter(({ id }) => category === 'all' || category === id).map(({ id, name, icon }) => {
          const items = FURNITURE_CATALOG.filter((item) => item.category === id &&
            (!item.mat || (item.mat.shape === matShape && item.mat.size === matSize)));
          return (
            <section className="furniture-group" key={id} aria-label={name}>
              <h3><Icon name={icon} size={15} /> {name}</h3>
              {id === 'mats' && (
                <div className="furniture-group__filters">
                  <MatFilter label="Shape" options={FURNITURE_MAT_SHAPES} value={matShape} onChange={setMatShape} />
                  <MatFilter label="Size" options={FURNITURE_MAT_SIZES} value={matSize} onChange={setMatSize} />
                </div>
              )}
              <div className="furniture-group__grid">
                {items.map((item) => (
                  <button className="furniture-option" key={item.id} type="button" aria-label={`Place ${item.name}`}
                    disabled={!!placing} onClick={() => void placeFurniture(item)}>
                    <span className="furniture-option__preview"><FurniturePreview item={item} /></span>
                    <span className="furniture-option__name">{item.name}</span>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <div className={`furniture-panel__status${status?.failed ? ' is-error' : ''}`} role="status">
        {placing ? `Placing ${placing.name}…` : status?.message ?? 'Choose an item to place it in the room.'}
      </div>
    </FloatingPanel>
  );
}
