import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ScheduleEvent } from '../types/schedule';
import { dateKey, isValidDate, isValidTime, offsetDays } from './scheduleDates';

const storageKey = 'chronos.schedule.events.v1';

function sampleEvents(): ScheduleEvent[] {
  const today = dateKey(new Date());
  return [
    { id: 'sample-1', date: today, title: 'Design sync', startTime: '09:00', endTime: '09:30', location: 'Studio' },
    { id: 'sample-2', date: today, title: 'Dinner at Cantina 197', startTime: '20:00', endTime: '21:30', location: 'Alfama' },
    { id: 'sample-3', date: offsetDays(today, 2), title: 'Call with design team', startTime: '14:30', endTime: '15:00', notes: 'Video call' },
  ];
}

function isSavedEvent(value: unknown): value is ScheduleEvent {
  if (typeof value !== 'object' || value === null) return false;
  const event = value as Partial<ScheduleEvent>;
  return typeof event.id === 'string' &&
    typeof event.title === 'string' && event.title.trim() !== '' &&
    typeof event.date === 'string' && isValidDate(event.date) &&
    typeof event.startTime === 'string' && isValidTime(event.startTime) &&
    typeof event.endTime === 'string' && isValidTime(event.endTime) && event.endTime > event.startTime &&
    (event.location === undefined || typeof event.location === 'string') &&
    (event.notes === undefined || typeof event.notes === 'string');
}

export async function saveEvents(events: ScheduleEvent[]) {
  await AsyncStorage.setItem(storageKey, JSON.stringify(events));
}

export async function loadEvents(): Promise<ScheduleEvent[]> {
  const saved = await AsyncStorage.getItem(storageKey);
  if (saved === null) {
    const events = sampleEvents();
    await saveEvents(events);
    return events;
  }
  const events: unknown = JSON.parse(saved);
  if (!Array.isArray(events) || !events.every(isSavedEvent)) throw new Error('Invalid saved events.');
  return events;
}
