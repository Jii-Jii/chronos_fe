import { api, apiUrl } from './api';
import { clock } from './events';
import { dateKey } from './scheduleDates';

type ApiSlot = { id: string; date: string; bookable: boolean };
type ApiRestaurant = {
  id: string;
  name: string;
  description: string | null;
  address: string | null;
  neighborhood: string | null;
  city: string | null;
  cuisine: string | null;
  tags: string[];
  popularDishes: string[];
  /** Missing on servers from before the menu was added. */
  menu?: MenuDish[];
  seatingOptions: string[];
  priceRange: number | null;
  rating: number | null;
  reviewCount: number;
  imageUrl: string | null;
  opensAt: string | null;
  closesAt: string | null;
  timeSlots?: ApiSlot[];
  /** Only in a "near me" search. */
  distanceKm?: number;
};
/** A dish on a restaurant's menu; `price` is in baht. */
export type MenuDish = { name: string; description: string; price: number; imageUrl: string };
type ApiReview = { id: string; authorName: string; rating: number; text: string };

/** A bookable time, in the device's time zone. */
export type Slot = { id: string; date: string; time: string };

export type Restaurant = {
  id: string;
  name: string;
  tags: string[];
  area: string;
  price: string;
  rating: string;
  reviews: string;
  description: string;
  address: string;
  hours: string;
  dishes: string[];
  menu: MenuDish[];
  seating: string[];
  imageUrl?: string;
  /** Distance from the user, e.g. "1.4 km"; only in a "near me" search. */
  distance?: string;
  /** Upcoming slots with room for the searched party size. */
  slots: Slot[];
};

export type Review = { id: string; author: string; rating: number; comment: string };

export type BookingDraft = {
  date: string;
  guests: number;
  time: string;
  seating: string;
  name: string;
  phone: string;
  request: string;
  addToSchedule: boolean;
};

export const maxGuests = 8;

function toSlot(slot: ApiSlot): Slot {
  const start = new Date(slot.date);
  return { id: slot.id, date: dateKey(start), time: clock(start) };
}

function toRestaurant(restaurant: ApiRestaurant): Restaurant {
  const count = restaurant.reviewCount;
  const image = restaurant.imageUrl;
  return {
    id: restaurant.id,
    name: restaurant.name,
    tags: [...new Set([restaurant.cuisine, ...restaurant.tags].filter((tag): tag is string => !!tag))],
    area: restaurant.neighborhood ?? restaurant.city ?? '',
    price: '฿'.repeat(restaurant.priceRange ?? 0),
    rating: restaurant.rating === null ? '–' : restaurant.rating.toFixed(1),
    reviews: count >= 1000 ? `${(count / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(count),
    description: restaurant.description ?? '',
    address: [restaurant.address, restaurant.neighborhood].filter(Boolean).join(', '),
    hours: restaurant.opensAt && restaurant.closesAt ? `${restaurant.opensAt}–${restaurant.closesAt}` : '',
    dishes: restaurant.popularDishes,
    menu: restaurant.menu ?? [],
    seating: restaurant.seatingOptions,
    imageUrl: image ? (image.startsWith('/') ? `${apiUrl}${image}` : image) : undefined,
    distance: restaurant.distanceKm === undefined ? undefined : `${restaurant.distanceKm} km`,
    slots: (restaurant.timeSlots ?? []).filter(slot => slot.bookable).map(toSlot),
  };
}

export type RestaurantSearch = {
  guests: number;
  /** What the user typed: a place such as "Sukhumvit" or "Thong Lo, Bangkok", or part of a restaurant's name. */
  area?: string;
  /** The user's position: returns restaurants within 30 km, nearest first. Ignored when `area` is set. */
  near?: { lat: number; lng: number };
};

/** Restaurants that still have a table for `guests`: nearest first with `near`, otherwise best rated first. */
export async function searchRestaurants({ guests, area, near }: RestaurantSearch) {
  const { restaurants } = await api<{ restaurants: ApiRestaurant[] }>('/restaurants', {
    query: { partySize: guests, location: area || undefined, matchName: area ? true : undefined, ...(area || !near ? {} : { lat: near.lat, lng: near.lng }) },
  });
  return restaurants.map(toRestaurant);
}

/** Times that can still be booked at a restaurant on one day. */
export async function loadSlots(restaurantId: string, date: string, guests: number) {
  const { slots } = await api<{ slots: ApiSlot[] }>(`/restaurants/${restaurantId}/slots`, { query: { date, partySize: guests } });
  // The server picks the day in its own time zone, so keep only this device's day.
  return slots.filter(slot => slot.bookable).map(toSlot).filter(slot => slot.date === date);
}

export async function loadReviews(restaurantId: string): Promise<Review[]> {
  const { reviews } = await api<{ reviews: ApiReview[] }>(`/restaurants/${restaurantId}/reviews`, { query: { limit: 20 } });
  return reviews.map(review => ({ id: review.id, author: review.authorName, rating: review.rating, comment: review.text }));
}

export function validBookingContact(draft: BookingDraft) {
  return !!draft.name.trim()
    && /^\+?[\d\s().-]{6,20}$/.test(draft.phone.trim())
    && draft.phone.replace(/\D/g, '').length >= 7;
}

export class SoldOutError extends Error {
  constructor() {
    super('That time was just taken. Choose another time.');
    Object.setPrototypeOf(this, SoldOutError.prototype);
  }
}

/** Books the table and returns the confirmation ID. Throws SoldOutError when the seats are gone. */
export async function bookTable(restaurantId: string, slot: Slot, draft: BookingDraft) {
  const result = await api<{ soldOut?: boolean; booking?: { confirmationId: string } }>(`/restaurants/${restaurantId}/bookings`, {
    method: 'POST',
    body: {
      timeSlotId: slot.id,
      partySize: draft.guests,
      guestName: draft.name.trim(),
      guestPhone: draft.phone.trim(),
      specialRequest: draft.request.trim() || undefined,
      seating: draft.seating || undefined,
      addToSchedule: draft.addToSchedule,
    },
  });
  // The API reports a sold-out slot with HTTP 200, so check the body.
  if (result.soldOut || !result.booking) throw new SoldOutError();
  return result.booking.confirmationId;
}
