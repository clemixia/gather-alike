export const REACTION_EMOJI_URL = '/assets/reactions/emoji.png';
export const REACTION_EMOJI_KEY = 'reaction-emoji';
export const REACTION_EMOJI_SIZE = 64;
export const WAVE_EMOJI = '👋';

// Each group takes up one row of the shared picker and Phaser sprite sheet.
export const EMOJI_GROUPS = [
  { label: 'Faces', items: [
    ['😀', 'Grinning'], ['😂', 'Laughing'], ['🥺', 'Pleading'], ['😭', 'Crying'], ['😍', 'Heart eyes'], ['🥰', 'Smiling with hearts'],
  ] },
  { label: 'Hearts', items: [
    ['❤️', 'Red heart'], ['💕', 'Two hearts'], ['💖', 'Sparkling heart'], ['💗', 'Growing heart'], ['💝', 'Heart with ribbon'], ['😘', 'Blowing a kiss'],
  ] },
  { label: 'Gestures', items: [
    [WAVE_EMOJI, 'Waving hand'], ['👍', 'Thumbs up'], ['👏', 'Clapping'], ['🙌', 'Raised hands'], ['🫂', 'Hug'], ['🫶', 'Heart hands'],
  ] },
  { label: 'Extras', items: [
    ['✨', 'Sparkles'], ['🌸', 'Blossom'], ['🎉', 'Party popper'], ['🔥', 'Fire'], ['🌙', 'Crescent moon'], ['⭐', 'Star'],
  ] },
] as const;

export type ReactionEmoji = (typeof EMOJI_GROUPS)[number]['items'][number][0];

export const REACTION_EMOJI_COLUMNS = EMOJI_GROUPS[0].items.length;
export const REACTION_EMOJIS = EMOJI_GROUPS.flatMap((group, row) =>
  group.items.map(([emoji, label], column) => ({ emoji, label, row, column }))
);

export function getReactionEmojiFrame(emoji: string) {
  return REACTION_EMOJIS.findIndex((item) => item.emoji === emoji || item.emoji.replace('\uFE0F', '') === emoji);
}
