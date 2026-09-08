import { useState } from 'react';
import type { AvatarConfig } from '../game/types';

interface Props {
  initial: AvatarConfig;
  onSave: (config: AvatarConfig) => Promise<boolean> | boolean;
  onClose: () => void;
}

export default function AvatarCustomizer({ initial, onSave, onClose }: Props) {
  // 'look' fallback for old saved profiles that don't have it yet
  const [config, setConfig] = useState<AvatarConfig>({
  ...initial,
  look: initial.look || 'boy',
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  function update<K extends keyof AvatarConfig>(key: K, value: AvatarConfig[K]) {
    setConfig((c) => ({ ...c, [key]: value }));
    setSaved(false);
  }

  async function handleSave() {
    setSaving(true);
    const ok = await onSave(config);
    setSaving(false);
    if (ok) {
      setSaved(true);
      setTimeout(() => onClose(), 600);
    }
  }

  return (
    <div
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
          <h1>✨ Customize</h1>
          <button className="button secondary small" onClick={onClose}>
            ✕
          </button>
        </div>

        {/* Live character preview */}
        <div style={{ display: 'flex', justifyContent: 'center', padding: '8px 0' }}>
          <img
            key={config.look}
            src={`/assets/characters/${config.look}/Idle/rotations/south.png`}
            alt="Your character"
            style={{
              width: 96,
              height: 96,
              objectFit: 'contain',
              imageRendering: 'pixelated',
            }}
          />
        </div>

        {/* Name */}
        <div>
          <div className="label">Name</div>
          <input
            className="input"
            value={config.name}
            onChange={(e) => update('name', e.target.value.slice(0, 20))}
            maxLength={20}
          />
        </div>

        {/* Character look */}
        <OptionGroup label="Character">
          <PillButton
            label=" Boy"
            selected={config.look === 'boy'}
            onClick={() => update('look', 'boy')}
          />
          <PillButton
            label="👧 Girl"
            selected={config.look === 'girl'}
            onClick={() => update('look', 'girl')}
          />
        </OptionGroup>

        <div className="stack">
          <button className="button" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : saved ? '✅ Saved!' : '💾 Save'}
          </button>
        </div>
      </div>
    </div>
  );
}

function OptionGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>{children}</div>
    </div>
  );
}

function PillButton({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="button secondary small"
      style={{
        background: selected ? 'var(--accent)' : '#fff',
        color: selected ? '#fff' : 'var(--accent-dark)',
        borderColor: selected ? 'var(--accent)' : 'var(--border)',
        textTransform: 'capitalize',
      }}
    >
      {label}
    </button>
  );
}