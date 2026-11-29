export type EventDraft = {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location?: string;
  notes?: string;
};

export type ScheduleEvent = EventDraft & { id: string };
