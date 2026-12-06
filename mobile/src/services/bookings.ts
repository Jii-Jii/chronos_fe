import { api } from './api';
import { clock } from './events';
import { dateKey } from './scheduleDates';

type ApiBooking = {
  id: string;
  type: string;
  status: 'CONFIRMED' | 'CANCELLED';
  confirmationId: string;
  guestName: string | null;
  guestPhone: string | null;
  specialRequest: string | null;
  canCancel: boolean;
  createdAt: string;
  restaurantBooking: {
    partySize: number;
    seating: string | null;
    restaurant: { name: string; address: string | null; neighborhood: string | null };
    timeSlot: { date: string };
  } | null;
};

/** A table the user booked. Date and time are in the device's time zone. */
export type MyBooking = {
  id: string;
  confirmationId: string;
  cancelled: boolean;
  /** Confirmed, and not yet inside the last hour before it starts. */
  canCancel: boolean;
  restaurant: string;
  address: string;
  date: string;
  time: string;
  /** When the table starts, for sorting and for telling upcoming from past. */
  start: Date;
  guests: number;
  seating?: string;
  name?: string;
  phone?: string;
  specialRequest?: string;
};

/** A table is still "upcoming" for as long as a meal lasts after it starts. */
const mealMs = 90 * 60 * 1000;

function toBooking(booking: ApiBooking): MyBooking | null {
  const table = booking.restaurantBooking;
  if (booking.type !== 'RESTAURANT' || !table) return null;
  const start = new Date(table.timeSlot.date);
  return {
    id: booking.id,
    confirmationId: booking.confirmationId,
    cancelled: booking.status === 'CANCELLED',
    canCancel: booking.canCancel,
    restaurant: table.restaurant.name,
    address: [table.restaurant.address, table.restaurant.neighborhood].filter(Boolean).join(', '),
    date: dateKey(start),
    time: clock(start),
    start,
    guests: table.partySize,
    seating: table.seating?.trim() || undefined,
    name: booking.guestName?.trim() || undefined,
    phone: booking.guestPhone?.trim() || undefined,
    specialRequest: booking.specialRequest?.trim() || undefined,
  };
}

/** All of the user's table bookings, with or without a schedule event. */
export async function loadBookings() {
  const { bookings } = await api<{ bookings: ApiBooking[] }>('/bookings');
  return bookings.map(toBooking).filter((booking): booking is MyBooking => booking !== null);
}

/** Cancels the booking; the server frees the seats and removes its schedule event. */
export async function cancelBooking(id: string) {
  await api(`/bookings/${id}`, { method: 'DELETE' });
}

export function isUpcoming(booking: MyBooking, now = new Date()) {
  return !booking.cancelled && booking.start.getTime() + mealMs >= now.getTime();
}

/** Upcoming bookings soonest first, then everything else newest first. */
export function groupBookings(bookings: MyBooking[], now = new Date()) {
  const upcoming = bookings.filter(booking => isUpcoming(booking, now)).sort((a, b) => a.start.getTime() - b.start.getTime());
  const earlier = bookings.filter(booking => !isUpcoming(booking, now)).sort((a, b) => b.start.getTime() - a.start.getTime());
  return { upcoming, earlier };
}
