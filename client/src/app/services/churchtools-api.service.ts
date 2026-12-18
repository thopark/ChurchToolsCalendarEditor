import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { forkJoin, map, Observable } from 'rxjs';
import { AppointmentFilter, CalendarItem, Choice, EventItem } from '../models/churchtools.models';

const BASE_URL_KEY = 'churchtools.baseUrl';
const TOKEN_KEY = 'churchtools.loginToken';

@Injectable({ providedIn: 'root' })
export class ChurchToolsApiService {
  private readonly http = inject(HttpClient);
  readonly baseUrl = signal(localStorage.getItem(BASE_URL_KEY) ?? '');
  private readonly loginToken = signal(sessionStorage.getItem(TOKEN_KEY) ?? '');
  readonly isConfigured = computed(() => Boolean(this.baseUrl() && this.loginToken()));

  configure(baseUrl: string, token: string): boolean {
    const normalizedBaseUrl = baseUrl.trim().replace(/\/$/, '');
    const normalizedToken = token.trim();
    if (!normalizedBaseUrl || !normalizedToken) return false;

    this.baseUrl.set(normalizedBaseUrl);
    this.loginToken.set(normalizedToken);
    localStorage.setItem(BASE_URL_KEY, normalizedBaseUrl);
    sessionStorage.setItem(TOKEN_KEY, normalizedToken);
    return true;
  }

  getCalendars(): Observable<CalendarItem[]> {
    return this.request<unknown>('GET', 'calendars').pipe(
      map(result => this.unwrap<Record<string, unknown>>(result).map(item => ({
        id: (item['id'] ?? item['calendarId']) as number | string,
        name: String(item['name'] ?? item['title'] ?? `Kalender ${item['id']}`)
      })))
    );
  }

  getAvailableAppointmentTags(): Observable<Choice[]> {
    return this.request<unknown>('GET', 'tags/appointment').pipe(
      map(result => this.unwrap<Record<string, unknown>>(result).map(item => ({
        id: item['id'] as number | string,
        name: String(item['name'] ?? item['title'] ?? '')
      })))
    );
  }

  getAppointments(filter: AppointmentFilter): Observable<EventItem[]> {
    let params = new HttpParams().set('from', filter.startDate).set('to', filter.endDate);
    for (const id of filter.calendarIds) params = params.append('calendar_ids[]', String(id));
    params = params.append('include[]', 'titleSuffix');

    return this.request<unknown>('GET', 'calendars/appointments', undefined, params).pipe(
      map(result => this.unwrap<Record<string, unknown>>(result).map(item => this.normalizeEvent(item)))
    );
  }

  getAssignedAppointmentTags(appointmentId: number | string): Observable<(number | string)[]> {
    return this.request<unknown>('GET', `tags/appointment/${appointmentId}`).pipe(
      map(result => this.unwrap<Record<string, unknown>>(result).map(tag => tag['id'] as number | string))
    );
  }

  saveAppointment(event: EventItem): Observable<void> {
    const body: Record<string, unknown> = {
      title: event.title,
      titleSuffix: event.titleSuffix,
      subtitle: event.subtitle,
      startDate: event.allDay ? event.startTime.slice(0, 10) : new Date(event.startTime).toISOString(),
      endDate: event.allDay ? event.endTime.slice(0, 10) : new Date(event.endTime).toISOString(),
      description: event.description,
      address: event.address === event._originalAddress ? event._rawAddress : event.address,
      allDay: event.allDay
    };
    for (const key of ['isInternal', 'link', 'repeatId', 'repeatFrequency', 'repeatUntil', 'repeatOption', 'exceptions', 'additions', 'additionals', 'note', 'information', 'signup', 'onBehalfOfPid']) {
      if (key in event) body[key] = event[key];
    }

    return forkJoin([
      this.request<unknown>('PUT', `calendars/${event.calendarId}/appointments/${event.id}`, body),
      this.request<unknown>('PUT', `tags/appointment/${event.id}`, { tagIds: event.tags })
    ]).pipe(map(() => undefined));
  }

  searchAddresses(query: string): Observable<Choice[]> {
    const params = new HttpParams().set('query', query.trim());
    return this.request<unknown>('GET', 'addresses/search', undefined, params).pipe(
      map(result => this.unwrap<Record<string, unknown>>(result).map(item => {
        const value = this.addressLabel(item['address']) || this.addressLabel(item['domainObject']) || String(item['label'] ?? item['name'] ?? '');
        const domainName = (item['domainObject'] as Record<string, unknown> | undefined)?.['name'];
        return { id: (item['id'] ?? item['addressId'] ?? domainName ?? value) as number | string, name: value, value };
      }).filter(address => address.name.length > 0))
    );
  }

  private request<T>(method: string, path: string, body?: unknown, params?: HttpParams): Observable<T> {
    const headers = new HttpHeaders({ Authorization: `Login ${this.loginToken()}` });
    const url = `${this.baseUrl().replace(/\/$/, '')}/api/${path}`;
    return this.http.request<T>(method, url, { body, headers, params });
  }

  private unwrap<T>(value: unknown): T[] {
    if (Array.isArray(value)) return value as T[];
    if (!value || typeof value !== 'object') return [];
    const record = value as Record<string, unknown>;
    const nested = record['data'] ?? record['items'] ?? record['calendars'] ?? record['tags'] ?? record['appointments'] ?? record['results'];
    if (Array.isArray(nested)) return nested as T[];
    if (nested && typeof nested === 'object') {
      const values = Object.values(nested as Record<string, unknown>);
      if (values.length && values.every(item => item && typeof item === 'object' && 'id' in item)) return values as T[];
      return this.unwrap<T>(nested);
    }
    return [];
  }

  private normalizeEvent(item: Record<string, unknown>): EventItem {
    const base = (item['base'] as Record<string, unknown> | undefined) ?? item;
    const calculated = (item['calculated'] as Record<string, unknown> | undefined) ?? item;
    const tags = base['tags'];
    const tagIds = Array.isArray(tags) ? tags.map(tag => typeof tag === 'object' && tag !== null
      ? (tag as Record<string, unknown>)['id'] as number | string
      : tag as number | string) : [];
    const rawAddress = base['address'];
    const address = this.addressLabel(rawAddress);

    return {
      ...base,
      id: base['id'] as number | string,
      title: String(base['title'] ?? ''),
      titleSuffix: String(item['titleSuffix'] ?? base['titleSuffix'] ?? base['title_suffix'] ?? ''),
      subtitle: String(base['subtitle'] ?? ''),
      startTime: this.dateTimeInput(base['startDate'] ?? base['startTime'] ?? calculated['startDate'], Boolean(base['allDay'])),
      endTime: this.dateTimeInput(base['endDate'] ?? base['endTime'] ?? calculated['endDate'], Boolean(base['allDay'])),
      tags: tagIds,
      description: String(base['description'] ?? ''),
      address,
      allDay: Boolean(base['allDay']),
      _originalAddress: address,
      _rawAddress: rawAddress,
      _initialTags: [...tagIds],
      calendarId: (base['calendarId'] ?? item['calendarId'] ?? (base['calendar'] as Record<string, unknown> | undefined)?.['id'] ?? (item['calendar'] as Record<string, unknown> | undefined)?.['id']) as number | string
    };
  }

  private addressLabel(value: unknown): string {
    if (typeof value === 'string') return value;
    if (!value || typeof value !== 'object') return '';
    const address = value as Record<string, unknown>;
    const parts = ['name', 'street', 'addition', 'zip', 'city', 'district', 'country']
      .map(key => address[key])
      .filter((part): part is string => typeof part === 'string' && part.trim().length > 0);
    const domainObject = address['domainObject'] as Record<string, unknown> | undefined;
    if (!parts.length && typeof domainObject?.['title'] === 'string') parts.push(domainObject['title']);
    return parts.join(', ');
  }

  private dateTimeInput(value: unknown, allDay = false): string {
    if (!value) return '';
    if (allDay) return String(value).slice(0, 10);
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) return String(value).slice(0, 16);
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  }
}
