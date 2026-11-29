import AsyncStorage from '@react-native-async-storage/async-storage';
import { dateFromKey, dateKey, isValidDate } from './scheduleDates';
import { saveEvents } from './scheduleStorage';
import type { ScheduleEvent } from '../types/schedule';

export const restaurants = [
  {
    id: 'cantina-197',
    name: 'Cantina 197',
    tags: ['Portuguese', 'Riverside'],
    area: 'Alfama',
    price: '€€€',
    rating: '4.6',
    reviews: '1.2k',
    description: 'Slow-cooked Portuguese classics on a riverside terrace, a short walk from Alfama’s old streets.',
    address: 'Rua dos Remédios 197, Alfama',
    hours: '12:00–23:00',
    dishes: ['Bacalhau', 'Octopus', 'Pastéis'],
    seating: ['Riverside', 'Indoor', 'Bar'],
    times: ['18:30', '19:00', '19:45', '20:00', '21:00', '21:30'],
    featuredTimes: ['19:00', '20:00', '21:30'],
  },
  {
    id: 'taberna-da-rua',
    name: 'Taberna da Rua',
    tags: ['Portuguese', 'Seafood'],
    area: 'Alfama',
    price: '€€',
    rating: '4.8',
    reviews: '840',
    description: 'A neighborhood tavern serving seafood, grilled fish and small plates in the heart of Alfama.',
    address: 'Rua de São Miguel 42, Alfama',
    hours: '12:00–22:30',
    dishes: ['Grilled sardines', 'Clams', 'Seafood rice'],
    seating: ['Indoor', 'Terrace', 'Bar'],
    times: ['18:00', '18:30', '19:15', '19:45', '20:30', '21:00'],
    featuredTimes: ['18:30', '19:45', '21:00'],
  },
];

export type Restaurant = typeof restaurants[number];

export const mockRestaurantReviews: Partial<Record<string, { author: string; rating: number; comment: string }[]>> = {
  'cantina-197': [
    { author: 'Mariana R.', rating: 5, comment: 'The octopus was tender, and the riverside terrace was lovely at sunset.' },
    { author: 'Tomás L.', rating: 4, comment: 'The bacalhau was excellent. Save room for the pastéis.' },
  ],
  'taberna-da-rua': [
    { author: 'Inês M.', rating: 5, comment: 'We shared the seafood rice and grilled sardines. Both were excellent.' },
    { author: 'Rui S.', rating: 5, comment: 'A cozy spot with friendly service. The clams were our favorite.' },
  ],
};

export type BookingDraft = {
  id: string;
  date: string;
  guests: number;
  time: string;
  seating: string;
  name: string;
  phone: string;
  request: string;
  addToSchedule: boolean;
};

export function availableTimes(restaurant: Restaurant, date: string, guests: number, now = new Date()) {
  const today = dateKey(now);
  if (!isValidDate(date) || date < today || guests < 1 || guests > 8) return [];

  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const weekday = dateFromKey(date).getDay();
  return restaurant.times.filter((time, index) =>
    (date !== today || time > currentTime)
    && (date === today || index !== weekday % restaurant.times.length)
    && (guests <= 4 || index % 2 === 1),
  );
}

export function validReservation(restaurant: Restaurant, draft: BookingDraft) {
  return restaurant.seating.includes(draft.seating)
    && availableTimes(restaurant, draft.date, draft.guests).includes(draft.time);
}

export function validBookingContact(draft: BookingDraft) {
  return !!draft.name.trim()
    && /^\+?[\d\s().-]+$/.test(draft.phone.trim())
    && draft.phone.replace(/\D/g, '').length >= 7;
}

export async function saveDemoBooking(
  restaurant: Restaurant,
  draft: BookingDraft,
  events: ScheduleEvent[] | null,
): Promise<ScheduleEvent[] | null> {
  if (draft.addToSchedule && !events) throw new Error('Schedule is unavailable');

  const eventId = `reservation-${draft.id}`;
  const nextEvents = draft.addToSchedule && events && !events.some(event => event.id === eventId)
    ? [...events, {
        id: eventId,
        title: restaurant.name,
        date: draft.date,
        startTime: draft.time,
        endTime: `${String(Number(draft.time.slice(0, 2)) + 1).padStart(2, '0')}${draft.time.slice(2)}`,
        location: restaurant.address,
      }]
    : events;

  // Retrying the same draft overwrites its local record and reuses its event ID.
  await AsyncStorage.setItem(`chronos.dining.booking.v1.${draft.id}`, JSON.stringify({
    ...draft,
    name: draft.name.trim(),
    phone: draft.phone.trim(),
    request: draft.request.trim(),
    restaurantId: restaurant.id,
  }));
  if (nextEvents && nextEvents !== events) await saveEvents(nextEvents);
  return nextEvents;
}
