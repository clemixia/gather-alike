export type TimeOfDay = 'morning' | 'sunset' | 'evening';

export const TIME_OF_DAY_LABELS: Record<TimeOfDay, string> = {
  morning: 'Morning',
  sunset: 'Sunset',
  evening: 'Evening',
};

export function getTimeOfDay(localTime: Date): TimeOfDay {
  const minutes = localTime.getHours() * 60 + localTime.getMinutes();
  if (minutes >= 6 * 60 + 30 && minutes < 18 * 60) return 'morning';
  if (minutes >= 18 * 60 && minutes < 18 * 60 + 30) return 'sunset';
  return 'evening';
}
