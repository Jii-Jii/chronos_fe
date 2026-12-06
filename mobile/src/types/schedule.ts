export type EventCategory = 'FLIGHT' | 'STAY' | 'DINING' | 'TRIP' | 'OTHER';

// Dates and times are in the device's time zone: `date` is YYYY-MM-DD, times are HH:mm.
export type EventDraft = {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location?: string;
  notes?: string;
};

/** What was asked for when the table was booked. */
export type BookingInfo = {
  guests: number;
  phone?: string;
  seating?: string;
  specialRequest?: string;
};

export type ScheduleEvent = EventDraft & {
  id: string;
  category?: EventCategory;
  /** Set when the event was created for a restaurant booking that is still confirmed. */
  bookingId?: string;
  /** The guest count, phone and requests of that booking. */
  booking?: BookingInfo;
};
