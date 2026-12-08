import type { BookingInfo, EventCategory, EventDraft, ScheduleEvent } from '../types/schedule';
import { api } from './api';
import { dateKey } from './scheduleDates';

type ApiEvent = {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  category: EventCategory;
  startTime: string;
  endTime: string;
  booking?: { id: string; status: 'CONFIRMED' | 'CANCELLED' } | null;
};
type ApiBooking = {
  id: string;
  status: 'CONFIRMED' | 'CANCELLED';
  eventId: string | null;
  guestPhone: string | null;
  specialRequest: string | null;
  restaurantBooking: { partySize: number; seating: string | null } | null;
};

function bookingInfo(booking: ApiBooking): BookingInfo | undefined {
  const table = booking.restaurantBooking;
  if (!table) return undefined;
  return {
    guests: table.partySize,
    phone: booking.guestPhone?.trim() || undefined,
    seating: table.seating?.trim() || undefined,
    specialRequest: booking.specialRequest?.trim() || undefined,
  };
}

const pad = (value: number) => String(value).padStart(2, '0');
export const clock = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** A local YYYY-MM-DD date and HH:mm time as a Date. */
export function localDate(date: string, time: string) {
  const [year, month, day] = date.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

/** The server writes "Table for 4 · Indoor" as the note of a booking's event; the booking details show that already. */
const bookingNote = /^Table for \d+( · .+)?$/;

function toEvent(event: ApiEvent, bookingId?: string, booking?: BookingInfo): ScheduleEvent {
  const start = new Date(event.startTime);
  const end = new Date(event.endTime);
  // Midnight right after the start day reads as 24:00, so the end stays later than the start.
  const midnight = end.getTime() === localDate(dateKey(start), '24:00').getTime();
  return {
    id: event.id,
    title: event.title,
    date: dateKey(start),
    startTime: clock(start),
    endTime: midnight ? '24:00' : clock(end),
    location: event.location ?? undefined,
    notes: event.description && !bookingNote.test(event.description.trim()) ? event.description : undefined,
    category: event.category,
    bookingId: bookingId ?? (event.booking?.status === 'CONFIRMED' ? event.booking.id : undefined),
    booking,
  };
}

function times(draft: EventDraft) {
  const start = localDate(draft.date, draft.startTime);
  const end = localDate(draft.date, draft.endTime);
  // An end time earlier than the start means the event runs past midnight.
  if (end <= start) end.setDate(end.getDate() + 1);
  return { startTime: start.toISOString(), endTime: end.toISOString() };
}

/** All of the user's events, each linked to its confirmed booking if it has one. */
export async function loadSchedule() {
  const [{ events }, { bookings }] = await Promise.all([
    api<{ events: ApiEvent[] }>('/events'),
    api<{ bookings: ApiBooking[] }>('/bookings'),
  ]);
  const booked = new Map<string, ApiBooking>();
  for (const booking of bookings) {
    if (booking.status === 'CONFIRMED' && booking.eventId) booked.set(booking.eventId, booking);
  }
  return events.map(event => {
    const booking = booked.get(event.id);
    return toEvent(event, booking?.id, booking && bookingInfo(booking));
  });
}

export async function createEvent(draft: EventDraft) {
  const { event } = await api<{ event: ApiEvent }>('/events', {
    method: 'POST',
    body: { title: draft.title, description: draft.notes, location: draft.location, ...times(draft) },
  });
  return toEvent(event);
}

export async function updateEvent(current: ScheduleEvent, draft: EventDraft) {
  // The server locks the time and place of an event that belongs to a booking.
  const body = current.bookingId
    ? { title: draft.title, description: draft.notes ?? null }
    : { title: draft.title, description: draft.notes ?? null, location: draft.location ?? null, ...times(draft) };
  const { event } = await api<{ event: ApiEvent }>(`/events/${current.id}`, { method: 'PATCH', body });
  return toEvent(event, current.bookingId, current.booking);
}

/** Deleting an event with an upcoming booking also cancels the booking. */
export async function deleteEvent(event: ScheduleEvent) {
  await api(`/events/${event.id}`, { method: 'DELETE', query: { cancelBooking: event.bookingId ? true : undefined } });
}

const cancelWindowMs = 60 * 60 * 1000;

/** How a booking affects deleting its event: 'cancels' the booking, or 'closed' in the last hour before it starts. */
export function bookingOnDelete(event: Pick<ScheduleEvent, 'date' | 'startTime' | 'bookingId'>, now = new Date()) {
  if (!event.bookingId) return 'none';
  const untilStart = localDate(event.date, event.startTime).getTime() - now.getTime();
  // Once the booking has started, only the calendar entry is removed.
  if (untilStart <= 0) return 'none';
  return untilStart < cancelWindowMs ? 'closed' : 'cancels';
}
