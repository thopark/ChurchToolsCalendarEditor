export interface CalendarItem {
  id: number | string;
  name: string;
}

export interface Choice {
  id: number | string;
  name: string;
  value?: string;
}

export interface AppointmentFilter {
  calendarIds: (number | string)[];
  startDate: string;
  endDate: string;
}

export interface EventItem {
  id: number | string;
  title: string;
  titleSuffix: string;
  subtitle: string;
  startTime: string;
  endTime: string;
  tags: (number | string)[];
  description: string;
  address: string;
  allDay: boolean;
  calendarId?: number | string;
  _originalAddress?: string;
  _rawAddress?: unknown;
  _initialTags?: (number | string)[];
  [key: string]: unknown;
}

export interface ChurchToolsSettings {
  baseUrl: string;
  token: string;
}
