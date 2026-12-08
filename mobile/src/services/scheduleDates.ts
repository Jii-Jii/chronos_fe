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

/** Turns what is typed into HH:MM, so the colon never has to be typed: "930" becomes "09:30". */
export function formatTime(text: string) {
  // "1:" means one o'clock, whatever follows.
  let digits = /^\d:/.test(text) ? `0${text}` : text;
  digits = digits.replace(/\D/g, '');
  // No hour starts with 3 to 9, so that digit is a whole hour.
  if (/^[3-9]/.test(digits)) digits = `0${digits}`;
  digits = digits.slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

export function isValidTime(time: string) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
}

/** An event may also end at 24:00, the midnight that closes its day. */
export function isValidEndTime(time: string) {
  return time === '24:00' || isValidTime(time);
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
