export const HOME_PALETTES = [
  { id: 'oak-sky', name: 'Oak & Sky', swatches: ['#fbf7ed', '#d5e4ea', '#31546a'] },
  { id: 'pine-fern', name: 'Pine & Fern', swatches: ['#f0f7ec', '#d6e8ce', '#325c3c'] },
  { id: 'clay-honey', name: 'Clay & Honey', swatches: ['#fbf1e2', '#efd4ba', '#80472e'] },
  { id: 'harbor-blue', name: 'Harbor Blue', swatches: ['#edf5fc', '#d2e4f4', '#285985'] },
  { id: 'lavender-dusk', name: 'Lavender Dusk', swatches: ['#f5effb', '#e6daf4', '#5f4a85'] },
] as const;

export type HomePalette = (typeof HOME_PALETTES)[number]['id'];

const HOME_PALETTE_KEY = 'our-tiny-home:home-palette';
const DEFAULT_PALETTE = HOME_PALETTES[0].id;

export function getHomePalette(): HomePalette {
  try {
    const saved = localStorage.getItem(HOME_PALETTE_KEY);
    return HOME_PALETTES.find((palette) => palette.id === saved)?.id ?? DEFAULT_PALETTE;
  } catch {
    return DEFAULT_PALETTE;
  }
}

export function saveHomePalette(palette: HomePalette) {
  try {
    localStorage.setItem(HOME_PALETTE_KEY, palette);
  } catch {
    // The selected palette is still available for the current home session.
  }
}
