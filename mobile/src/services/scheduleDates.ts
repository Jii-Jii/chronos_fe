export function dateKey(date: Date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Keep calendar arithmetic local and away from midnight DST transitions.
function localDay(year: number, month: number, day: number) {
  const date = new Date(2000, 0, 1, 12);
  date.setFullYear(year, month, day);
  return date;
}

export function dateFromKey(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  return localDay(year, month - 1, day);
}

export function isValidDate(key: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(key) && !key.startsWith('0000-') && dateKey(dateFromKey(key)) === key;
}

export function isValidTime(time: string) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
}

export function offsetDays(key: string, days: number) {
  const date = dateFromKey(key);
  return dateKey(localDay(date.getFullYear(), date.getMonth(), date.getDate() + days));
}

export function shiftMonth(key: string, offset: number) {
  const date = dateFromKey(key);
  const first = localDay(date.getFullYear(), date.getMonth() + offset, 1);
  const last = localDay(first.getFullYear(), first.getMonth() + 1, 0);
  const target = dateKey(localDay(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), last.getDate())));
  return isValidDate(target) ? target : key;
}

export function calendarDays(key: string) {
  const first = `${key.slice(0, 7)}-01`;
  const date = dateFromKey(first);
  const leading = (date.getDay() + 6) % 7;
  const monthLength = localDay(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const count = Math.ceil((leading + monthLength) / 7) * 7;
  return Array.from({ length: count }, (_, index) => offsetDays(first, index - leading));
}

export function weekDays(key: string) {
  const leading = (dateFromKey(key).getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) => offsetDays(key, index - leading));
}

export function formatDate(key: string, options: Intl.DateTimeFormatOptions, locale?: string) {
  return dateFromKey(key).toLocaleDateString(locale, options);
}
