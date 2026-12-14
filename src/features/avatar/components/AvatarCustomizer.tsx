import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { AvatarConfig } from '../../../game/types';
import Icon from '../../../ui/Icon';
import { HOME_PALETTES, type HomePalette } from '../../../lib/homePalette';
import '../../../styles/avatar-customizer.css';

interface Props {
  initial: AvatarConfig;
  onSave: (config: AvatarConfig) => Promise<boolean> | boolean;
  palette: HomePalette;
  onPaletteChange: (palette: HomePalette) => void;
  onClose: () => void;
}

const CHARACTERS = [
  { id: 'boy', label: 'Boy', image: '/assets/characters/boy/Idle/rotations/south.png' },
  { id: 'girl', label: 'Girl', image: '/assets/characters/girl/Idle/rotations/south.png' },
] as const;

export default function AvatarCustomizer({ initial, onSave, palette, onPaletteChange, onClose }: Props) {
  const [section, setSection] = useState<'character' | 'theme'>('character');
  const [name, setName] = useState(initial.name);
  const [look, setLook] = useState(initial.look);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const nameId = useId();
  const selected = CHARACTERS.find((character) => character.id === look) ?? CHARACTERS[0];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !name.trim()) return;
    setSaving(true);
    setSaveFailed(false);
    try {
      if (await onSave({ ...initial, name: name.trim(), look: selected.id })) {
        onClose();
        return;
      }
    } catch {
      // The form stays open so the user can retry.
    }
    setSaving(false);
    setSaveFailed(true);
  }

  return (
    <dialog
      ref={dialogRef}
      className="game-ui-modal avatar-customizer"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <header className="avatar-customizer__header">
        <span className="avatar-customizer__icon"><Icon name="sparkles" size={20} /></span>
        <h2 id={titleId}>Customize</h2>
        <button className="floating-panel__close" type="button" onClick={onClose} disabled={saving} aria-label="Close customize">
          <Icon name="close" size={16} />
        </button>
      </header>

      <div className="avatar-customizer__sections" role="group" aria-label="Customize options">
        <button type="button" aria-pressed={section === 'character'} disabled={saving} onClick={() => setSection('character')}>
          Character
        </button>
        <button type="button" aria-pressed={section === 'theme'} disabled={saving} onClick={() => setSection('theme')}>
          Home theme
        </button>
      </div>

      <form className="avatar-customizer__form" onSubmit={handleSave} hidden={section !== 'character'}>
        <div className="avatar-customizer__stage">
          <img key={selected.id} src={selected.image} alt={`${selected.label} character preview`} width="116" height="116" />
        </div>

        <div className="avatar-customizer__fields">
          <div className="avatar-customizer__name">
            <label htmlFor={nameId}>Name</label>
            <input id={nameId} value={name} maxLength={20} required disabled={saving} onChange={(event) => {
              setName(event.target.value);
              setSaveFailed(false);
            }} />
          </div>

          <fieldset className="avatar-customizer__looks" disabled={saving}>
            <legend>Character</legend>
            {CHARACTERS.map((character) => (
              <label className="avatar-customizer__option" key={character.id}>
                <input type="radio" name="character" value={character.id} checked={selected.id === character.id} onChange={() => {
                  setLook(character.id);
                  setSaveFailed(false);
                }} />
                <img src={character.image} alt="" width="36" height="36" />
                <span>{character.label}</span>
                <Icon name="check" size={16} className="avatar-customizer__check" />
              </label>
            ))}
          </fieldset>
          {saveFailed && <p className="avatar-customizer__error" role="alert">Couldn’t save your character. Try again.</p>}

          <button className="avatar-customizer__save" type="submit" disabled={saving || !name.trim()} aria-busy={saving}>
            <Icon name="save" size={17} />
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>

      {section === 'theme' && (
        <div className="avatar-customizer__fields">
          <p className="avatar-customizer__hint">Choose a color theme for your home’s menus and controls on this device.</p>
          <div className="home-palette-options" role="group" aria-label="Home color palettes">
            {HOME_PALETTES.map((option) => (
              <button
                key={option.id}
                className="home-palette-options__choice"
                type="button"
                aria-pressed={option.id === palette}
                onClick={() => onPaletteChange(option.id)}
              >
                <span className="home-palette-options__swatches" aria-hidden="true">
                  {option.swatches.map((color) => <span key={color} style={{ backgroundColor: color }} />)}
                </span>
                <span>{option.name}</span>
                {option.id === palette && <Icon name="check" size={16} className="home-palette-options__check" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </dialog>
  );
}
