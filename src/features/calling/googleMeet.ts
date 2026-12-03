export const GOOGLE_MEET_ORIGIN = 'https://meet.google.com';

const MEETING_CODE = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/;

export function parseMeetCode(input: string): string | null {
  const value = input.trim();
  if (MEETING_CODE.test(value.toLowerCase())) return value.toLowerCase();

  try {
    const url = new URL(value);
    if (url.origin !== GOOGLE_MEET_ORIGIN || url.username || url.password) return null;
    const code = url.pathname.slice(1).replace(/\/$/, '').toLowerCase();
    return MEETING_CODE.test(code) ? code : null;
  } catch {
    return null;
  }
}
